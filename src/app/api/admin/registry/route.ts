import { requireAdmin, errorResponse } from '../../../../lib/admin/authz';
import { buildRegistry } from '../../../../lib/admin/registry';

export const dynamic = 'force-dynamic';

/** Return the whole admin registry for the signed-in platform admin. */
export async function GET() {
  try {
    const caller = await requireAdmin();
    const registry = await buildRegistry(caller);
    return Response.json(registry);
  } catch (err) {
    return errorResponse(err);
  }
}
