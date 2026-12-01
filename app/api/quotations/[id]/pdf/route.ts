import { getDatabase } from '@/lib/database.mjs';
import { getPortalUser } from '@/lib/portal-auth';
import { privateQuotationPdfResponse } from '@/lib/quotation-pdf.mjs';
import { errorResponse } from '@/lib/business.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getPortalUser();
    if (!user) return Response.json({ error: 'Sign in to continue.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
    const { id } = await params;
    return await privateQuotationPdfResponse(getDatabase(), user, id);
  } catch (error) {
    const result = errorResponse(error);
    return Response.json(result, { status: result.status, headers: { 'Cache-Control': 'private, no-store' } });
  }
}

export const maxDuration=60;
