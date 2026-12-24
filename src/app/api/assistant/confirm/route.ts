import { revalidatePath } from 'next/cache';
import { getAgentContext } from '../../../../lib/ai/context';
import { executeAction, isWriteTool } from '../../../../lib/ai/tools';

/**
 * Execute an action the assistant proposed, after the agent confirmed it in the
 * UI. This is the only path that writes: the conversation endpoint never does.
 *
 * Authorization is checked twice — the role (owner/editor) in `executeAction`,
 * then RLS on the write itself, since every query goes through the user's own
 * Supabase client. A `viewer` therefore gets a clear message, not a raw error.
 */
export async function POST(request: Request) {
  const resolved = await getAgentContext();
  if (!resolved.ok) {
    return Response.json(
      {
        ok: false,
        message:
          resolved.error === 'auth'
            ? 'Session expirée. Reconnectez-vous.'
            : 'Aucun espace de travail associé à ce compte.',
      },
      { status: resolved.error === 'auth' ? 401 : 403 },
    );
  }

  let body: { action?: string; input?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, message: 'Requête invalide.' }, { status: 400 });
  }

  const action = String(body.action ?? '');
  if (!isWriteTool(action)) {
    return Response.json({ ok: false, message: 'Action inconnue.' }, { status: 400 });
  }

  const result = await executeAction(action, body.input, resolved.context);
  if (!result.ok) {
    return Response.json(result, { status: 400 });
  }

  // Refresh the CRM screens the action touched, so the change is visible as
  // soon as the agent leaves the assistant.
  for (const path of result.revalidate) revalidatePath(path);

  return Response.json({ ok: true, message: result.message });
}
