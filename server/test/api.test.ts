import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/data/seed.js';
import type { DashboardData, MathScreenerForm, PassagePublic, StudentDetail } from '../../shared/types.js';

describe('API', () => {
  it('lists teachers and builds a dashboard with synthetic data', async () => {
    const app = createApp(createDb());
    const teachers = (await request(app).get('/api/teachers').expect(200)).body;
    expect(teachers.map((t: { id: string }) => t.id)).toEqual(['t-rivera', 't-chen', 't-okafor', 't-delgado']);
    const d: DashboardData = (await request(app).get('/api/dashboard/t-chen').expect(200)).body;
    expect(d.students.length).toBe(25);
    expect(d.actions.length).toBeGreaterThan(0);
    expect(d.focusDefs.map((f) => f.id)).toContain('fractions');
  });

  it('is deterministic across runs', async () => {
    const a = (await request(createApp(createDb())).get('/api/dashboard/t-delgado')).body as DashboardData;
    const b = (await request(createApp(createDb())).get('/api/dashboard/t-delgado')).body as DashboardData;
    expect(a.students.map((s) => s.name)).toEqual(b.students.map((s) => s.name));
  });

  it('runs a math screener and updates the dashboard', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-okafor')).body;
    const student = d.screening.missing[0];
    const form: MathScreenerForm = (await request(app).get(`/api/math/screener?studentId=${student.id}`).expect(200)).body;
    expect(form.items.length).toBeGreaterThan(5);
    expect(JSON.stringify(form.items)).not.toContain('"answer"');
    const res = await request(app)
      .post('/api/math/screener')
      .send({ studentId: student.id, responses: form.items.map((i) => ({ itemId: i.id, choice: 0, value: 0 })) })
      .expect(200);
    expect(res.body.window).toBe('winter');
    const after: DashboardData = (await request(app).get('/api/dashboard/t-okafor')).body;
    expect(after.screening.done).toBe(d.screening.done + 1);
  });

  it('rejects a math screener for a secondary student', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-delgado')).body;
    await request(app).get(`/api/math/screener?studentId=${d.students[0].id}`).expect(404);
  });

  it('scores a reading check and records it as the winter screening', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-delgado')).body;
    const student = d.screening.missing[0];
    const p: PassagePublic = (await request(app).get('/api/reading/passages/octopus').expect(200)).body;
    const res = await request(app)
      .post('/api/reading/attempts')
      .send({ studentId: student.id, passageId: p.id, readingSeconds: 100, readAloudUsed: false, wordsLookedUp: ['neurons'], answers: p.questions.map((q) => ({ questionId: q.id, choice: 1 })) })
      .expect(200);
    expect(res.body.comprehension).toBe(100);
    const detail: StudentDetail = (await request(app).get(`/api/students/${student.id}`)).body;
    expect(detail.readingScreenings!.some((r) => r.window === 'winter' && r.source === 'live')).toBe(true);
    expect(detail.readingAttempts).toHaveLength(1);
  });

  it('logs a group session in one call and advances the lesson', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-rivera')).body;
    const g = d.groups[0];
    const res = await request(app).post(`/api/groups/${g.id}/sessions`).send({}).expect(200);
    expect(res.body.sessions.length).toBe(g.sessions.length + 1);
    expect(res.body.nextLessonIndex).toBe((g.nextLessonIndex + 1) % g.lessons.length);
  });

  it('saves suggested groups', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-rivera')).body;
    expect(d.suggestedGroups.length).toBeGreaterThan(0);
    await request(app).post('/api/teachers/t-rivera/groups').send({ groups: d.suggestedGroups }).expect(200);
    const after: DashboardData = (await request(app).get('/api/dashboard/t-rivera')).body;
    expect(after.suggestedGroups).toHaveLength(0);
  });

  it('drafts family letters in English and Spanish and records sending', async () => {
    const app = createApp(createDb());
    const d: DashboardData = (await request(app).get('/api/dashboard/t-chen')).body;
    const sid = d.groups[0].studentIds[0];
    const en = (await request(app).get(`/api/students/${sid}/family-letter`).expect(200)).body;
    const es = (await request(app).get(`/api/students/${sid}/family-letter?lang=es`).expect(200)).body;
    expect(en.body).toMatch(/Dear family/);
    expect(es.body).toMatch(/Estimada familia/);
    await request(app).post(`/api/students/${sid}/family-letter/sent`).expect(200);
    const detail: StudentDetail = (await request(app).get(`/api/students/${sid}`)).body;
    expect(detail.parentReportSent).toBe(true);
  });

  it('validates text support input', async () => {
    const app = createApp(createDb());
    await request(app).post('/api/reading/text-support').send({ text: 'too short' }).expect(400);
  });
});
