// OneRoster CSV roster import (v1.1, plus the v1.2 roles.csv when present).
// Files: orgs.csv, users.csv, classes.csv, enrollments.csv, and optionally
// demographics.csv (birth dates help match vendor files by name + birth date).

import type { ImportStats, Role } from '../../../shared/connect.js';
import { newId, tx, type Sql } from './db.js';
import { normGrade, parseCsv, parseDate, type Table } from './csv.js';

export interface RosterFile {
  name: string;
  text: string;
}

export interface RosterPlan {
  orgs: { sourceId: string; name: string; type: string }[];
  staff: { sourceId: string; email: string; given: string; family: string; role: Role; orgIds: string[] }[];
  students: { sourceId: string; stateId: string | null; localId: string | null; given: string; family: string; grade: string; orgIds: string[]; birthDate: string | null }[];
  classes: { sourceId: string; title: string; grade: string; subject: string; schoolId: string }[];
  enrollments: { classId: string; userId: string; role: string }[];
  warnings: string[];
}

const FILE_KINDS = ['orgs', 'users', 'classes', 'enrollments', 'demographics', 'roles'] as const;
type FileKind = (typeof FILE_KINDS)[number];

export function rosterKind(name: string, headers: string[]): FileKind | null {
  const base = name.toLowerCase().replace(/^.*[\\/]/, '').replace(/\.(csv|txt)$/, '');
  if ((FILE_KINDS as readonly string[]).includes(base)) return base as FileKind;
  const h = new Set(headers.map((x) => x.toLowerCase()));
  if (h.has('classsourcedid') && h.has('usersourcedid')) return 'enrollments';
  if (h.has('givenname') && h.has('familyname')) return 'users';
  if (h.has('schoolsourcedid') && h.has('title')) return 'classes';
  if (h.has('birthdate') && h.has('sourcedid') && !h.has('givenname')) return 'demographics';
  if (h.has('type') && h.has('name') && h.has('sourcedid')) return 'orgs';
  if (h.has('usersourcedid') && h.has('role') && h.has('orgsourcedid')) return 'roles';
  return null;
}

export function looksLikeRoster(files: RosterFile[]): boolean {
  return files.some((f) => rosterKind(f.name, parseCsv(f.text.slice(0, 2000)).headers) === 'users');
}

const get = (row: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) {
    const hit = Object.keys(row).find((x) => x.toLowerCase() === k.toLowerCase());
    if (hit && row[hit] !== '') return row[hit];
  }
  return '';
};
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const active = (row: Record<string, string>) => !/^(tobedeleted|inactive)$/i.test(get(row, 'status')) && !/^false$/i.test(get(row, 'enabledUser'));

/** OneRoster userIds look like "{state:1234},{sis:5678}". */
function stateIdFrom(userIds: string): string | null {
  const m = userIds.match(/\{\s*(state|stateid|ssid|state_id)\s*:\s*([^}]+)\}/i);
  return m ? m[2].trim() : null;
}

export function planRoster(files: RosterFile[]): RosterPlan {
  const tables: Partial<Record<FileKind, Table>> = {};
  const warnings: string[] = [];
  for (const f of files) {
    const t = parseCsv(f.text);
    const kind = rosterKind(f.name, t.headers);
    if (!kind) {
      warnings.push(`Skipped ${f.name}: not a OneRoster file we use.`);
      continue;
    }
    tables[kind] = t;
  }
  if (!tables.users) throw new Error('A roster upload needs users.csv from a OneRoster export.');

  const orgs = (tables.orgs?.rows ?? []).filter(active).map((r) => ({ sourceId: get(r, 'sourcedId'), name: get(r, 'name'), type: get(r, 'type').toLowerCase() || 'school' }));
  const districtIds = new Set(orgs.filter((o) => o.type === 'district').map((o) => o.sourceId));

  const birth = new Map<string, string>();
  for (const r of tables.demographics?.rows ?? []) {
    const d = parseDate(get(r, 'birthDate'));
    if (d) birth.set(get(r, 'sourcedId'), d);
  }
  const roles = new Map<string, { role: string; orgId: string }[]>();
  for (const r of tables.roles?.rows ?? []) {
    const id = get(r, 'userSourcedId');
    roles.set(id, [...(roles.get(id) ?? []), { role: get(r, 'role').toLowerCase(), orgId: get(r, 'orgSourcedId') }]);
  }

  const staff: RosterPlan['staff'] = [];
  const students: RosterPlan['students'] = [];
  for (const r of tables.users.rows.filter(active)) {
    const sourceId = get(r, 'sourcedId');
    if (!sourceId) continue;
    const rs = roles.get(sourceId);
    const role = (get(r, 'role') || rs?.[0]?.role || '').toLowerCase();
    const orgIds = list(get(r, 'orgSourcedIds')).concat(rs?.map((x) => x.orgId) ?? []);
    const given = get(r, 'preferredGivenName', 'givenName');
    const family = get(r, 'familyName');
    if (role === 'student') {
      students.push({
        sourceId,
        stateId: stateIdFrom(get(r, 'userIds')),
        localId: get(r, 'identifier') || null,
        given,
        family,
        grade: normGrade(list(get(r, 'grades'))[0]),
        orgIds,
        birthDate: birth.get(sourceId) ?? null,
      });
    } else if (['teacher', 'aide', 'administrator', 'districtadministrator', 'siteadministrator', 'principal'].includes(role)) {
      const email = get(r, 'email').toLowerCase();
      if (!email) {
        warnings.push(`${given} ${family} has no email, so they can't sign in.`);
      }
      let mapped: Role = 'teacher';
      if (role === 'districtadministrator' || (role === 'administrator' && orgIds.some((o) => districtIds.has(o)))) mapped = 'district_admin';
      else if (['administrator', 'siteadministrator', 'principal'].includes(role)) mapped = 'school_admin';
      staff.push({ sourceId, email, given, family, role: mapped, orgIds: orgIds.filter((o) => !districtIds.has(o)) });
    }
  }

  const classes = (tables.classes?.rows ?? []).filter(active).map((r) => ({
    sourceId: get(r, 'sourcedId'),
    title: get(r, 'title'),
    grade: normGrade(list(get(r, 'grades'))[0]),
    subject: list(get(r, 'subjects'))[0] ?? '',
    schoolId: get(r, 'schoolSourcedId'),
  }));
  const enrollments = (tables.enrollments?.rows ?? []).filter(active).map((r) => ({
    classId: get(r, 'classSourcedId'),
    userId: get(r, 'userSourcedId'),
    role: get(r, 'role').toLowerCase(),
  }));
  if (!tables.classes) warnings.push('No classes.csv, so teachers will not see class lists yet.');
  if (!tables.enrollments) warnings.push('No enrollments.csv, so classes will be empty.');
  return { orgs, staff, students, classes, enrollments, warnings };
}

export function rosterStats(plan: RosterPlan): ImportStats {
  return {
    rows: plan.staff.length + plan.students.length,
    matched: 0,
    unmatched: 0,
    invalid: 0,
    skipped: 0,
    byMatch: {},
    schools: plan.orgs.filter((o) => o.type !== 'district').length,
    classes: plan.classes.length,
    staff: plan.staff.length,
    students: plan.students.length,
    enrollments: plan.enrollments.length,
  };
}

/** Applies a roster as the full current picture: anyone missing from users.csv is marked inactive. */
export function applyRoster(db: Sql, plan: RosterPlan): ImportStats {
  return tx(db, () => {
    const schoolId = new Map<string, string>();
    for (const o of plan.orgs) {
      const row = db.prepare('SELECT id FROM schools WHERE source_id = ?').get(o.sourceId) as { id: string } | undefined;
      const id = row?.id ?? newId('sch');
      if (row) db.prepare('UPDATE schools SET name = ?, kind = ? WHERE id = ?').run(o.name, o.type, id);
      else db.prepare('INSERT INTO schools (id, source_id, name, kind) VALUES (?, ?, ?, ?)').run(id, o.sourceId, o.name, o.type);
      schoolId.set(o.sourceId, id);
    }
    const schoolOf = (orgIds: string[]) => orgIds.map((o) => schoolId.get(o)).filter((x): x is string => !!x);

    const userId = new Map<string, string>();
    for (const s of plan.staff) {
      let row = db.prepare('SELECT id, role FROM staff WHERE source_id = ?').get(s.sourceId) as { id: string; role: Role } | undefined;
      if (!row && s.email) row = db.prepare('SELECT id, role FROM staff WHERE email = ?').get(s.email) as { id: string; role: Role } | undefined;
      const id = row?.id ?? newId('stf');
      // Never demote a bootstrap district admin through a roster file.
      const role = row?.role === 'district_admin' ? 'district_admin' : s.role;
      if (row)
        db.prepare('UPDATE staff SET source_id = ?, email = ?, given_name = ?, family_name = ?, role = ?, school_ids = ?, active = 1 WHERE id = ?').run(
          s.sourceId,
          s.email || null,
          s.given,
          s.family,
          role,
          JSON.stringify(schoolOf(s.orgIds)),
          id,
        );
      else
        db.prepare('INSERT INTO staff (id, source_id, email, given_name, family_name, role, school_ids) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          id,
          s.sourceId,
          s.email || null,
          s.given,
          s.family,
          role,
          JSON.stringify(schoolOf(s.orgIds)),
        );
      userId.set(s.sourceId, id);
    }

    for (const s of plan.students) {
      const row = db.prepare('SELECT id FROM students WHERE source_id = ?').get(s.sourceId) as { id: string } | undefined;
      const id = row?.id ?? newId('stu');
      const school = schoolOf(s.orgIds)[0] ?? null;
      if (row)
        db.prepare('UPDATE students SET state_id = ?, local_id = ?, given_name = ?, family_name = ?, birth_date = COALESCE(?, birth_date), grade = ?, school_id = ?, active = 1 WHERE id = ?').run(
          s.stateId,
          s.localId,
          s.given,
          s.family,
          s.birthDate,
          s.grade,
          school,
          id,
        );
      else
        db.prepare('INSERT INTO students (id, source_id, state_id, local_id, given_name, family_name, birth_date, grade, school_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
          id,
          s.sourceId,
          s.stateId,
          s.localId,
          s.given,
          s.family,
          s.birthDate,
          s.grade,
          school,
        );
      userId.set(s.sourceId, id);
    }

    const studentSources = new Set(plan.students.map((s) => s.sourceId));
    const staffSources = new Set(plan.staff.map((s) => s.sourceId));
    let deactivated = 0;
    for (const r of db.prepare('SELECT id, source_id FROM students WHERE active = 1').all() as { id: string; source_id: string }[]) {
      if (!studentSources.has(r.source_id)) {
        db.prepare('UPDATE students SET active = 0 WHERE id = ?').run(r.id);
        deactivated++;
      }
    }
    for (const r of db.prepare("SELECT id, source_id FROM staff WHERE active = 1 AND source_id IS NOT NULL AND role != 'district_admin'").all() as { id: string; source_id: string }[]) {
      if (!staffSources.has(r.source_id)) {
        db.prepare('UPDATE staff SET active = 0 WHERE id = ?').run(r.id);
        db.prepare('DELETE FROM sessions WHERE staff_id = ?').run(r.id);
        deactivated++;
      }
    }

    const classId = new Map<string, string>();
    for (const c of plan.classes) {
      const row = db.prepare('SELECT id FROM classes WHERE source_id = ?').get(c.sourceId) as { id: string } | undefined;
      const id = row?.id ?? newId('cls');
      if (row) db.prepare('UPDATE classes SET title = ?, grade = ?, subject = ?, school_id = ? WHERE id = ?').run(c.title, c.grade, c.subject, schoolId.get(c.schoolId) ?? null, id);
      else db.prepare('INSERT INTO classes (id, source_id, title, grade, subject, school_id) VALUES (?, ?, ?, ?, ?, ?)').run(id, c.sourceId, c.title, c.grade, c.subject, schoolId.get(c.schoolId) ?? null);
      classId.set(c.sourceId, id);
    }

    // Enrollments are replaced wholesale for classes in this roster.
    for (const id of classId.values()) {
      db.prepare('DELETE FROM enrollments WHERE class_id = ?').run(id);
      db.prepare('DELETE FROM class_staff WHERE class_id = ?').run(id);
    }
    let enrolled = 0;
    for (const e of plan.enrollments) {
      const c = classId.get(e.classId);
      const u = userId.get(e.userId);
      if (!c || !u) continue;
      if (e.role === 'student' && studentSources.has(e.userId)) db.prepare('INSERT OR IGNORE INTO enrollments (class_id, student_id) VALUES (?, ?)').run(c, u);
      else if (staffSources.has(e.userId)) db.prepare('INSERT OR IGNORE INTO class_staff (class_id, staff_id) VALUES (?, ?)').run(c, u);
      else continue;
      enrolled++;
    }
    return { ...rosterStats(plan), enrollments: enrolled, deactivated };
  });
}
