// Sign-in: Google or Microsoft (OpenID Connect, authorization code + PKCE),
// plus an optional demo sign-in for local testing with sample data only.
// Only staff who are in the roster (or listed in ADMIN_EMAILS) can sign in.

import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { Role } from '../../../shared/connect.js';
import { audit, nowIso, type Sql } from './db.js';

export interface AuthOptions {
  publicUrl: string;
  devLogin: boolean;
  google?: { clientId: string; clientSecret: string; hostedDomain?: string };
  microsoft?: { clientId: string; clientSecret: string; tenant: string };
  sessionHours: number;
}

export function authOptionsFromEnv(env = process.env): AuthOptions {
  return {
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 3001}`).replace(/\/$/, ''),
    devLogin: env.DEV_LOGIN === '1',
    google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, hostedDomain: env.GOOGLE_HOSTED_DOMAIN } : undefined,
    microsoft:
      env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET
        ? { clientId: env.MICROSOFT_CLIENT_ID, clientSecret: env.MICROSOFT_CLIENT_SECRET, tenant: env.MICROSOFT_TENANT ?? 'organizations' }
        : undefined,
    sessionHours: Number(env.SESSION_HOURS) || 12,
  };
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  schoolIds: string[];
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: User;
  }
}

export const COOKIE = 'eda_session';
const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function startSession(db: Sql, res: Response, opts: AuthOptions, staffId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + opts.sessionHours * 3600_000);
  db.prepare('INSERT INTO sessions (token_hash, staff_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(hash(token), staffId, nowIso(), expires.toISOString());
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(nowIso());
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: opts.publicUrl.startsWith('https://'),
    expires,
    path: '/',
  });
}

export function endSession(db: Sql, req: Request, res: Response) {
  const token = readCookie(req, COOKIE);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token));
  res.clearCookie(COOKIE, { path: '/' });
}

export function loadUser(db: Sql) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = readCookie(req, COOKIE);
    if (token) {
      const row = db
        .prepare(
          `SELECT s.id, s.email, s.given_name, s.family_name, s.role, s.school_ids FROM sessions x JOIN staff s ON s.id = x.staff_id
           WHERE x.token_hash = ? AND x.expires_at > ? AND s.active = 1`,
        )
        .get(hash(token), nowIso()) as { id: string; email: string; given_name: string; family_name: string; role: Role; school_ids: string } | undefined;
      if (row) req.user = { id: row.id, email: row.email, name: `${row.given_name} ${row.family_name}`.trim() || row.email, role: row.role, schoolIds: JSON.parse(row.school_ids) };
    }
    next();
  };
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have access to this page.' });
    next();
  };
}

/** State-changing requests must be JSON, which a cross-site form can't send without a CORS preflight. */
export function requireJsonForWrites(req: Request, res: Response, next: NextFunction) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
  next();
}

// ---- OpenID Connect ----

type Provider = 'google' | 'microsoft';

function endpoints(p: Provider, opts: AuthOptions) {
  if (p === 'google')
    return {
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token',
      userinfo: 'https://openidconnect.googleapis.com/v1/userinfo',
      cfg: opts.google,
    };
  const t = encodeURIComponent(opts.microsoft?.tenant ?? 'organizations');
  return {
    authorize: `https://login.microsoftonline.com/${t}/oauth2/v2.0/authorize`,
    token: `https://login.microsoftonline.com/${t}/oauth2/v2.0/token`,
    userinfo: 'https://graph.microsoft.com/oidc/userinfo',
    cfg: opts.microsoft,
  };
}

export const isProvider = (p: string): p is Provider => p === 'google' || p === 'microsoft';

export function authorizeUrl(db: Sql, opts: AuthOptions, p: Provider): string {
  const e = endpoints(p, opts);
  if (!e.cfg) throw new Error('not configured');
  const state = crypto.randomBytes(24).toString('base64url');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  db.prepare("DELETE FROM oauth_states WHERE created_at < ?").run(new Date(Date.now() - 600_000).toISOString());
  db.prepare('INSERT INTO oauth_states (state, verifier, provider, created_at) VALUES (?, ?, ?, ?)').run(state, verifier, p, nowIso());
  const params = new URLSearchParams({
    client_id: e.cfg.clientId,
    response_type: 'code',
    redirect_uri: `${opts.publicUrl}/api/v1/auth/callback/${p}`,
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  if (p === 'google' && opts.google?.hostedDomain) params.set('hd', opts.google.hostedDomain);
  return `${e.authorize}?${params}`;
}

/** Exchanges the code, reads the verified email from the provider, and returns the staff id or an error. */
export async function finishOidc(db: Sql, opts: AuthOptions, p: Provider, code: string, state: string, fetchImpl = fetch): Promise<{ staffId: string } | { error: string }> {
  const row = db.prepare('SELECT verifier, provider, created_at FROM oauth_states WHERE state = ?').get(state) as { verifier: string; provider: string; created_at: string } | undefined;
  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);
  if (!row || row.provider !== p || Date.parse(row.created_at) < Date.now() - 600_000) return { error: 'Sign-in expired. Please try again.' };
  const e = endpoints(p, opts);
  if (!e.cfg) return { error: 'This sign-in option is not set up.' };
  const tokenRes = await fetchImpl(e.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${opts.publicUrl}/api/v1/auth/callback/${p}`,
      client_id: e.cfg.clientId,
      client_secret: e.cfg.clientSecret,
      code_verifier: row.verifier,
    }),
  });
  if (!tokenRes.ok) return { error: 'Sign-in failed. Please try again.' };
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) return { error: 'Sign-in failed. Please try again.' };
  const infoRes = await fetchImpl(e.userinfo, { headers: { Authorization: `Bearer ${access_token}` } });
  if (!infoRes.ok) return { error: 'Sign-in failed. Please try again.' };
  const info = (await infoRes.json()) as { email?: string; email_verified?: boolean; hd?: string; preferred_username?: string };
  const email = (info.email ?? '').toLowerCase();
  if (!email) return { error: 'Your account did not share an email address.' };
  if (p === 'google' && info.email_verified === false) return { error: 'Your Google email is not verified.' };
  if (p === 'google' && opts.google?.hostedDomain && info.hd !== opts.google.hostedDomain) return { error: 'Please sign in with your district account.' };
  const staff = db.prepare('SELECT id FROM staff WHERE email = ? AND active = 1').get(email) as { id: string } | undefined;
  if (!staff) {
    audit(db, null, 'auth.denied', null, `${p}: ${email}`);
    return { error: "Your account isn't in this district's roster yet. Ask your district admin to add you." };
  }
  audit(db, staff.id, 'auth.login', null, p);
  return { staffId: staff.id };
}
