import Anthropic from '@anthropic-ai/sdk';
import { getAgentContext } from '../../../lib/ai/context';
import { describeAction, hiddenIds, isWriteTool, runReadTool, toolsFor } from '../../../lib/ai/tools';
import { ASSISTANT_RULES, agentBrief } from '../../../lib/ai/prompt';
import { tryDirectAnswer } from '../../../lib/ai/direct';
import { MAX_CHARS, MAX_HISTORY, MAX_TOKENS, getModel } from '../../../lib/ai/config';

/**
 * Assistant IA — conversation endpoint (hybrid architecture).
 *
 * Step 1 (token-free): factual and statistical questions are answered straight
 * from Supabase by `tryDirectAnswer`, with no Claude call at all.
 *
 * Step 2 (Claude): language tasks — writing, summaries, analysis, translation —
 * and anything step 1 can't classify go to the model named by ANTHROPIC_MODEL
 * (Haiku by default), which sees only the data its tools return, never the whole
 * dashboard.
 *
 * The Anthropic key lives in ANTHROPIC_API_KEY, read here only: this module is
 * a Route Handler, so it never reaches the browser bundle. Read tools run under
 * the user's Supabase client (RLS). Write tools are NOT executed here: the loop
 * answers "en attente de confirmation" and emits a `proposal` event, which the
 * UI turns into a Confirmer button wired to /api/assistant/confirm.
 */

const MAX_ITERATIONS = 6;

type ClientMessage = { role: 'user' | 'assistant'; content: string };
type Attachment = { type: 'lead' | 'property'; id: string; label?: string };

type Event =
  | { type: 'meta'; engine: 'direct' | 'model'; model?: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; name: string }
  | { type: 'proposal'; id: string; action: string; input: unknown; summary: string }
  | { type: 'error'; message: string }
  | { type: 'done' };

export async function POST(request: Request) {
  const resolved = await getAgentContext();
  if (!resolved.ok) {
    return Response.json(
      {
        error:
          resolved.error === 'auth'
            ? 'Session expirée. Reconnectez-vous pour utiliser l’assistant.'
            : 'Aucun espace de travail associé à ce compte.',
      },
      { status: resolved.error === 'auth' ? 401 : 403 },
    );
  }
  const ctx = resolved.context;

  let body: { messages?: ClientMessage[]; attachments?: Attachment[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: 'Requête invalide.' }, { status: 400 });
  }

  // Normalise the transcript: only the two roles, trimmed, capped, starting and
  // ending on a user message. Only the most recent turns are kept (token hygiene).
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
    .filter((m) => m.content.trim() !== '')
    .slice(-MAX_HISTORY);
  while (history.length > 0 && history[0].role !== 'user') history.shift();
  if (history.length === 0 || history[history.length - 1].role !== 'user') {
    return Response.json({ error: 'Aucune question à traiter.' }, { status: 400 });
  }

  const attachments = (Array.isArray(body.attachments) ? body.attachments : [])
    .filter((a) => (a?.type === 'lead' || a?.type === 'property') && typeof a.id === 'string')
    .slice(0, 5);

  const lastUser = history[history.length - 1].content;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: Event) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const finish = () => {
        if (closed) return;
        closed = true;
        controller.close();
      };

      // --- Step 1: try to answer without Claude -----------------------------
      try {
        const direct = await tryDirectAnswer(lastUser, ctx, attachments.length > 0);
        if (direct) {
          send({ type: 'meta', engine: 'direct' });
          for (const name of direct.sources) send({ type: 'tool', name });
          send({ type: 'text', text: direct.markdown });
          send({ type: 'done' });
          finish();
          return;
        }
      } catch {
        // A failure in the direct path must not block the request: fall through
        // to Claude, which can answer (and explain) the same question.
      }

      // --- Step 2: Claude -------------------------------------------------
      const apiKey = process.env.ANTHROPIC_API_KEY;
      if (!apiKey) {
        send({
          type: 'error',
          message: 'Cette demande nécessite l’IA, mais ANTHROPIC_API_KEY est absente côté serveur.',
        });
        send({ type: 'done' });
        finish();
        return;
      }

      const model = getModel();
      const messages: Anthropic.MessageParam[] = history.map((m) => ({ role: m.role, content: m.content }));

      // Never trust a frontend-supplied id. Keep only the attachments that
      // actually belong to the signed-in user's tenant — checked here under the
      // user's RLS-scoped client — so a forged id (e.g. another tenant's
      // property) is dropped and never even injected into the model's context.
      let safeAttachments = attachments;
      if (attachments.length > 0) {
        const leadIds = attachments.filter((a) => a.type === 'lead').map((a) => a.id);
        const propIds = attachments.filter((a) => a.type === 'property').map((a) => a.id);
        const [leadsRes, propsRes] = await Promise.all([
          leadIds.length ? ctx.supabase.from('leads').select('id').in('id', leadIds) : Promise.resolve({ data: [] }),
          propIds.length
            ? ctx.supabase.from('properties').select('id').in('id', propIds).not('id', 'like', hiddenIds(ctx))
            : Promise.resolve({ data: [] }),
        ]);
        const okLeads = new Set(((leadsRes.data ?? []) as { id: string }[]).map((r) => String(r.id)));
        const okProps = new Set(((propsRes.data ?? []) as { id: string }[]).map((r) => String(r.id)));
        safeAttachments = attachments.filter((a) => (a.type === 'lead' ? okLeads.has(a.id) : okProps.has(a.id)));
      }

      // Attachments are references, not data: the model still fetches the lead
      // or property with a tool, so nothing is asserted on its behalf.
      if (safeAttachments.length > 0) {
        const lines = safeAttachments.map((a) =>
          a.type === 'lead'
            ? `- lead_id = ${a.id}${a.label ? ` (${a.label})` : ''}`
            : `- property_id = ${a.id}${a.label ? ` (${a.label})` : ''}`,
        );
        const last = messages[messages.length - 1];
        last.content = `${String(last.content)}\n\n[Éléments joints par l'agent — récupère leurs données avec les outils avant de répondre]\n${lines.join(
          '\n',
        )}`;
      }

      const client = new Anthropic({ apiKey });
      send({ type: 'meta', engine: 'model', model });

      try {
        for (let iteration = 0; iteration < MAX_ITERATIONS; iteration += 1) {
          // No effort/thinking budget and no server-side fallback: the request
          // stays valid on Haiku (which rejects `effort`) and stays small.
          const modelStream = client.messages.stream(
            {
              model,
              max_tokens: MAX_TOKENS,
              system: [
                { type: 'text', text: ASSISTANT_RULES, cache_control: { type: 'ephemeral' } },
                { type: 'text', text: agentBrief(ctx) },
              ],
              tools: toolsFor(ctx),
              messages,
            },
            { signal: request.signal },
          );

          modelStream.on('text', (delta) => send({ type: 'text', text: delta }));
          const response = await modelStream.finalMessage();

          if (response.stop_reason === 'refusal') {
            send({
              type: 'error',
              message: 'Le modèle a refusé de traiter cette demande. Reformulez-la ou précisez votre intention.',
            });
            break;
          }
          if (response.stop_reason === 'max_tokens') {
            send({ type: 'error', message: 'Réponse interrompue : elle dépassait la longueur maximale.' });
            break;
          }

          const toolUses = response.content.filter(
            (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
          );
          if (toolUses.length === 0) break;

          messages.push({ role: 'assistant', content: response.content });

          const results: Anthropic.ToolResultBlockParam[] = [];
          for (const call of toolUses) {
            if (isWriteTool(call.name)) {
              // Prepared, never executed here.
              send({
                type: 'proposal',
                id: call.id,
                action: call.name,
                input: call.input,
                summary: describeAction(call.name, call.input),
              });
              results.push({
                type: 'tool_result',
                tool_use_id: call.id,
                content: JSON.stringify({
                  statut: 'EN_ATTENTE_DE_CONFIRMATION',
                  message:
                    "L'action est préparée et affichée à l'agent avec un bouton de confirmation. Elle n'est PAS exécutée. Annonce-la comme proposée, sans affirmer qu'elle est faite.",
                  autorise: ctx.canEdit,
                }),
              });
              continue;
            }

            send({ type: 'tool', name: call.name });
            try {
              const data = await runReadTool(call.name, call.input, ctx);
              results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(data) });
            } catch (error) {
              results.push({
                type: 'tool_result',
                tool_use_id: call.id,
                is_error: true,
                content: JSON.stringify({ erreur: error instanceof Error ? error.message : 'Erreur inconnue.' }),
              });
            }
          }

          messages.push({ role: 'user', content: results });
        }

        send({ type: 'done' });
        finish();
      } catch (error) {
        if (request.signal.aborted) {
          finish();
          return;
        }
        let message = 'L’assistant est momentanément indisponible. Réessayez dans un instant.';
        if (error instanceof Anthropic.AuthenticationError) {
          message = 'Clé API Claude invalide ou expirée (ANTHROPIC_API_KEY).';
        } else if (error instanceof Anthropic.RateLimitError) {
          message = 'Limite de requêtes atteinte. Réessayez dans quelques instants.';
        } else if (error instanceof Anthropic.BadRequestError) {
          message = `Requête refusée par l’API Claude : ${error.message}`;
        } else if (error instanceof Anthropic.APIError) {
          message = `Erreur de l’API Claude (${error.status ?? '—'}).`;
        }
        send({ type: 'error', message });
        send({ type: 'done' });
        finish();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
    },
  });
}
