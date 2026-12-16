// Read-side queries for the dashboard. Every query goes through `scope`, so a
// teacher only ever sees students on their own class rosters.

import type { AuditEntry, ClassRow, ClassView, DataStatus, ImportSummary, LevelCounts, Me, Overview, OverviewRow, Score, ScoreColumn, SourceId, StudentProfile, SubjectId } from '../../../shared/connect.js';
import { SOURCE_IDS, SOURCE_LABEL, SUBJECT_LABEL } from '../../../shared/connect.js';
import type { Risk } from '../../../shared/types.js';
import type { Sql } from './db.js';
import type { User } from './auth.js';

const SUBJECT_ORDER: SubjectId[] = ['early_literacy', 'reading', 'language', 'math', 'science', 'other'];
const GRADE_ORDER = ['PK', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const gradeRank = (g: string) => (GRADE_ORDER.indexOf(g) === -1 ? 99 : GRADE_ORDER.indexOf(g));

/** SQL condition on a students row aliased `s`. */
export function studentScope(u: User): { sql: string; params: string[] } {
  if (u.role === 'district_admin') return { sql: 's.active = 1', params: [] };
  if (u.role === 'school_admin') {
    const ids = u.schoolIds.length ? u.schoolIds : ['-'];
    return { sql: `s.active = 1 AND s.school_id IN (${ids.map(() => '?').join(',')})`, params: ids };
  }
  return {
    sql: 's.active = 1 AND s.id IN (SELECT e.student_id FROM enrollments e JOIN class_staff cs ON cs.class_id = e.class_id WHERE cs.staff_id = ?)',
    params: [u.id],
  };
}

/** SQL condition on a classes row aliased `c`. */
export function classScope(u: User): { sql: string; params: string[] } {
  if (u.role === 'district_admin') return { sql: '1 = 1', params: [] };
  if (u.role === 'school_admin') {
    const ids = u.schoolIds.length ? u.schoolIds : ['-'];
    return { sql: `c.school_id IN (${ids.map(() => '?').join(',')})`, params: ids };
  }
  return { sql: 'c.id IN (SELECT class_id FROM class_staff WHERE staff_id = ?)', params: [u.id] };
}

export function canSeeStudent(db: Sql, u: User, studentId: string): boolean {
  const sc = studentScope(u);
  return !!db.prepare(`SELECT 1 FROM students s WHERE s.id = ? AND ${sc.sql}`).get(studentId, ...sc.params);
}

export function me(db: Sql, u: User, devLogin: boolean): Me {
  const cs = classScope(u);
  const classes = db
    .prepare(`SELECT c.id, c.title, c.grade, c.school_id AS schoolId FROM classes c WHERE ${cs.sql} AND EXISTS (SELECT 1 FROM enrollments e WHERE e.class_id = c.id) ORDER BY c.title`)
    .all(...cs.params) as Me['classes'];
  classes.sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.title.localeCompare(b.title));
  const schools =
    u.role === 'district_admin'
      ? (db.prepare("SELECT id, name FROM schools WHERE kind != 'district' ORDER BY name").all() as Me['schools'])
      : u.schoolIds.length
        ? (db.prepare(`SELECT id, name FROM schools WHERE id IN (${u.schoolIds.map(() => '?').join(',')}) ORDER BY name`).all(...u.schoolIds) as Me['schools'])
        : [];
  return { id: u.id, name: u.name, email: u.email, role: u.role, schools, classes, devLogin };
}

interface AssessmentRow {
  student_id: string;
  source: SourceId;
  subject: SubjectId;
  test_date: string;
  term: string | null;
  scale_score: number | null;
  percentile: number | null;
  level: Risk | null;
  vendor_level: string | null;
  growth: string | null;
  domains: string;
}

const toScore = (r: AssessmentRow): Score => ({
  source: r.source,
  subject: r.subject,
  testDate: r.test_date,
  term: r.term,
  scaleScore: r.scale_score,
  percentile: r.percentile,
  level: r.level,
  vendorLevel: r.vendor_level,
  growth: r.growth,
  domains: JSON.parse(r.domains),
});

function latestFor(db: Sql, studentFilter: string, params: string[]): AssessmentRow[] {
  return db
    .prepare(
      `SELECT * FROM (SELECT a.*, ROW_NUMBER() OVER (PARTITION BY a.student_id, a.source, a.subject ORDER BY a.test_date DESC) AS rn
        FROM assessments a WHERE a.student_id IN (${studentFilter})) WHERE rn = 1`,
    )
    .all(...params) as unknown as AssessmentRow[];
}

const colKey = (source: SourceId, subject: SubjectId) => `${source}:${subject}`;
const sortColumns = (cols: ScoreColumn[]) =>
  cols.sort((a, b) => SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject) || SOURCE_IDS.indexOf(a.source) - SOURCE_IDS.indexOf(b.source));

/** True when two tests in the same subject put a student at opposite ends: on track on one, high risk on another. */
export function disagrees(scores: Score[]): boolean {
  const bySubject = new Map<SubjectId, Set<Risk>>();
  for (const s of scores) {
    if (!s.level) continue;
    const k = s.subject === 'early_literacy' ? 'reading' : s.subject;
    bySubject.set(k, (bySubject.get(k) ?? new Set<Risk>()).add(s.level));
  }
  return [...bySubject.values()].some((set) => set.has('on_track') && set.has('high_risk'));
}

export function classView(db: Sql, u: User, classId: string): ClassView | null {
  const cs = classScope(u);
  const c = db
    .prepare(`SELECT c.id, c.title, c.grade, COALESCE(sc.name, '') AS school FROM classes c LEFT JOIN schools sc ON sc.id = c.school_id WHERE c.id = ? AND ${cs.sql}`)
    .get(classId, ...cs.params) as { id: string; title: string; grade: string; school: string } | undefined;
  if (!c) return null;
  const teachers = (
    db.prepare("SELECT given_name || ' ' || family_name AS n FROM staff s JOIN class_staff x ON x.staff_id = s.id WHERE x.class_id = ? ORDER BY family_name").all(classId) as { n: string }[]
  ).map((r) => r.n);
  const students = db
    .prepare('SELECT s.id, s.given_name, s.family_name, s.grade FROM students s JOIN enrollments e ON e.student_id = s.id WHERE e.class_id = ? AND s.active = 1 ORDER BY s.family_name, s.given_name')
    .all(classId) as { id: string; given_name: string; family_name: string; grade: string }[];
  const latest = latestFor(db, 'SELECT e.student_id FROM enrollments e WHERE e.class_id = ?', [classId]);
  const cols = new Map<string, ScoreColumn>();
  const byStudent = new Map<string, Score[]>();
  for (const r of latest) {
    const k = colKey(r.source, r.subject);
    if (!cols.has(k)) cols.set(k, { key: k, source: r.source, subject: r.subject, label: `${SOURCE_LABEL[r.source]} ${SUBJECT_LABEL[r.subject].toLowerCase()}` });
    byStudent.set(r.student_id, [...(byStudent.get(r.student_id) ?? []), toScore(r)]);
  }
  const rows: ClassRow[] = students.map((s) => {
    const scores = byStudent.get(s.id) ?? [];
    return {
      studentId: s.id,
      name: `${s.given_name} ${s.family_name}`,
      grade: s.grade,
      scores: Object.fromEntries(scores.map((x) => [colKey(x.source, x.subject), x])),
      belowAny: scores.some((x) => x.level === 'some_risk' || x.level === 'high_risk'),
      disagree: disagrees(scores),
    };
  });
  return { ...c, teachers, columns: sortColumns([...cols.values()]), rows };
}

export function studentProfile(db: Sql, u: User, studentId: string): StudentProfile | null {
  if (!canSeeStudent(db, u, studentId)) return null;
  const s = db
    .prepare("SELECT s.id, s.given_name, s.family_name, s.grade, s.state_id, s.local_id, COALESCE(sc.name, '') AS school FROM students s LEFT JOIN schools sc ON sc.id = s.school_id WHERE s.id = ?")
    .get(studentId) as { id: string; given_name: string; family_name: string; grade: string; state_id: string | null; local_id: string | null; school: string };
  const cs = classScope(u);
  const classes = db
    .prepare(`SELECT c.id, c.title FROM classes c JOIN enrollments e ON e.class_id = c.id WHERE e.student_id = ? AND ${cs.sql} ORDER BY c.title`)
    .all(studentId, ...cs.params) as { id: string; title: string }[];
  const all = (db.prepare('SELECT * FROM assessments WHERE student_id = ? ORDER BY test_date DESC, source, subject').all(studentId) as unknown as AssessmentRow[]).map(toScore);
  const seen = new Set<string>();
  const latest = all.filter((x) => {
    const k = colKey(x.source, x.subject);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  latest.sort((a, b) => SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject) || SOURCE_IDS.indexOf(a.source) - SOURCE_IDS.indexOf(b.source));
  return { id: s.id, name: `${s.given_name} ${s.family_name}`, grade: s.grade, school: s.school, stateId: s.state_id, localId: s.local_id, classes, latest, timeline: all };
}

export function searchStudents(db: Sql, u: User, q: string) {
  const sc = studentScope(u);
  const term = `%${q.trim().replace(/[%_]/g, '')}%`;
  return db
    .prepare(
      `SELECT s.id, s.given_name || ' ' || s.family_name AS name, s.grade, COALESCE(sc.name, '') AS school FROM students s LEFT JOIN schools sc ON sc.id = s.school_id
       WHERE ${sc.sql} AND (s.given_name || ' ' || s.family_name LIKE ? OR s.local_id = ? OR s.state_id = ?) ORDER BY s.family_name, s.given_name LIMIT 25`,
    )
    .all(...sc.params, term, q.trim(), q.trim()) as { id: string; name: string; grade: string; school: string }[];
}

export function overview(db: Sql, u: User, staleDays = 120, today = new Date()): Overview {
  const sc = studentScope(u);
  const rows = db
    .prepare(
      `SELECT s.school_id AS schoolId, COALESCE(sc.name, 'No school') AS school, s.grade, a.source, a.subject, a.level, a.test_date
       FROM (SELECT x.*, ROW_NUMBER() OVER (PARTITION BY x.student_id, x.source, x.subject ORDER BY x.test_date DESC) AS rn FROM assessments x) a
       JOIN students s ON s.id = a.student_id LEFT JOIN schools sc ON sc.id = s.school_id
       WHERE a.rn = 1 AND ${sc.sql}`,
    )
    .all(...sc.params) as { schoolId: string; school: string; grade: string; source: SourceId; subject: SubjectId; level: Risk | null; test_date: string }[];
  const groups = new Map<string, OverviewRow>();
  for (const r of rows) {
    const k = [r.schoolId, r.grade, r.source, r.subject].join('|');
    let g = groups.get(k);
    if (!g) {
      g = { schoolId: r.schoolId, school: r.school, grade: r.grade, source: r.source, subject: r.subject, counts: { on_track: 0, some_risk: 0, high_risk: 0, total: 0 }, latestDate: null };
      groups.set(k, g);
    }
    if (r.level) (g.counts as LevelCounts)[r.level]++;
    g.counts.total++;
    if (!g.latestDate || r.test_date > g.latestDate) g.latestDate = r.test_date;
  }
  const out = [...groups.values()].sort(
    (a, b) =>
      a.school.localeCompare(b.school) ||
      gradeRank(a.grade) - gradeRank(b.grade) ||
      SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject) ||
      SOURCE_IDS.indexOf(a.source) - SOURCE_IDS.indexOf(b.source),
  );
  const cs = classScope(u);
  const cutoff = new Date(today.getTime() - staleDays * 86400_000).toISOString().slice(0, 10);
  const stale = db
    .prepare(
      `SELECT c.id, c.title, COALESCE(sc.name, '') AS school,
        (SELECT MAX(a.test_date) FROM assessments a JOIN enrollments e ON e.student_id = a.student_id WHERE e.class_id = c.id) AS lastDate
       FROM classes c LEFT JOIN schools sc ON sc.id = c.school_id
       WHERE ${cs.sql} AND EXISTS (SELECT 1 FROM enrollments e WHERE e.class_id = c.id)`,
    )
    .all(...cs.params) as { id: string; title: string; school: string; lastDate: string | null }[];
  const me_ = u.role === 'district_admin' ? (db.prepare("SELECT id, name FROM schools WHERE kind != 'district' ORDER BY name").all() as { id: string; name: string }[]) : [];
  return {
    schools: me_.length ? me_ : [...new Map(out.map((r) => [r.schoolId, { id: r.schoolId, name: r.school }])).values()],
    rows: out,
    staleClasses: stale.filter((c) => !c.lastDate || c.lastDate < cutoff).sort((a, b) => a.school.localeCompare(b.school) || a.title.localeCompare(b.title)),
    staleDays,
  };
}

export function dataStatus(db: Sql): DataStatus {
  const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
  const lastRoster = db.prepare("SELECT MAX(committed_at) AS t FROM imports WHERE kind = 'roster' AND status = 'committed'").get() as { t: string | null };
  const sources = SOURCE_IDS.map((source) => {
    const last = db.prepare("SELECT committed_at, filename FROM imports WHERE kind = ? AND status = 'committed' ORDER BY committed_at DESC LIMIT 1").get(source) as
      | { committed_at: string; filename: string }
      | undefined;
    const agg = db.prepare('SELECT COUNT(*) AS results, COUNT(DISTINCT student_id) AS students, MAX(test_date) AS latest FROM assessments WHERE source = ?').get(source) as {
      results: number;
      students: number;
      latest: string | null;
    };
    return { source, label: SOURCE_LABEL[source], lastImportAt: last?.committed_at ?? null, lastImportFile: last?.filename ?? null, latestTestDate: agg.latest, students: agg.students, results: agg.results };
  });
  const imports = (
    db
      .prepare(
        `SELECT i.id, i.kind, i.filename, i.status, i.created_at, i.committed_at, i.stats, COALESCE(NULLIF(TRIM(s.given_name || ' ' || s.family_name), ''), s.email, '') AS who
         FROM imports i LEFT JOIN staff s ON s.id = i.created_by WHERE i.status != 'discarded' ORDER BY i.created_at DESC LIMIT 30`,
      )
      .all() as { id: string; kind: ImportSummary['kind']; filename: string; status: ImportSummary['status']; created_at: string; committed_at: string | null; stats: string; who: string }[]
  ).map((r) => ({ id: r.id, kind: r.kind, filename: r.filename, status: r.status, createdAt: r.created_at, committedAt: r.committed_at, createdBy: r.who, stats: JSON.parse(r.stats) }));
  return {
    roster: {
      schools: count("SELECT COUNT(*) AS n FROM schools WHERE kind != 'district'"),
      classes: count('SELECT COUNT(*) AS n FROM classes'),
      teachers: count("SELECT COUNT(*) AS n FROM staff WHERE active = 1 AND role = 'teacher'"),
      admins: count("SELECT COUNT(*) AS n FROM staff WHERE active = 1 AND role != 'teacher'"),
      students: count('SELECT COUNT(*) AS n FROM students WHERE active = 1'),
      lastImportAt: lastRoster.t,
    },
    sources,
    pendingUnmatched: count("SELECT COUNT(*) AS n FROM import_rows r JOIN imports i ON i.id = r.import_id WHERE i.status = 'preview' AND r.match = 'unmatched'"),
    imports,
  };
}

export function auditLog(db: Sql, limit = 200): AuditEntry[] {
  return db
    .prepare(
      `SELECT a.at, COALESCE(NULLIF(TRIM(s.given_name || ' ' || s.family_name), ''), s.email, 'system') AS who, a.action, a.target, a.detail
       FROM audit a LEFT JOIN staff s ON s.id = a.staff_id ORDER BY a.id DESC LIMIT ?`,
    )
    .all(limit) as unknown as AuditEntry[];
}
