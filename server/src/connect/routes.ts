// /api/v1: the data dashboard API. Everything except sign-in needs a session.

import express, { type NextFunction, type Request, type Response } from 'express';
import type { AuthConfig, Mapping, Role } from '../../../shared/connect.js';
import { audit, type Sql } from './db.js';
import { authorizeUrl, endSession, finishOidc, isProvider, loadUser, requireJsonForWrites, requireRole, requireUser, startSession, type AuthOptions } from './auth.js';
import { MAX_IMPORT_BYTES, UserError, commitImport, createAssessmentImport, createRosterImport, discardImport, getPreview, isSourceId, remapImport, resolveRow } from './imports.js';
import { looksLikeRoster } from './roster.js';
import { auditLog, canSeeStudent, classView, dataStatus, me, overview, searchStudents, studentProfile } from './views.js';

type Handler = (req: Request, res: Response) => unknown | Promise<unknown>;
const wrap = (fn: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof UserError) return res.status(e.status).json({ error: e.message });
    next(e);
  }
};

const ADMIN: Role[] = ['school_admin', 'district_admin'];

export function connectRouter(db: Sql, opts: AuthOptions) {
  const r = express.Router();
  r.use(express.json({ limit: Math.ceil((MAX_IMPORT_BYTES * 1.1) / 1024) + 'kb' }));
  r.use(requireJsonForWrites);
  r.use(loadUser(db));
  r.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // ---- sign-in ----
  r.get('/auth/config', (_req, res) => {
    const cfg: AuthConfig = { providers: [...(opts.google ? ['google' as const] : []), ...(opts.microsoft ? ['microsoft' as const] : [])], devLogin: opts.devLogin };
    if (opts.devLogin)
      cfg.devUsers = db
        .prepare(
          `SELECT email, given_name || ' ' || family_name AS name, role FROM staff WHERE active = 1 AND email IS NOT NULL
           ORDER BY CASE role WHEN 'district_admin' THEN 0 WHEN 'school_admin' THEN 1 ELSE 2 END, family_name LIMIT 40`,
        )
        .all() as AuthConfig['devUsers'];
    res.json(cfg);
  });

  r.get('/auth/start/:provider', (req, res) => {
    const p = String(req.params.provider);
    if (!isProvider(p) || !(p === 'google' ? opts.google : opts.microsoft)) return res.status(404).send('This sign-in option is not set up.');
    res.redirect(authorizeUrl(db, opts, p));
  });

  r.get(
    '/auth/callback/:provider',
    wrap(async (req, res) => {
      const p = String(req.params.provider);
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      if (!isProvider(p) || !code || !state) return res.redirect('/?signin=failed');
      const out = await finishOidc(db, opts, p, code, state);
      if ('error' in out) return res.redirect(`/?signin=${encodeURIComponent(out.error)}`);
      startSession(db, res, opts, out.staffId);
      res.redirect('/');
    }),
  );

  r.post('/auth/dev-login', (req, res) => {
    if (!opts.devLogin) return res.status(404).json({ error: 'Not found' });
    const email = String(req.body?.email ?? '').toLowerCase();
    const s = db.prepare('SELECT id FROM staff WHERE email = ? AND active = 1').get(email) as { id: string } | undefined;
    if (!s) return res.status(404).json({ error: 'No staff member with that email.' });
    startSession(db, res, opts, s.id);
    audit(db, s.id, 'auth.login', null, 'demo sign-in');
    res.json({ ok: true });
  });

  r.post('/auth/logout', (req, res) => {
    if (req.user) audit(db, req.user.id, 'auth.logout');
    endSession(db, req, res);
    res.json({ ok: true });
  });

  // ---- everything below needs a signed-in user ----
  r.use(requireUser);

  r.get('/me', (req, res) => res.json(me(db, req.user!, opts.devLogin)));

  r.get('/classes/:id', (req, res) => {
    const v = classView(db, req.user!, String(req.params.id));
    if (!v) return res.status(404).json({ error: 'Class not found.' });
    audit(db, req.user!.id, 'view.class', String(req.params.id), `${v.rows.length} students`);
    res.json(v);
  });

  r.get('/students', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (q.trim().length < 2) return res.json([]);
    res.json(searchStudents(db, req.user!, q));
  });

  r.get('/students/:id', (req, res) => {
    const p = studentProfile(db, req.user!, String(req.params.id));
    if (!p) return res.status(404).json({ error: 'Student not found.' });
    audit(db, req.user!.id, 'view.student', String(req.params.id));
    res.json(p);
  });

  r.get('/overview', requireRole(...ADMIN), (req, res) => {
    audit(db, req.user!.id, 'view.overview');
    res.json(overview(db, req.user!));
  });

  // ---- data imports (district admins) ----
  const districtAdmin = requireRole('district_admin');

  r.get('/data/status', districtAdmin, (_req, res) => res.json(dataStatus(db)));

  r.post(
    '/imports',
    districtAdmin,
    wrap((req, res) => {
      const files = Array.isArray(req.body?.files) ? (req.body.files as unknown[]) : [];
      const clean = files
        .filter((f): f is { name: string; text: string } => !!f && typeof (f as { name: unknown }).name === 'string' && typeof (f as { text: unknown }).text === 'string')
        .map((f) => ({ name: f.name.slice(0, 200), text: f.text }));
      if (!clean.length) throw new UserError('Choose a file to upload.');
      if (clean.reduce((n, f) => n + f.text.length, 0) > MAX_IMPORT_BYTES) throw new UserError('That upload is over 25 MB. Split it into smaller files.');
      const kind = req.body?.kind;
      if (kind === 'roster' || (kind === undefined || kind === 'auto') && looksLikeRoster(clean)) return res.json(createRosterImport(db, req.user!.id, clean));
      if (clean.length > 1) throw new UserError('Upload one assessment file at a time.');
      const forced = isSourceId(kind) ? kind : undefined;
      res.json(createAssessmentImport(db, req.user!.id, clean[0].name, clean[0].text, forced));
    }),
  );

  r.get('/imports/:id', districtAdmin, (req, res) => {
    const p = getPreview(db, String(req.params.id));
    if (!p) return res.status(404).json({ error: 'Import not found.' });
    res.json(p);
  });

  r.post('/imports/:id/mapping', districtAdmin, wrap((req, res) => res.json(remapImport(db, req.user!.id, String(req.params.id), (req.body?.mapping ?? {}) as Mapping))));

  r.post(
    '/imports/:id/rows/:row',
    districtAdmin,
    wrap((req, res) => {
      const sid = req.body?.studentId;
      res.json(resolveRow(db, req.user!.id, String(req.params.id), Number(String(req.params.row)), typeof sid === 'string' && sid ? sid : null));
    }),
  );

  r.post('/imports/:id/commit', districtAdmin, wrap((req, res) => res.json(commitImport(db, req.user!.id, String(req.params.id)))));

  r.post(
    '/imports/:id/discard',
    districtAdmin,
    wrap((req, res) => {
      discardImport(db, req.user!.id, String(req.params.id));
      res.json({ ok: true });
    }),
  );

  r.get('/audit', districtAdmin, (_req, res) => res.json(auditLog(db)));

  r.use((_req: Request, res: Response) => res.status(404).json({ error: 'Not found' }));
  return r;
}
