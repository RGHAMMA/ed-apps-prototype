import type {
  ActionItem,
  DashboardData,
  Deadline,
  FamilyLetter,
  FlaggedStudent,
  InterventionGroup,
  MathScreeningResult,
  ReaderProfileId,
  ReadingScreeningResult,
  Risk,
  SkillDef,
  StudentDetail,
  StudentRow,
  SuggestedGroup,
  TeacherSummary,
} from '../../shared/types.js';
import { BAND_LABEL, MATH_SKILLS, bandForGrade } from './data/mathItems.js';
import { READER_PROFILES } from './data/passages.js';
import { SCHOOL_START, addDays, type Db, type Student, type Teacher } from './data/seed.js';
import { suggestGroups } from './logic/grouping.js';
import { analyzeProgress } from './logic/progress.js';
import { readerProfile } from './logic/readingProfile.js';
import { RISK_LABEL } from './logic/scoring.js';

export const WINTER_WINDOW = { id: 'winter' as const, label: 'Winter screening', opens: '2026-12-01', closes: '2027-01-23' };

export const READING_FOCUS: SkillDef[] = (['decoding', 'fluency', 'vocabulary', 'comprehension'] as const).map((id) => ({
  id,
  name: READER_PROFILES[id].title,
  short: READER_PROFILES[id].short,
}));

export function teacherSummary(db: Db, t: Teacher): TeacherSummary {
  return {
    id: t.id,
    name: t.name,
    subject: t.subject,
    grade: t.grade,
    school: t.school,
    role: t.role,
    classes: t.classIds.map((id) => ({ id, name: db.classes.get(id)!.name })),
  };
}

export const fullName = (s: Student) => `${s.firstName} ${s.lastName}`;

function latestMath(db: Db, sid: string): MathScreeningResult | undefined {
  const list = db.mathScreenings.get(sid) ?? [];
  return list.find((r) => r.window === 'winter') ?? list.find((r) => r.window === 'fall');
}
function latestReading(db: Db, sid: string): ReadingScreeningResult | undefined {
  const list = db.readingScreenings.get(sid) ?? [];
  return list.find((r) => r.window === 'winter') ?? list.find((r) => r.window === 'fall');
}

export function groupFor(db: Db, sid: string): InterventionGroup | null {
  return db.groups.find((g) => g.studentIds.includes(sid)) ?? null;
}

export function focusDefsFor(db: Db, t: Teacher): SkillDef[] {
  return t.subject === 'math' ? MATH_SKILLS[bandForGrade(t.grade)] : READING_FOCUS;
}

function fidelity(group: InterventionGroup | null, sid: string) {
  if (!group) return null;
  const held = group.sessions.length;
  const attended = group.sessions.filter((s) => s.presentIds.includes(sid)).length;
  const minutes = group.sessions.filter((s) => s.presentIds.includes(sid)).reduce((t, s) => t + s.minutes, 0);
  return { sessionsHeld: held, sessionsAttended: attended, minutes };
}

function nextStepFor(db: Db, sid: string, subject: 'math' | 'reading'): string {
  const group = groupFor(db, sid);
  const series = db.progress.get(sid);
  const risk = subject === 'math' ? latestMath(db, sid)?.risk : latestReading(db, sid)?.risk;
  if (!group) {
    if (risk && risk !== 'on_track') return 'Not in an intervention group yet. Review the suggested groups and add this student.';
    return 'On track. Keep going with core instruction; no extra intervention needed.';
  }
  if (!series) return 'Start weekly progress checks for this student.';
  const a = analyzeProgress(series);
  if (a.status === 'not_enough_data') return `Keep going. ${a.dataPoints} weekly checks so far; the team can decide after 6.`;
  const f = fidelity(group, sid)!;
  const attendance = f.sessionsHeld ? f.sessionsAttended / f.sessionsHeld : 1;
  if (a.status === 'not_responding') {
    if (attendance < 0.8) return `Trend is below the goal line, but the student attended ${Math.round(attendance * 100)}% of sessions. Fix attendance before changing the intervention.`;
    return 'Trend is below the goal line after 6+ checks. Bring to the next MTSS data meeting: consider more sessions, a smaller group or a different lesson sequence.';
  }
  const last = series.points[series.points.length - 1]?.score ?? 0;
  if (last >= series.goal) return 'Met the goal. Consider exiting intervention at the next data meeting.';
  return 'Growing at or above the goal rate. Keep the current plan.';
}

function riskCounts(list: (Risk | null | undefined)[]): Record<Risk, number> {
  const out: Record<Risk, number> = { on_track: 0, some_risk: 0, high_risk: 0 };
  for (const r of list) if (r) out[r]++;
  return out;
}

// New groups for clusters of shared need; a student whose need matches a group that
// already meets (and has room) is suggested for that group instead of a group of one.
function placeInGroups(
  candidates: { id: string; scores: Record<string, number> }[],
  existing: InterventionGroup[],
  focusNames: Record<string, string>,
  maxSize: number,
): SuggestedGroup[] {
  const fresh = suggestGroups(candidates, focusNames, maxSize);
  const out: SuggestedGroup[] = [];
  const additions = new Map<string, string[]>();
  for (const g of fresh) {
    if (g.studentIds.length >= 3) {
      out.push(g);
      continue;
    }
    const keep: string[] = [];
    for (const sid of g.studentIds) {
      const needs = Object.entries(candidates.find((c) => c.id === sid)!.scores).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([f]) => f);
      const target = existing.find((eg) => needs.includes(eg.focusId) && eg.studentIds.length + (additions.get(eg.id)?.length ?? 0) < maxSize);
      if (target) additions.set(target.id, [...(additions.get(target.id) ?? []), sid]);
      else keep.push(sid);
    }
    if (keep.length) out.push({ ...g, studentIds: keep });
  }
  for (const [gid, ids] of additions) {
    const eg = existing.find((x) => x.id === gid)!;
    out.push({ focusId: eg.focusId, focusName: eg.name, studentIds: ids, existingGroupId: eg.id });
  }
  return out;
}

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export function buildDashboard(db: Db, teacherId: string, section?: string): DashboardData | null {
  const t = db.teachers.get(teacherId);
  if (!t) return null;
  const classIds = section && t.classIds.includes(section) ? [section] : t.classIds;
  const focusDefs = focusDefsFor(db, t);
  const subject = t.subject;

  const rows: StudentRow[] = [];
  for (const cid of classIds) {
    const cls = db.classes.get(cid)!;
    for (const sid of cls.studentIds) {
      const s = db.students.get(sid)!;
      const group = groupFor(db, sid);
      const series = db.progress.get(sid);
      const row: StudentRow = {
        id: sid,
        name: fullName(s),
        firstName: s.firstName,
        classId: cid,
        className: cls.name,
        ell: s.ell,
        iep: s.iep,
        fallRisk: null,
        currentRisk: null,
        winterDone: false,
        groupId: group?.id ?? null,
        progressStatus: series && group ? analyzeProgress(series).status : null,
      };
      if (subject === 'math') {
        const list = db.mathScreenings.get(sid) ?? [];
        const latest = latestMath(db, sid);
        row.fallRisk = list.find((r) => r.window === 'fall')?.risk ?? null;
        row.currentRisk = latest?.risk ?? null;
        row.winterDone = list.some((r) => r.window === 'winter');
        row.skills = latest?.skills;
        row.misconceptions = latest?.misconceptions;
      } else {
        const list = db.readingScreenings.get(sid) ?? [];
        const latest = latestReading(db, sid);
        row.fallRisk = list.find((r) => r.window === 'fall')?.risk ?? null;
        row.currentRisk = latest?.risk ?? null;
        row.winterDone = list.some((r) => r.window === 'winter');
        row.comprehension = latest?.comprehension;
        row.efficiencyWpm = latest?.efficiencyWpm;
        const comps = db.readingComponents.get(sid);
        row.profile = comps ? readerProfile(comps) : undefined;
      }
      rows.push(row);
    }
  }

  const riskOrder: Record<Risk, number> = { high_risk: 0, some_risk: 1, on_track: 2 };
  rows.sort((a, b) => riskOrder[a.currentRisk ?? 'on_track'] - riskOrder[b.currentRisk ?? 'on_track'] || a.name.localeCompare(b.name));

  const inScope = new Set(rows.map((r) => r.id));
  const groups = db.groups.filter((g) => g.teacherId === t.id && g.studentIds.some((sid) => inScope.has(sid)));

  // Suggested groups for flagged students who are not in a group yet.
  const ungrouped = rows.filter((r) => r.currentRisk && r.currentRisk !== 'on_track' && !r.groupId);
  const focusNames = Object.fromEntries(focusDefs.map((f) => [f.id, f.name]));
  const candidates = ungrouped
    .map((r) => {
      if (subject === 'math') return { id: r.id, scores: r.skills ?? {} };
      return r.profile && r.profile !== 'on_track' ? { id: r.id, scores: { [r.profile]: 0 } } : null;
    })
    .filter((c): c is { id: string; scores: Record<string, number> } => !!c && Object.keys(c.scores).length > 0);
  const maxSize = subject === 'math' ? 5 : 6;
  const suggestedGroups = placeInGroups(candidates, groups, focusNames, maxSize);
  const needDiagnostic = subject === 'reading' ? ungrouped.filter((r) => !r.profile) : [];

  // Students whose trend is below the goal line.
  const flags: FlaggedStudent[] = [];
  for (const r of rows) {
    if (r.progressStatus !== 'not_responding') continue;
    const series = db.progress.get(r.id)!;
    const a = analyzeProgress(series);
    const g = groups.find((gg) => gg.id === r.groupId)!;
    flags.push({
      studentId: r.id,
      name: r.name,
      groupName: g?.name ?? '',
      reason: `${a.dataPoints} weekly checks. Growing ${a.trendSlope!.toFixed(1)} a week; the goal needs ${a.goalSlope.toFixed(1)}.`,
      nextStep: nextStepFor(db, r.id, subject),
      points: series.points.map((p) => p.score),
      goalSlope: a.goalSlope,
      trendSlope: a.trendSlope!,
    });
  }

  const fallRisk = riskCounts(rows.map((r) => r.fallRisk));
  const currentRisk = riskCounts(rows.map((r) => r.currentRisk));
  const movedOutOfHighRisk = rows.filter((r) => r.fallRisk === 'high_risk' && r.winterDone && r.currentRisk !== 'high_risk').length;
  const done = rows.filter((r) => r.winterDone).length;
  const missing = rows.filter((r) => !r.winterDone).map((r) => ({ id: r.id, name: r.name }));

  // State compliance tracker, using an example rule pack modeled on a K-3 numeracy law.
  const fallAtRisk = rows.filter((r) => r.fallRisk && r.fallRisk !== 'on_track');
  const inIntervention = rows.filter((r) => r.groupId);
  const deadlines: Deadline[] = [];
  if (subject === 'math') {
    deadlines.push(
      { label: 'Fall screening (within 30 days of school start)', due: addDays(SCHOOL_START, 30), done: rows.filter((r) => r.fallRisk).length, total: rows.length },
      { label: 'Plan for each at-risk student (within 60 days)', due: addDays(SCHOOL_START, 60), done: fallAtRisk.filter((r) => r.groupId).length, total: fallAtRisk.length },
    );
  } else {
    const flagged = rows.filter((r) => r.currentRisk && r.currentRisk !== 'on_track');
    deadlines.push({ label: 'Component diagnostic for flagged readers', due: '2026-10-09', done: flagged.filter((r) => r.profile).length, total: flagged.length });
  }
  deadlines.push(
    { label: 'Q2 family progress report for students in intervention', due: '2026-12-18', done: inIntervention.filter((r) => db.parentReportsSent.has(r.id)).length, total: inIntervention.length },
    { label: 'Winter screening window closes', due: WINTER_WINDOW.closes, done, total: rows.length },
  );

  const actions: ActionItem[] = [];
  if (missing.length) {
    actions.push({
      kind: 'screening',
      title: `Winter screening: ${done} of ${rows.length} done`,
      detail: `${missing.length} student${missing.length === 1 ? '' : 's'} left. The window closes ${fmt(WINTER_WINDOW.closes)}.`,
      cta: subject === 'math' ? { label: 'Launch math screener', to: `/prototype/math?teacher=${t.id}` } : { label: 'Launch reading check', to: `/prototype/reading?teacher=${t.id}` },
    });
  }
  if (flags.length) {
    actions.push({
      kind: 'flags',
      title: `${flags.length} student${flags.length === 1 ? ' is' : 's are'} not responding to intervention`,
      detail: 'Trend is below the goal line after 6 or more weekly checks. Review before Thursday\'s data meeting.',
      cta: { label: 'Review students', to: '#flags' },
    });
  }
  if (suggestedGroups.length || needDiagnostic.length) {
    const n = candidates.length;
    actions.push({
      kind: 'unassigned',
      title: `${n + needDiagnostic.length} flagged student${n + needDiagnostic.length === 1 ? ' is' : 's are'} not in a group`,
      detail: n ? `Suggested groups are ready to review and save.` : 'They need the component diagnostic first.',
      cta: { label: 'Review suggested groups', to: '#suggested' },
    });
  }
  const reportsDue = deadlines.find((d) => d.label.startsWith('Q2'));
  if (reportsDue && reportsDue.done < reportsDue.total) {
    actions.push({
      kind: 'deadline',
      title: `${reportsDue.total - reportsDue.done} family progress reports due ${fmt(reportsDue.due)}`,
      detail: 'Drafts are ready in English and Spanish. Open a student to review and send.',
    });
  }
  if (groups.length) {
    actions.push({
      kind: 'groups',
      title: `${groups.length} intervention group${groups.length === 1 ? '' : 's'} this week`,
      detail: groups
        .slice(0, 3)
        .map((g) => `${g.name}: ${g.lessons[g.nextLessonIndex] ?? 'next lesson'}`)
        .join(' · '),
      cta: { label: 'Open groups', to: '#groups' },
    });
  }

  return {
    teacher: teacherSummary(db, t),
    subject,
    today: db.today,
    window: WINTER_WINDOW,
    focusDefs,
    students: rows,
    risk: { fall: fallRisk, current: currentRisk, movedOutOfHighRisk },
    screening: { done, total: rows.length, missing },
    groups,
    suggestedGroups,
    flags,
    actions,
    deadlines,
  };
}

export function buildStudentDetail(db: Db, sid: string): StudentDetail | null {
  const s = db.students.get(sid);
  if (!s) return null;
  const cls = db.classes.get(s.classIds[0])!;
  const t = db.teachers.get(cls.teacherId)!;
  const group = groupFor(db, sid);
  const series = db.progress.get(sid) ?? null;
  const detail: StudentDetail = {
    id: s.id,
    name: fullName(s),
    firstName: s.firstName,
    grade: s.grade,
    school: s.school,
    className: cls.name,
    subject: t.subject,
    ell: s.ell,
    iep: s.iep,
    accommodations: s.accommodations,
    focusDefs: focusDefsFor(db, t),
    group,
    progress: series,
    progressAnalysis: series ? analyzeProgress(series) : null,
    fidelity: fidelity(group, sid),
    nextStep: nextStepFor(db, sid, t.subject),
    parentReportSent: db.parentReportsSent.has(sid),
  };
  if (t.subject === 'math') {
    detail.mathScreenings = db.mathScreenings.get(sid) ?? [];
  } else {
    detail.readingScreenings = db.readingScreenings.get(sid) ?? [];
    const comps = db.readingComponents.get(sid) ?? null;
    detail.components = comps;
    if (comps) {
      const profile = readerProfile(comps);
      detail.profile = profile;
      const p = READER_PROFILES[profile];
      detail.profileText = { title: p.title, plain: p.plain, helps: p.helps };
    }
    detail.readingAttempts = db.readingAttempts.get(sid) ?? [];
  }
  return detail;
}

// Plain-language family letter, drafted for teacher review. Spanish template included.
export function familyLetter(db: Db, sid: string, lang: 'en' | 'es'): FamilyLetter | null {
  const d = buildStudentDetail(db, sid);
  if (!d) return null;
  const t = db.teachers.get(db.classes.get(db.students.get(sid)!.classIds[0])!.teacherId)!;
  const math = d.subject === 'math';
  const latestM = d.mathScreenings?.find((r) => r.window === 'winter') ?? d.mathScreenings?.[0];
  const latestR = d.readingScreenings?.find((r) => r.window === 'winter') ?? d.readingScreenings?.[0];
  const risk = (math ? latestM?.risk : latestR?.risk) ?? 'on_track';
  const focus = d.group?.focusName;
  const minutes = d.fidelity?.minutes ?? 0;
  const series = d.progress;
  const growth = series && series.points.length > 1 ? series.points[series.points.length - 1].score - series.points[0].score : null;

  const weakest = math && latestM ? Object.entries(latestM.skills).sort((a, b) => a[1] - b[1])[0]?.[0] : null;
  const weakestName = weakest ? d.focusDefs.find((f) => f.id === weakest)?.name.toLowerCase() : null;

  const homeEn = math
    ? 'Play quick number games at home: count objects at dinner, compare prices at the store, or ask "how many more?" questions.'
    : 'Ask your child to read something they enjoy for 15 minutes a day, such as sports news, game guides or a graphic novel, and talk with them about it.';
  const homeEs = math
    ? 'Jueguen con números en casa: cuenten objetos en la cena, comparen precios en la tienda o pregunten "¿cuántos más?".'
    : 'Pida a su hijo o hija que lea algo que disfrute durante 15 minutos al día, como noticias deportivas, guías de juegos o una novela gráfica, y conversen sobre la lectura.';

  if (lang === 'es') {
    const riskEs: Record<Risk, string> = { on_track: 'va por buen camino', some_risk: 'necesita un poco de apoyo adicional', high_risk: 'necesita apoyo adicional' };
    const subj = math ? 'matemáticas' : 'lectura';
    const lines = [
      `Estimada familia de ${d.firstName}:`,
      '',
      `Este año revisamos las habilidades de ${subj} de todos los estudiantes tres veces. Según la revisión más reciente, ${d.firstName} ${riskEs[risk]} en ${subj}.`,
    ];
    if (d.group) {
      lines.push('', `${d.firstName} trabaja en un grupo pequeño enfocado en: ${focus}. El grupo se reúne ${d.group.meets.toLowerCase()}. Hasta ahora, ${d.firstName} ha recibido ${minutes} minutos de apoyo.`);
      if (growth !== null) lines.push(`En las revisiones semanales, su puntaje ha cambiado ${growth >= 0 ? '+' : ''}${growth} puntos desde septiembre.`);
    }
    lines.push('', `Cómo puede ayudar en casa: ${homeEs}`, '', 'Si tiene preguntas, comuníquese conmigo en cualquier momento.', '', `Atentamente,`, `${t.name}`, `${d.school.replace(' (fictional)', '')}`);
    return { lang, subject: `Informe de progreso de ${subj}: ${d.firstName}`, body: lines.join('\n') };
  }

  const riskEn: Record<Risk, string> = { on_track: 'is on track', some_risk: 'needs a little extra support', high_risk: 'needs extra support' };
  const subj = math ? 'math' : 'reading';
  const lines = [
    `Dear family of ${d.firstName},`,
    '',
    `We check every student's ${subj} skills three times a year. On the most recent check, ${d.firstName} ${riskEn[risk]} in ${subj}.`,
  ];
  if (math && weakestName && risk !== 'on_track') lines.push(`The skill we are focusing on most is ${weakestName}.`);
  if (d.group) {
    lines.push('', `${d.firstName} is working in a small group on ${focus?.toLowerCase()}. The group meets ${d.group.meets.replace(' · ', ', ')}. So far ${d.firstName} has had ${minutes} minutes of extra help.`);
    if (growth !== null) lines.push(`On weekly checks, ${d.firstName}'s score has changed by ${growth >= 0 ? '+' : ''}${growth} points since September.`);
  }
  lines.push('', `How you can help at home: ${homeEn}`, '', 'Please reach out any time with questions.', '', 'Sincerely,', t.name, d.school.replace(' (fictional)', ''));
  return { lang, subject: `${math ? 'Math' : 'Reading'} progress report for ${d.firstName}`, body: lines.join('\n') };
}

export function riskLabel(r: Risk) {
  return RISK_LABEL[r];
}

export function contentCards(db: Db, teacherId: string) {
  const t = db.teachers.get(teacherId);
  if (!t || t.subject !== 'reading') return null;
  const cards: { studentId: string; name: string; className: string; profile: ReaderProfileId; title: string; helps: string; ell: boolean; iep: boolean }[] = [];
  for (const cid of t.classIds) {
    for (const sid of db.classes.get(cid)!.studentIds) {
      const comps = db.readingComponents.get(sid);
      if (!comps) continue;
      const profile = readerProfile(comps);
      if (profile === 'on_track') continue;
      const s = db.students.get(sid)!;
      cards.push({ studentId: sid, name: fullName(s), className: db.classes.get(cid)!.name, profile, title: READER_PROFILES[profile].title, helps: READER_PROFILES[profile].helps, ell: s.ell, iep: s.iep });
    }
  }
  return { bandLabel: 'Grade 8', cards };
}

export { BAND_LABEL };
