// Loads the sample district into an empty database: roster plus fall results.
import { ensureBootstrapAdmins, type Sql } from './db.js';
import { commitImport, createAssessmentImport, createRosterImport } from './imports.js';
import { SAMPLE_ADMIN_EMAIL, sampleAssessments, sampleRoster } from './sampleData.js';

export function loadSampleDistrict(db: Sql) {
  const empty = (db.prepare('SELECT COUNT(*) AS n FROM students').get() as { n: number }).n === 0;
  if (!empty) return false;
  ensureBootstrapAdmins(db, [SAMPLE_ADMIN_EMAIL]);
  const admin = (db.prepare('SELECT id FROM staff WHERE email = ?').get(SAMPLE_ADMIN_EMAIL) as { id: string }).id;
  commitImport(db, admin, createRosterImport(db, admin, sampleRoster()).id);
  for (const f of sampleAssessments('fall')) commitImport(db, admin, createAssessmentImport(db, admin, f.name, f.text).id);
  return true;
}
