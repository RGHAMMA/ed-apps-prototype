// Types for the data dashboard ("Connect"): real district data imported from
// the SIS roster and from MAP, Star and i-Ready exports.

import type { Risk } from './types.js';

export type Role = 'teacher' | 'school_admin' | 'district_admin';
export type SourceId = 'map' | 'star' | 'iready' | 'mclass' | 'amira';
export type SubjectId = 'math' | 'reading' | 'early_literacy' | 'language' | 'science' | 'other';
export type MatchKind = 'state_id' | 'local_id' | 'vendor_id' | 'name_dob' | 'name_grade' | 'manual' | 'unmatched' | 'invalid' | 'skipped';

export const SOURCE_LABEL: Record<SourceId, string> = { map: 'MAP Growth', star: 'Star', iready: 'i-Ready', mclass: 'mCLASS (DIBELS 8)', amira: 'Amira' };
export const SOURCE_IDS: SourceId[] = ['map', 'star', 'iready', 'mclass', 'amira'];
export const SUBJECT_LABEL: Record<SubjectId, string> = {
  math: 'Math',
  reading: 'Reading',
  early_literacy: 'Early literacy',
  language: 'Language',
  science: 'Science',
  other: 'Other',
};
export const ROLE_LABEL: Record<Role, string> = { teacher: 'Teacher', school_admin: 'School admin', district_admin: 'District admin' };

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  schools: { id: string; name: string }[];
  classes: { id: string; title: string; grade: string; schoolId: string }[];
  devLogin: boolean;
}

export interface AuthConfig {
  providers: ('google' | 'microsoft')[];
  devLogin: boolean;
  devUsers?: { email: string; name: string; role: Role }[];
}

export interface Score {
  source: SourceId;
  subject: SubjectId;
  testDate: string;
  term: string | null;
  scaleScore: number | null;
  percentile: number | null;
  level: Risk | null;
  vendorLevel: string | null;
  growth: string | null;
  domains: { name: string; value: string }[];
}

/** One column of the class view: a test + subject pair seen in the class. */
export interface ScoreColumn {
  key: string; // `${source}:${subject}`
  source: SourceId;
  subject: SubjectId;
  label: string;
}

export interface ClassRow {
  studentId: string;
  name: string;
  grade: string;
  scores: Record<string, Score | undefined>; // by column key, latest result
  belowAny: boolean;
  disagree: boolean; // two tests in the same subject put the student in very different places
}

export interface ClassView {
  id: string;
  title: string;
  grade: string;
  school: string;
  teachers: string[];
  columns: ScoreColumn[];
  rows: ClassRow[];
}

export interface StudentProfile {
  id: string;
  name: string;
  grade: string;
  school: string;
  stateId: string | null;
  localId: string | null;
  classes: { id: string; title: string }[];
  latest: Score[]; // latest per source + subject
  timeline: Score[]; // every score, newest first
}

export interface LevelCounts {
  on_track: number;
  some_risk: number;
  high_risk: number;
  total: number;
}

export interface OverviewRow {
  schoolId: string;
  school: string;
  grade: string;
  source: SourceId;
  subject: SubjectId;
  counts: LevelCounts;
  latestDate: string | null;
}

export interface Overview {
  schools: { id: string; name: string }[];
  rows: OverviewRow[];
  staleClasses: { id: string; title: string; school: string; lastDate: string | null }[];
  staleDays: number;
}

export interface SourceStatus {
  source: SourceId;
  label: string;
  lastImportAt: string | null;
  lastImportFile: string | null;
  latestTestDate: string | null;
  students: number;
  results: number;
}

export interface ImportSummary {
  id: string;
  kind: 'roster' | SourceId;
  filename: string;
  status: 'preview' | 'committed' | 'discarded';
  createdAt: string;
  committedAt: string | null;
  createdBy: string;
  stats: ImportStats;
}

export interface DataStatus {
  roster: { schools: number; classes: number; teachers: number; admins: number; students: number; lastImportAt: string | null };
  sources: SourceStatus[];
  pendingUnmatched: number;
  imports: ImportSummary[];
}

export interface ImportStats {
  rows: number;
  matched: number;
  unmatched: number;
  invalid: number;
  skipped: number;
  byMatch: Partial<Record<MatchKind, number>>;
  // roster only
  schools?: number;
  classes?: number;
  staff?: number;
  students?: number;
  enrollments?: number;
  deactivated?: number;
}

/** Canonical fields an assessment export is mapped onto. */
export type FieldId =
  | 'studentId'
  | 'stateId'
  | 'firstName'
  | 'lastName'
  | 'birthDate'
  | 'grade'
  | 'subject'
  | 'testDate'
  | 'term'
  | 'scaleScore'
  | 'percentile'
  | 'vendorLevel'
  | 'growth';

export const FIELD_LABEL: Record<FieldId, string> = {
  studentId: 'Student ID (district)',
  stateId: 'State student ID',
  firstName: 'First name',
  lastName: 'Last name',
  birthDate: 'Birth date',
  grade: 'Grade',
  subject: 'Subject',
  testDate: 'Test date',
  term: 'Term or window',
  scaleScore: 'Scale score',
  percentile: 'National percentile',
  vendorLevel: 'Benchmark or placement',
  growth: 'Growth measure',
};

export const REQUIRED_FIELDS: FieldId[] = ['subject', 'testDate'];

export type Mapping = Partial<Record<FieldId, string | null>>;

export interface ImportRowView {
  rowNum: number;
  name: string;
  studentKey: string; // what the file says identifies the student
  subject: string;
  testDate: string;
  match: MatchKind;
  studentId: string | null;
  studentName: string | null;
  error: string | null;
}

export interface ImportPreview {
  id: string;
  kind: 'roster' | SourceId;
  filename: string;
  status: ImportSummary['status'];
  headers: string[];
  mapping: Mapping;
  fields: FieldId[];
  stats: ImportStats;
  problems: ImportRowView[]; // unmatched and invalid rows, first 200
  sample: ImportRowView[]; // first matched rows
  warnings: string[];
}

export interface AuditEntry {
  at: string;
  who: string;
  action: string;
  target: string | null;
  detail: string | null;
}
