import express, { type Request, type Response } from 'express';
import type { MathResponse, MathScreenerForm, ReadingAttemptRequest, SessionLog } from '../../shared/types.js';
import { createDb, type Db } from './data/seed.js';
import { BAND_LABEL, MATH_LESSONS, MATH_SKILLS, bandForGrade, itemsForBand, toPublic } from './data/mathItems.js';
import { PASSAGES, READER_PROFILES, passagePublic, passageSummary } from './data/passages.js';
import { scoreScreener } from './logic/mathScoring.js';
import { scoreReadingAttempt } from './logic/readingScoring.js';
import { readingRisk } from './logic/scoring.js';
import { analyzeText } from './logic/textSupport.js';
import type { Sql } from './connect/db.js';
import type { AuthOptions } from './connect/auth.js';
import { connectRouter } from './connect/routes.js';
import { securityHeaders } from './connect/security.js';
import { buildDashboard, buildStudentDetail, contentCards, familyLetter, fullName, teacherSummary } from './views.js';

function lessonsFor(subject: 'math' | 'reading', focusId: string): string[] {
  if (subject === 'math') return MATH_LESSONS[focusId] ?? [];
  return (READER_PROFILES as Record<string, { lessons: string[] }>)[focusId]?.lessons ?? [];
}

export interface ConnectSetup {
  sql: Sql;
  auth: AuthOptions;
}

export function createApp(db: Db = createDb(), connect?: ConnectSetup) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders(process.env.NODE_ENV === 'production'));
  // The data dashboard API has its own body limits (large CSV uploads), so it is mounted first.
  if (connect) app.use('/api/v1', connectRouter(connect.sql, connect.auth));
  app.use(express.json({ limit: '200kb' }));

  const bad = (res: Response, msg: string, code = 400) => res.status(code).json({ error: msg });

  app.get('/api/health', (_req, res) => res.json({ ok: true, today: db.today, syntheticData: true }));

  app.get('/api/teachers', (_req, res) => {
    res.json([...db.teachers.values()].map((t) => teacherSummary(db, t)));
  });

  app.get('/api/dashboard/:teacherId', (req, res) => {
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    const data = buildDashboard(db, req.params.teacherId, section);
    if (!data) return bad(res, 'Teacher not found', 404);
    res.json(data);
  });

  app.get('/api/students/:id', (req, res) => {
    const d = buildStudentDetail(db, req.params.id);
    if (!d) return bad(res, 'Student not found', 404);
    res.json(d);
  });

  app.get('/api/students/:id/family-letter', (req, res) => {
    const lang = req.query.lang === 'es' ? 'es' : 'en';
    const letter = familyLetter(db, req.params.id, lang);
    if (!letter) return bad(res, 'Student not found', 404);
    res.json(letter);
  });

  app.post('/api/students/:id/family-letter/sent', (req, res) => {
    if (!db.students.has(req.params.id)) return bad(res, 'Student not found', 404);
    db.parentReportsSent.add(req.params.id);
    res.json({ ok: true });
  });

  // One-tap session log: attendance and minutes build the fidelity record.
  app.post('/api/groups/:id/sessions', (req: Request, res) => {
    const g = db.groups.find((x) => x.id === req.params.id);
    if (!g) return bad(res, 'Group not found', 404);
    const presentIds: string[] = Array.isArray(req.body?.presentIds) ? req.body.presentIds.filter((id: unknown) => typeof id === 'string' && g.studentIds.includes(id)) : g.studentIds;
    const minutes = Number(req.body?.minutes) > 0 ? Math.min(90, Number(req.body.minutes)) : g.sessions[0]?.minutes ?? 15;
    const session: SessionLog = { date: db.today, minutes, presentIds };
    g.sessions.push(session);
    g.nextLessonIndex = g.lessons.length ? (g.nextLessonIndex + 1) % g.lessons.length : 0;
    res.json(g);
  });

  // Save teacher-adjusted suggested groups as new intervention groups.
  app.post('/api/teachers/:id/groups', (req, res) => {
    const t = db.teachers.get(req.params.id);
    if (!t) return bad(res, 'Teacher not found', 404);
    const groups = Array.isArray(req.body?.groups) ? req.body.groups : null;
    if (!groups) return bad(res, 'Expected { groups: [...] }');
    const allowed = new Set(t.classIds.flatMap((cid) => db.classes.get(cid)!.studentIds));
    const created = [];
    for (const g of groups) {
      const ids: string[] = (Array.isArray(g.studentIds) ? g.studentIds : []).filter((id: unknown) => typeof id === 'string' && allowed.has(id));
      if (!ids.length || typeof g.focusId !== 'string') continue;
      // A student is only in one group at a time.
      for (const existing of db.groups) existing.studentIds = existing.studentIds.filter((id) => !ids.includes(id));
      const target = typeof g.existingGroupId === 'string' ? db.groups.find((x) => x.id === g.existingGroupId && x.teacherId === t.id) : undefined;
      if (target) {
        target.studentIds.push(...ids);
        target.classIds = [...new Set([...target.classIds, ...ids.map((id) => db.students.get(id)!.classIds[0])])];
        created.push(target);
        continue;
      }
      const dash = buildDashboard(db, t.id)!;
      const focus = dash.focusDefs.find((f) => f.id === g.focusId);
      const lessons = lessonsFor(t.subject, g.focusId);
      const group = {
        id: `g-${t.id.slice(2)}-${db.groups.length + 1}-${Date.now() % 100000}`,
        teacherId: t.id,
        classIds: [...new Set(ids.map((id) => db.students.get(id)!.classIds[0]))],
        name: `${focus?.short ?? g.focusId} group (new)`,
        focusId: g.focusId,
        focusName: focus?.name ?? g.focusId,
        studentIds: ids,
        meets: t.subject === 'math' ? 'Tue / Thu · 15 min' : 'Mon / Wed · Intervention block · 30 min',
        lessons,
        nextLessonIndex: 0,
        sessions: [],
      };
      db.groups.push(group);
      created.push(group);
    }
    res.json({ created });
  });

  // ---- K-6 math screener ----
  app.get('/api/math/screener', (req, res) => {
    const s = db.students.get(String(req.query.studentId ?? ''));
    if (!s || s.grade > 6) return bad(res, 'Student not found', 404);
    const band = bandForGrade(s.grade);
    const form: MathScreenerForm = {
      student: { id: s.id, firstName: s.firstName, grade: s.grade },
      band,
      bandLabel: BAND_LABEL[band],
      autoReadAloud: s.grade <= 1 || s.accommodations.includes('Read-aloud of items'),
      showTimer: false, // timers are never shown; K-2 never sees one
      items: itemsForBand(band).map(toPublic),
    };
    res.json(form);
  });

  app.post('/api/math/screener', (req, res) => {
    const s = db.students.get(String(req.body?.studentId ?? ''));
    if (!s || s.grade > 6) return bad(res, 'Student not found', 404);
    const responses: MathResponse[] = Array.isArray(req.body?.responses) ? req.body.responses : [];
    const band = bandForGrade(s.grade);
    const result = scoreScreener(itemsForBand(band), responses, MATH_SKILLS[band], 'winter', db.today);
    const { scored, ...screening } = result;
    const list = (db.mathScreenings.get(s.id) ?? []).filter((r) => r.window !== 'winter');
    list.push(screening);
    db.mathScreenings.set(s.id, list);
    res.json({ studentId: s.id, name: fullName(s), ...screening, items: scored.length, correct: scored.filter((x) => x.correct).length });
  });

  // ---- 6-12 reading ----
  app.get('/api/reading/passages', (_req, res) => res.json(PASSAGES.map(passageSummary)));

  app.get('/api/reading/passages/:id', (req, res) => {
    const p = PASSAGES.find((x) => x.id === req.params.id);
    if (!p) return bad(res, 'Passage not found', 404);
    res.json(passagePublic(p));
  });

  app.post('/api/reading/attempts', (req, res) => {
    const body = req.body as ReadingAttemptRequest;
    const s = db.students.get(String(body?.studentId ?? ''));
    const p = PASSAGES.find((x) => x.id === body?.passageId);
    if (!s || s.grade < 6) return bad(res, 'Student not found', 404);
    if (!p) return bad(res, 'Passage not found', 404);
    const reqClean: ReadingAttemptRequest = {
      studentId: s.id,
      passageId: p.id,
      readingSeconds: Number(body.readingSeconds) || 0,
      readAloudUsed: !!body.readAloudUsed,
      wordsLookedUp: Array.isArray(body.wordsLookedUp) ? body.wordsLookedUp.filter((w) => typeof w === 'string').slice(0, 20) : [],
      answers: Array.isArray(body.answers) ? body.answers : [],
    };
    const previous = db.readingAttempts.get(s.id) ?? [];
    const result = scoreReadingAttempt(p, reqClean, db.today, previous);
    db.readingAttempts.set(s.id, [...previous, result]);
    // The first check in the winter window counts as the student's winter screening.
    const screenings = db.readingScreenings.get(s.id) ?? [];
    if (!screenings.some((r) => r.window === 'winter')) {
      screenings.push({
        window: 'winter',
        date: db.today,
        comprehension: result.comprehension,
        efficiencyWpm: result.wpm !== null && result.wpm <= 400 ? result.wpm : null,
        risk: readingRisk(result.comprehension, result.wpm !== null && result.wpm <= 400 ? result.wpm : null),
        source: 'live',
      });
      db.readingScreenings.set(s.id, screenings);
    }
    res.json(result);
  });

  app.post('/api/reading/text-support', (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    if (text.trim().split(/\s+/).length < 40) return bad(res, 'Paste at least 40 words of text.');
    if (text.length > 20000) return bad(res, 'Text is too long for the prototype (20,000 characters max).');
    res.json(analyzeText(text));
  });

  app.get('/api/reading/content-cards/:teacherId', (req, res) => {
    const out = contentCards(db, req.params.teacherId);
    if (!out) return bad(res, 'Reading teacher not found', 404);
    res.json(out);
  });

  // Reset the demo to its starting synthetic data.
  app.post('/api/reset', (_req, res) => {
    const fresh = createDb();
    Object.assign(db, fresh);
    res.json({ ok: true });
  });

  return app;
}
