import type { NextRequest } from 'next/server';
import { vcard } from '../../../../core/micropage';
import { loadMicropage } from '../micropage-data';

/** "Enregistrer mon contact": the agent's card as a .vcf file. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const page = await loadMicropage(tenant, Object.fromEntries(request.nextUrl.searchParams));
  if (!page) return new Response('Contact indisponible.', { status: 404 });
  const file = page.content.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'contact';
  return new Response(vcard(page.content, `${request.nextUrl.origin}/vitrine/${tenant}`), {
    headers: { 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `attachment; filename="${file}.vcf"`, 'Cache-Control': 'private, no-store' },
  });
}
