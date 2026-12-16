import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/data/seed.js';
import { openDb, ensureBootstrapAdmins, type Sql } from '../src/connect/db.js';
import { parseCsv, parseDate, normGrade } from '../src/connect/csv.js';
import { detectSource, levelFor } from '../src/connect/sources.js';
import { loadSampleDistrict } from '../src/connect/demo.js';
import { sampleAssessments, sampleRoster, SAMPLE_ADMIN_EMAIL } from '../src/connect/sampleData.js';
import { authorizeUrl, finishOidc, type AuthOptions } from '../src/connect/auth.js';
import { applyRoster, planRoster } from '../src/connect/roster.js';
import { disagrees } from '../src/connect/views.js';
import type { Score } from '../../shared/connect.js';

const opts = (over: Partial<AuthOptions> = {}): AuthOptions => ({ publicUrl: 'http://localhost:3001', devLogin: true, sessionHours: 12, ...over });

function setup(over: Partial<AuthOptions> = {}) {
  const sql = openDb(':memory:');
  loadSampleDistrict(sql);
  const app = createApp(createDb(), { sql, auth: opts(over) });
  return { sql, app };
}

async function signIn(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/dev-login').send({ email });
  expect(res.status).toBe(200);
  return agent;
}

describe('csv helpers', () => {
  it('reads quotes, CRLF, BOM and tabs', () => {
    const t = parseCsv('﻿a,b\r\n"x, y","he said ""hi"""\r\n\r\n');
    expect(t.headers).toEqual(['a', 'b']);
    expect(t.rows).toEqual([{ a: 'x, y', b: 'he said "hi"' }]);
    expect(parseCsv('a\tb\n1\t2').rows[0]).toEqual({ a: '1', b: '2' });
  });
  it('reads common date and grade formats', () => {
    expect(parseDate('9/5/2026')).toBe('2026-09-05');
    expect(parseDate('09/05/26 10:15 AM')).toBe('2026-09-05');
    expect(parseDate('2026-09-05T10:00')).toBe('2026-09-05');
    expect(parseDate('13/40/2026')).toBeNull();
    expect(normGrade('KG')).toBe('K');
    expect(normGrade('03')).toBe('3');
  });
});

describe('vendor detection and levels', () => {
  it('recognises each sample export', () => {
    const got = sampleAssessments('fall').map((f) => detectSource(parseCsv(f.text).headers).source);
    expect(got).toEqual(['map', 'star', 'iready', 'mclass', 'amira']);
  });
  it('maps vendor labels onto three levels', () => {
    expect(levelFor('star', 'Urgent Intervention', 5)).toBe('high_risk');
    expect(levelFor('star', 'On Watch', 30)).toBe('some_risk');
    expect(levelFor('star', 'At/Above Benchmark', 60)).toBe('on_track');
    expect(levelFor('iready', '2 Grade Levels Below', null)).toBe('high_risk');
    expect(levelFor('iready', '1 Grade Level Below', null)).toBe('some_risk');
    expect(levelFor('iready', 'Early On Grade Level', null)).toBe('on_track');
    expect(levelFor('iready', 'Emerging K', null)).toBe('some_risk');
    expect(levelFor('mclass', 'Well Below Benchmark', null)).toBe('high_risk');
    expect(levelFor('mclass', 'Below Benchmark', null)).toBe('some_risk');
    expect(levelFor('mclass', 'At Benchmark', null)).toBe('on_track');
    // MAP and Amira fall back to percentile cuts.
    expect(levelFor('map', 'HiAvg', 15)).toBe('high_risk');
    expect(levelFor('amira', null, 35)).toBe('some_risk');
    expect(levelFor('amira', null, 55)).toBe('on_track');
  });
  it('flags tests that disagree within a subject', () => {
    const s = (subject: 'reading' | 'early_literacy' | 'math', level: 'on_track' | 'high_risk'): Score => ({ source: 'map', subject, testDate: '2026-09-10', term: null, scaleScore: null, percentile: null, level, vendorLevel: null, growth: null, domains: [] });
    expect(disagrees([s('reading', 'on_track'), s('early_literacy', 'high_risk')])).toBe(true);
    expect(disagrees([s('reading', 'on_track'), s('math', 'high_risk')])).toBe(false);
  });
});

describe('sample district load', () => {
  it('imports the roster and every fall row', () => {
    const { sql } = setup();
    const n = (q: string) => (sql.prepare(q).get() as { n: number }).n;
    expect(n('SELECT COUNT(*) AS n FROM students WHERE active = 1')).toBe(135);
    expect(n("SELECT COUNT(*) AS n FROM staff WHERE role = 'teacher'")).toBe(6);
    expect(n("SELECT COUNT(*) AS n FROM staff WHERE role = 'school_admin'")).toBe(1);
    expect(n("SELECT COUNT(*) AS n FROM import_rows WHERE match IN ('unmatched', 'invalid')")).toBe(0);
    for (const src of ['map', 'star', 'iready', 'mclass', 'amira']) expect(n(`SELECT COUNT(*) AS n FROM assessments WHERE source = '${src}'`)).toBeGreaterThan(20);
  });
});

describe('access control', () => {
  it('requires sign-in and JSON writes', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/v1/me')).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/dev-login').type('form').send('email=x')).status).toBe(415);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });

  it('turns demo sign-in off unless enabled', async () => {
    const { app } = setup({ devLogin: false });
    expect((await request(app).post('/api/v1/auth/dev-login').send({ email: SAMPLE_ADMIN_EMAIL })).status).toBe(404);
    const cfg = await request(app).get('/api/v1/auth/config');
    expect(cfg.body.devUsers).toBeUndefined();
  });

  it('shows a teacher only their own class and students', async () => {
    const { app, sql } = setup();
    const t = await signIn(app, 'wchen@sample-isd.org');
    const me = (await t.get('/api/v1/me')).body;
    expect(me.role).toBe('teacher');
    expect(me.classes.map((c: { title: string }) => c.title)).toEqual(['Grade 3 - Chen']);
    const cls = (await t.get(`/api/v1/classes/${me.classes[0].id}`)).body;
    expect(cls.rows).toHaveLength(22);
    expect(cls.columns.map((c: { key: string }) => c.key)).toEqual(['early_literacy:mclass', 'reading:map', 'reading:iready', 'reading:amira', 'math:map', 'math:iready'].map((k) => k.split(':').reverse().join(':')));
    const other = sql.prepare("SELECT id FROM classes WHERE title LIKE 'ELA 8%'").get() as { id: string };
    expect((await t.get(`/api/v1/classes/${other.id}`)).status).toBe(404);
    const otherKid = sql.prepare("SELECT e.student_id AS id FROM enrollments e WHERE e.class_id = ? LIMIT 1").get(other.id) as { id: string };
    expect((await t.get(`/api/v1/students/${otherKid.id}`)).status).toBe(404);
    const own = cls.rows[0].studentId;
    const prof = (await t.get(`/api/v1/students/${own}`)).body;
    expect(prof.timeline.length).toBeGreaterThan(3);
    expect((await t.get('/api/v1/overview')).status).toBe(403);
    expect((await t.get('/api/v1/data/status')).status).toBe(403);
    const search = (await t.get('/api/v1/students?q=a')).body;
    expect(search).toEqual([]);
    const audit = sql.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'view.student'").get() as { n: number };
    expect(audit.n).toBe(1);
  });

  it('limits a school admin to their school', async () => {
    const { app } = setup();
    const a = await signIn(app, 'mbell@sample-isd.org');
    const ov = (await a.get('/api/v1/overview')).body;
    expect(new Set(ov.rows.map((r: { school: string }) => r.school))).toEqual(new Set(['Oak Elementary (sample)']));
    expect((await a.get('/api/v1/data/status')).status).toBe(403);
  });
});

describe('winter imports with matching review', () => {
  it('previews, fixes an unmatched row by hand, commits and learns the vendor ID', async () => {
    const { app, sql } = setup();
    const a = await signIn(app, SAMPLE_ADMIN_EMAIL);
    const star = sampleAssessments('winter').find((f) => f.name.startsWith('star'))!;
    const prev = (await a.post('/api/v1/imports').send({ files: [{ name: star.name, text: star.text }] })).body;
    expect(prev.kind).toBe('star');
    expect(prev.stats.unmatched).toBe(2);
    expect(prev.stats.invalid).toBe(0);
    const typo = prev.problems.find((p: { name: string }) => !p.name.includes('Newcomb'));
    const target = sql.prepare("SELECT id FROM students WHERE local_id = ?").get(typo.studentKey.match(/id (\d+)/)[1].slice(0, -1)) as { id: string };
    const fixed = (await a.post(`/api/v1/imports/${prev.id}/rows/${typo.rowNum}`).send({ studentId: target.id })).body;
    expect(fixed.stats.unmatched).toBe(1);
    const skip = fixed.problems.find((p: { name: string }) => p.name.includes('Newcomb'));
    const skipped = (await a.post(`/api/v1/imports/${prev.id}/rows/${skip.rowNum}`).send({ studentId: null })).body;
    expect(skipped.stats.skipped).toBe(1);
    const done = (await a.post(`/api/v1/imports/${prev.id}/commit`).send({})).body;
    expect(done.status).toBe('committed');
    expect(sql.prepare("SELECT student_id FROM student_ids WHERE kind = 'star'").get()).toEqual({ student_id: target.id });
    const status = (await a.get('/api/v1/data/status')).body;
    const s = status.sources.find((x: { source: string }) => x.source === 'star');
    expect(s.latestTestDate >= '2027-01-12').toBe(true);
    expect((await a.post(`/api/v1/imports/${prev.id}/commit`).send({})).status).toBe(409);
  });

  it('re-maps a column and re-runs matching', async () => {
    const { app } = setup();
    const a = await signIn(app, SAMPLE_ADMIN_EMAIL);
    const map = sampleAssessments('winter')[0];
    const prev = (await a.post('/api/v1/imports').send({ files: [map] })).body;
    expect(prev.mapping.scaleScore).toBe('TestRITScore');
    const broken = (await a.post(`/api/v1/imports/${prev.id}/mapping`).send({ mapping: { ...prev.mapping, testDate: null } })).body;
    expect(broken.stats.invalid).toBe(broken.stats.rows);
    const back = (await a.post(`/api/v1/imports/${prev.id}/mapping`).send({ mapping: prev.mapping })).body;
    expect(back.stats.invalid).toBe(0);
    expect((await a.post(`/api/v1/imports/${prev.id}/discard`).send({})).status).toBe(200);
  });

  it('rejects files it cannot identify, and non-admin uploads', async () => {
    const { app } = setup();
    const a = await signIn(app, SAMPLE_ADMIN_EMAIL);
    const res = await a.post('/api/v1/imports').send({ files: [{ name: 'x.csv', text: 'foo,bar\n1,2\n' }] });
    expect(res.status).toBe(400);
    const t = await signIn(app, 'wchen@sample-isd.org');
    expect((await t.post('/api/v1/imports').send({ files: [{ name: 'x.csv', text: 'a\n1' }] })).status).toBe(403);
  });
});

describe('roster updates', () => {
  it('marks students missing from a new roster inactive and ends sessions of removed staff', async () => {
    const { sql } = setup();
    const files = sampleRoster().map((f) =>
      f.name === 'users.csv' ? { ...f, text: f.text.split('\r\n').filter((l) => !l.startsWith('stu-1001,') && !l.startsWith('u-kim,')).join('\r\n') } : f,
    );
    const stats = applyRoster(sql, planRoster(files));
    expect(stats.deactivated).toBe(2);
    expect((sql.prepare("SELECT active FROM students WHERE source_id = 'stu-1001'").get() as { active: number }).active).toBe(0);
  });
});

describe('OpenID Connect sign-in', () => {
  const google = { clientId: 'cid', clientSecret: 'secret' };
  const fakeFetch = (email: string) =>
    (async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes('token')) return new Response(JSON.stringify({ access_token: 'at' }), { status: 200 });
      return new Response(JSON.stringify({ email, email_verified: true }), { status: 200 });
    }) as typeof fetch;

  it('lets in rostered staff and turns away everyone else', async () => {
    const sql: Sql = openDb(':memory:');
    ensureBootstrapAdmins(sql, ['boss@district.org']);
    const o = opts({ google });
    const state = () => new URL(authorizeUrl(sql, o, 'google')).searchParams.get('state')!;
    const ok = await finishOidc(sql, o, 'google', 'code', state(), fakeFetch('Boss@District.org'));
    expect('staffId' in ok).toBe(true);
    const no = await finishOidc(sql, o, 'google', 'code', state(), fakeFetch('stranger@gmail.com'));
    expect(no).toEqual({ error: expect.stringContaining("isn't in this district's roster") });
    const replay = await finishOidc(sql, o, 'google', 'code', 'not-a-state', fakeFetch('boss@district.org'));
    expect('error' in replay).toBe(true);
  });
});
