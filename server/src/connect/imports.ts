// Assessment file imports: detect the vendor, map columns, match each row to a
// rostered student, let an admin fix what didn't match, then commit.

import type { FieldId, ImportPreview, ImportRowView, ImportStats, Mapping, MatchKind, SourceId, SubjectId } from '../../../shared/connect.js';
import { SOURCE_IDS } from '../../../shared/connect.js';
import { audit, newId, nowIso, tx, type Sql } from './db.js';
import { normGrade, normName, parseCsv, parseDate, parseNumber } from './csv.js';
import { ASSESSMENT_FIELDS, SOURCES, autoMapping, detectSource, levelFor, subjectFrom } from './sources.js';
import { applyRoster, planRoster, rosterStats, type RosterFile } from './roster.js';

export const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

interface StudentKeyRow {
  id: string;
  state_id: string | null;
  local_id: string | null;
  given_name: string;
  family_name: string;
  birth_date: string | null;
  grade: string;
}

class Matcher {
  private byState = new Map<string, string>();
  private byLocal = new Map<string, string>();
  private byVendor = new Map<string, string>();
  private byNameDob = new Map<string, string[]>();
  private byNameGrade = new Map<string, string[]>();
  names = new Map<string, string>();

  constructor(db: Sql, source: SourceId) {
    const rows = db.prepare('SELECT id, state_id, local_id, given_name, family_name, birth_date, grade FROM students WHERE active = 1').all() as unknown as StudentKeyRow[];
    for (const s of rows) {
      if (s.state_id) this.byState.set(s.state_id.trim(), s.id);
      if (s.local_id) this.byLocal.set(s.local_id.trim(), s.id);
      const n = normName(s.given_name) + '|' + normName(s.family_name);
      if (s.birth_date) push(this.byNameDob, `${n}|${s.birth_date}`, s.id);
      push(this.byNameGrade, `${n}|${s.grade}`, s.id);
      this.names.set(s.id, `${s.given_name} ${s.family_name}`);
    }
    for (const r of db.prepare('SELECT value, student_id FROM student_ids WHERE kind = ?').all(source) as { value: string; student_id: string }[]) this.byVendor.set(r.value, r.student_id);
  }

  match(f: Partial<Record<FieldId, string>>): { studentId: string | null; match: MatchKind } {
    const sid = f.stateId?.trim();
    if (sid && this.byState.has(sid)) return { studentId: this.byState.get(sid)!, match: 'state_id' };
    const lid = f.studentId?.trim();
    if (lid && this.byVendor.has(lid)) return { studentId: this.byVendor.get(lid)!, match: 'vendor_id' };
    if (lid && this.byLocal.has(lid)) return { studentId: this.byLocal.get(lid)!, match: 'local_id' };
    // A state ID that is in the file but not in the roster is treated the same way as one missing.
    const n = normName(f.firstName ?? '') + '|' + normName(f.lastName ?? '');
    if (n !== '|') {
      const dob = parseDate(f.birthDate);
      const a = dob ? this.byNameDob.get(`${n}|${dob}`) : undefined;
      if (a?.length === 1) return { studentId: a[0], match: 'name_dob' };
      const b = this.byNameGrade.get(`${n}|${normGrade(f.grade)}`);
      if (b?.length === 1 && f.grade) return { studentId: b[0], match: 'name_grade' };
    }
    return { studentId: null, match: 'unmatched' };
  }
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  m.set(k, [...(m.get(k) ?? []), v]);
}

type Fields = Partial<Record<FieldId, string>>;

function fieldsOf(row: Record<string, string>, mapping: Mapping): Fields {
  const out: Fields = {};
  for (const f of ASSESSMENT_FIELDS) {
    const h = mapping[f];
    if (h) out[f] = row[h] ?? '';
  }
  return out;
}

function validate(source: SourceId, f: Fields): string | null {
  const def = SOURCES[source];
  if (!parseDate(f.testDate)) return f.testDate ? `Test date "${f.testDate}" isn't a date we can read.` : 'No test date.';
  if (!subjectFrom(f.subject ?? '', def.defaultSubject)) return 'No subject.';
  if (parseNumber(f.scaleScore) === null && parseNumber(f.percentile) === null && !f.vendorLevel) return 'No score, percentile or level in this row.';
  return null;
}

const emptyStats = (): ImportStats => ({ rows: 0, matched: 0, unmatched: 0, invalid: 0, skipped: 0, byMatch: {} });

/** Re-runs matching for every row of a preview import with the given mapping. */
function evaluate(db: Sql, importId: string, source: SourceId, mapping: Mapping, rows: Record<string, string>[], keepManual: Map<number, { studentId: string | null; match: MatchKind }>): ImportStats {
  const matcher = new Matcher(db, source);
  const stats = emptyStats();
  db.prepare('DELETE FROM import_rows WHERE import_id = ?').run(importId);
  const ins = db.prepare('INSERT INTO import_rows (import_id, row_num, data, student_id, match, error) VALUES (?, ?, ?, ?, ?, ?)');
  rows.forEach((row, i) => {
    const rowNum = i + 2; // spreadsheet row number, after the header
    const f = fieldsOf(row, mapping);
    const error = validate(source, f);
    let res: { studentId: string | null; match: MatchKind };
    if (error) res = { studentId: null, match: 'invalid' };
    else res = keepManual.get(rowNum) ?? matcher.match(f);
    stats.rows++;
    stats.byMatch[res.match] = (stats.byMatch[res.match] ?? 0) + 1;
    if (res.match === 'invalid') stats.invalid++;
    else if (res.match === 'unmatched') stats.unmatched++;
    else if (res.match === 'skipped') stats.skipped++;
    else stats.matched++;
    ins.run(importId, rowNum, JSON.stringify(row), res.studentId, res.match, error);
  });
  return stats;
}

export function createAssessmentImport(db: Sql, staffId: string, filename: string, text: string, forced?: SourceId): ImportPreview {
  const table = parseCsv(text);
  if (!table.headers.length || !table.rows.length) throw new UserError('That file has no rows we can read. Export it as CSV and try again.');
  const detected = detectSource(table.headers);
  const source = forced ?? detected.source;
  if (!source) throw new UserError("We couldn't tell which program this file came from. Pick the program and upload it again.");
  const saved = db.prepare('SELECT mapping FROM mappings WHERE source = ?').get(source) as { mapping: string } | undefined;
  const mapping = autoMapping(source, table.headers, saved ? JSON.parse(saved.mapping) : undefined);
  const warnings: string[] = [];
  if (forced && detected.source && detected.source !== forced) warnings.push(`This looks like a ${detected.source} file, but you chose ${forced}. Check the column mapping.`);
  if (!mapping.stateId && !mapping.studentId) warnings.push('No student ID column found, so rows are matched by name only. Map a student ID column if the file has one.');
  const id = newId('imp');
  return tx(db, () => {
    db.prepare("INSERT INTO imports (id, kind, filename, status, created_by, created_at, headers, mapping, warnings, payload) VALUES (?, ?, ?, 'preview', ?, ?, ?, ?, ?, ?)").run(
      id,
      source,
      filename,
      staffId,
      nowIso(),
      JSON.stringify(table.headers),
      JSON.stringify(mapping),
      JSON.stringify(warnings),
      JSON.stringify(table.rows),
    );
    const stats = evaluate(db, id, source, mapping, table.rows, new Map());
    db.prepare('UPDATE imports SET stats = ? WHERE id = ?').run(JSON.stringify(stats), id);
    audit(db, staffId, 'import.upload', id, `${source}: ${filename} (${table.rows.length} rows)`);
    return getPreview(db, id)!;
  });
}

export function createRosterImport(db: Sql, staffId: string, files: RosterFile[]): ImportPreview {
  let plan;
  try {
    plan = planRoster(files);
  } catch (e) {
    throw new UserError((e as Error).message);
  }
  const id = newId('imp');
  const stats = rosterStats(plan);
  const filename = files.map((f) => f.name).join(', ');
  db.prepare("INSERT INTO imports (id, kind, filename, status, created_by, created_at, stats, warnings, payload) VALUES (?, 'roster', ?, 'preview', ?, ?, ?, ?, ?)").run(
    id,
    filename,
    staffId,
    nowIso(),
    JSON.stringify(stats),
    JSON.stringify(plan.warnings),
    JSON.stringify(files),
  );
  audit(db, staffId, 'import.upload', id, `roster: ${filename}`);
  return getPreview(db, id)!;
}

interface ImportRecord {
  id: string;
  kind: 'roster' | SourceId;
  filename: string;
  status: ImportPreview['status'];
  headers: string;
  mapping: string;
  stats: string;
  warnings: string;
  payload: string | null;
}

function rowView(db: Sql, source: SourceId, mapping: Mapping, r: { row_num: number; data: string; student_id: string | null; match: MatchKind; error: string | null }, names: Map<string, string>): ImportRowView {
  const f = fieldsOf(JSON.parse(r.data), mapping);
  return {
    rowNum: r.row_num,
    name: [f.firstName, f.lastName].filter(Boolean).join(' ') || '(no name)',
    studentKey: [f.stateId && `state ${f.stateId}`, f.studentId && `id ${f.studentId}`, f.grade && `grade ${f.grade}`].filter(Boolean).join(' · '),
    subject: f.subject || SOURCES[source].defaultSubject || '',
    testDate: parseDate(f.testDate) ?? f.testDate ?? '',
    match: r.match,
    studentId: r.student_id,
    studentName: r.student_id ? names.get(r.student_id) ?? null : null,
    error: r.error,
  };
}

export function getPreview(db: Sql, id: string): ImportPreview | null {
  const rec = db.prepare('SELECT * FROM imports WHERE id = ?').get(id) as unknown as ImportRecord | undefined;
  if (!rec) return null;
  const base = {
    id: rec.id,
    kind: rec.kind,
    filename: rec.filename,
    status: rec.status,
    headers: JSON.parse(rec.headers),
    mapping: JSON.parse(rec.mapping),
    fields: rec.kind === 'roster' ? [] : ASSESSMENT_FIELDS,
    stats: JSON.parse(rec.stats),
    warnings: JSON.parse(rec.warnings),
  };
  if (rec.kind === 'roster') return { ...base, problems: [], sample: [] };
  const names = new Map(
    (db.prepare("SELECT s.id, s.given_name || ' ' || s.family_name AS n FROM students s WHERE s.id IN (SELECT student_id FROM import_rows WHERE import_id = ? AND student_id IS NOT NULL)").all(id) as { id: string; n: string }[]).map((r) => [r.id, r.n]),
  );
  const q = (where: string, limit: number) =>
    (db.prepare(`SELECT row_num, data, student_id, match, error FROM import_rows WHERE import_id = ? AND ${where} ORDER BY row_num LIMIT ${limit}`).all(id) as never[]).map((r) =>
      rowView(db, rec.kind as SourceId, base.mapping, r, names),
    );
  return { ...base, problems: q("match IN ('unmatched', 'invalid', 'skipped')", 200), sample: q("match NOT IN ('unmatched', 'invalid', 'skipped')", 8) };
}

function previewRecord(db: Sql, id: string): ImportRecord {
  const rec = db.prepare('SELECT * FROM imports WHERE id = ?').get(id) as unknown as ImportRecord | undefined;
  if (!rec) throw new UserError('Import not found.', 404);
  if (rec.status !== 'preview') throw new UserError('This import is already finished.', 409);
  return rec;
}

function manualMatches(db: Sql, id: string) {
  return new Map(
    (db.prepare("SELECT row_num, student_id, match FROM import_rows WHERE import_id = ? AND match IN ('manual', 'skipped')").all(id) as { row_num: number; student_id: string | null; match: MatchKind }[]).map((r) => [
      r.row_num,
      { studentId: r.student_id, match: r.match },
    ]),
  );
}

export function remapImport(db: Sql, staffId: string, id: string, mapping: Mapping): ImportPreview {
  const rec = previewRecord(db, id);
  if (rec.kind === 'roster') throw new UserError('Roster files are not re-mapped.');
  const headers: string[] = JSON.parse(rec.headers);
  const clean: Mapping = {};
  for (const f of ASSESSMENT_FIELDS) {
    const h = mapping[f];
    clean[f] = typeof h === 'string' && headers.includes(h) ? h : null;
  }
  return tx(db, () => {
    const stats = evaluate(db, id, rec.kind as SourceId, clean, JSON.parse(rec.payload!), manualMatches(db, id));
    db.prepare('UPDATE imports SET mapping = ?, stats = ? WHERE id = ?').run(JSON.stringify(clean), JSON.stringify(stats), id);
    audit(db, staffId, 'import.remap', id, null);
    return getPreview(db, id)!;
  });
}

/** An admin picks the right student for a row, or skips it (studentId null). */
export function resolveRow(db: Sql, staffId: string, id: string, rowNum: number, studentId: string | null): ImportPreview {
  const rec = previewRecord(db, id);
  const row = db.prepare('SELECT match FROM import_rows WHERE import_id = ? AND row_num = ?').get(id, rowNum) as { match: MatchKind } | undefined;
  if (!row) throw new UserError('Row not found.', 404);
  if (row.match === 'invalid') throw new UserError('Fix the column mapping for this row first.');
  if (studentId && !db.prepare('SELECT 1 FROM students WHERE id = ? AND active = 1').get(studentId)) throw new UserError('Student not found.', 404);
  return tx(db, () => {
    db.prepare('UPDATE import_rows SET student_id = ?, match = ? WHERE import_id = ? AND row_num = ?').run(studentId, studentId ? 'manual' : 'skipped', id, rowNum);
    const counts = db.prepare('SELECT match, COUNT(*) AS n FROM import_rows WHERE import_id = ? GROUP BY match').all(id) as { match: MatchKind; n: number }[];
    const stats = emptyStats();
    for (const c of counts) {
      stats.rows += c.n;
      stats.byMatch[c.match] = c.n;
      if (c.match === 'invalid') stats.invalid += c.n;
      else if (c.match === 'unmatched') stats.unmatched += c.n;
      else if (c.match === 'skipped') stats.skipped += c.n;
      else stats.matched += c.n;
    }
    db.prepare('UPDATE imports SET stats = ? WHERE id = ?').run(JSON.stringify(stats), id);
    audit(db, staffId, 'import.match', id, `row ${rowNum} -> ${studentId ?? 'skipped'}`);
    void rec;
    return getPreview(db, id)!;
  });
}

export function commitImport(db: Sql, staffId: string, id: string): ImportPreview {
  const rec = previewRecord(db, id);
  if (rec.kind === 'roster') {
    const stats = applyRoster(db, planRoster(JSON.parse(rec.payload!)));
    db.prepare("UPDATE imports SET status = 'committed', committed_at = ?, stats = ?, payload = NULL WHERE id = ?").run(nowIso(), JSON.stringify(stats), id);
    audit(db, staffId, 'import.commit', id, `roster: ${stats.students} students, ${stats.staff} staff, ${stats.classes} classes`);
    return getPreview(db, id)!;
  }
  const source = rec.kind as SourceId;
  const mapping: Mapping = JSON.parse(rec.mapping);
  const def = SOURCES[source];
  const headers: string[] = JSON.parse(rec.headers);
  const domainCols = def.domains?.(headers) ?? [];
  return tx(db, () => {
    const rows = db.prepare("SELECT row_num, data, student_id, match FROM import_rows WHERE import_id = ? AND student_id IS NOT NULL AND match NOT IN ('invalid', 'skipped', 'unmatched')").all(id) as {
      row_num: number;
      data: string;
      student_id: string;
      match: MatchKind;
    }[];
    const upsert = db.prepare(`INSERT INTO assessments (student_id, source, subject, test_date, term, scale_score, percentile, level, vendor_level, growth, domains, import_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (student_id, source, subject, test_date) DO UPDATE SET term = excluded.term, scale_score = excluded.scale_score, percentile = excluded.percentile,
        level = excluded.level, vendor_level = excluded.vendor_level, growth = excluded.growth, domains = excluded.domains, import_id = excluded.import_id`);
    let saved = 0;
    for (const r of rows) {
      const raw = JSON.parse(r.data) as Record<string, string>;
      const f = fieldsOf(raw, mapping);
      const subject: SubjectId = subjectFrom(f.subject ?? '', def.defaultSubject) ?? 'other';
      const pct = parseNumber(f.percentile);
      const percentile = pct === null ? null : Math.max(1, Math.min(99, Math.round(pct)));
      const vendor = f.vendorLevel?.trim() || null;
      const domains = domainCols
        .map((d) => ({ name: source === 'map' ? raw[d.name] ?? d.name : d.name, value: raw[d.header] ?? '' }))
        .filter((d) => d.value !== '' && d.name !== '');
      upsert.run(
        r.student_id,
        source,
        subject,
        parseDate(f.testDate)!,
        f.term?.trim() || null,
        parseNumber(f.scaleScore),
        percentile,
        levelFor(source, vendor, percentile),
        vendor,
        f.growth?.trim() || null,
        JSON.stringify(domains),
        id,
      );
      saved++;
      // Learn the vendor's ID for students matched by hand or by name, so next time they match by ID.
      if (['manual', 'name_dob', 'name_grade'].includes(r.match) && f.studentId?.trim())
        db.prepare('INSERT OR REPLACE INTO student_ids (kind, value, student_id) VALUES (?, ?, ?)').run(source, f.studentId.trim(), r.student_id);
    }
    db.prepare('INSERT OR REPLACE INTO mappings (source, mapping) VALUES (?, ?)').run(source, JSON.stringify(mapping));
    db.prepare("UPDATE imports SET status = 'committed', committed_at = ?, payload = NULL WHERE id = ?").run(nowIso(), id);
    // Keep only the problem rows for the record; matched rows now live in assessments.
    db.prepare("DELETE FROM import_rows WHERE import_id = ? AND match NOT IN ('unmatched', 'invalid')").run(id);
    audit(db, staffId, 'import.commit', id, `${source}: ${saved} results saved`);
    return getPreview(db, id)!;
  });
}

export function discardImport(db: Sql, staffId: string, id: string) {
  previewRecord(db, id);
  tx(db, () => {
    db.prepare("UPDATE imports SET status = 'discarded', payload = NULL WHERE id = ?").run(id);
    db.prepare('DELETE FROM import_rows WHERE import_id = ?').run(id);
    audit(db, staffId, 'import.discard', id, null);
  });
}

export class UserError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export const isSourceId = (s: unknown): s is SourceId => typeof s === 'string' && (SOURCE_IDS as string[]).includes(s);
