import { getDatabase } from '@/lib/database.mjs';
import { APP_SESSION_SECONDS, SESSION_COOKIE, readSessionCookie, renewAppSession, sessionUser } from '@/lib/local-auth.mjs';
import { isAndroidApp } from '@/lib/app-presentation.mjs';
import { isSameOrigin, secureCookie } from '@/lib/request-origin.mjs';
import { errorResponse } from '@/lib/business.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
  try {
    const token = readSessionCookie(request.headers.get('cookie') || '');
    const user = token ? await sessionUser(getDatabase(), token, new URL(request.url).searchParams.get('portal')) : null;
    return Response.json({ authenticated: Boolean(user) }, { status: user ? 200 : 401, headers });
  } catch (error) {
    const result = errorResponse(error);
    return Response.json(result, { status: result.status, headers });
  }
}

// Session renewal is an authenticated, same-origin mutation. The app marker
// selects lifetime only; it never substitutes for a valid server session.
export async function POST(request: Request) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Cookie, User-Agent' });
  if (!isSameOrigin(request) || !isAndroidApp(request.headers.get('user-agent') || '')) {
    return Response.json({ error: 'Request is not permitted.' }, { status: 403, headers });
  }
  try {
    const token = readSessionCookie(request.headers.get('cookie') || '');
    const db = getDatabase();
    const user = token ? await sessionUser(db, token, new URL(request.url).searchParams.get('portal')) : null;
    if (!user) return Response.json({ authenticated: false }, { status: 401, headers });
    const renewed = await renewAppSession(db, token);
    // Customers retain their original session policy but can restore a valid login.
    const authenticated = renewed || Boolean(await sessionUser(db, token, new URL(request.url).searchParams.get('portal')));
    if (renewed) headers.set('Set-Cookie', `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${APP_SESSION_SECONDS}${secureCookie(request) ? '; Secure' : ''}`);
    return Response.json({ authenticated }, { status: authenticated ? 200 : 401, headers });
  } catch (error) {
    const result = errorResponse(error);
    return Response.json(result, { status: result.status, headers });
  }
}
