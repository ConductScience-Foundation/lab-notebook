import { NextRequest, NextResponse } from 'next/server';
import {
  listLocalVaultUsers,
  loginLocalVaultUser,
  registerLocalVaultUser,
  verifyVaultSessionToken,
} from '@/lib/server/elnVaultEngine';

export const dynamic = 'force-dynamic';
const COOKIE_NAME = 'cs_notebook_session';

export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const user = verifyVaultSessionToken(token);
  const users = listLocalVaultUsers();
  const authMode = process.env.NOTEBOOK_AUTH_MODE === 'required' ? 'required' : 'local-optional';
  const oidcEnabled = Boolean(process.env.OIDC_ISSUER_URL && process.env.OIDC_CLIENT_ID);
  return NextResponse.json({
    authMode,
    oidcEnabled,
    needsInitialSetup: users.length === 0,
    user,
    colleagues: users.map((u) => ({ email: u.email, displayName: u.displayName, role: u.role })),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'register' | 'setup' | 'login' | 'logout';
    email?: string;
    displayName?: string;
    password?: string;
    orcid?: string;
  };

  if (body.action === 'logout') {
    const res = NextResponse.json({ ok: true, user: null });
    res.cookies.delete(COOKIE_NAME);
    return res;
  }

  try {
    const result =
      body.action === 'login'
        ? loginLocalVaultUser({
            email: String(body.email || ''),
            password: String(body.password || ''),
          })
        : registerLocalVaultUser({
            email: String(body.email || ''),
            displayName: String(body.displayName || ''),
            password: String(body.password || ''),
            orcid: body.orcid,
          });

    const res = NextResponse.json({ ok: true, user: result.user });
    res.cookies.set(COOKIE_NAME, result.sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 86400,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Authentication failed.' },
      { status: 400 }
    );
  }
}
