// Sample district exports in each vendor's general shape, for demos and tests.
// Every name, ID and score here is generated. Nothing is real student data.
//
// Fall files are loaded at start-up in demo mode. Winter files are left for you
// to upload on the Data page, and include a few rows that won't match on their
// own so the matching review can be tried.

import { toCsv } from './csv.js';
import { clamp, mulberry32, normal, pick } from '../rng.js';

export interface SampleFile {
  name: string;
  text: string;
}

interface Kid {
  sourceId: string;
  localId: string;
  stateId: string;
  first: string;
  last: string;
  dob: string;
  grade: number; // 0 = K
  school: 'oak' | 'ridge';
  classId: string;
  zr: number; // reading ability
  zm: number; // math ability
}

const FIRST = ['Aaliyah', 'Aarav', 'Abigail', 'Adrian', 'Aisha', 'Alejandro', 'Amara', 'Andre', 'Anika', 'Ava', 'Benjamin', 'Brianna', 'Caleb', 'Camila', 'Carlos', 'Chloe', 'Daniel', 'Deja', 'Diego', 'Elijah', 'Elena', 'Emily', 'Ethan', 'Fatima', 'Gabriel', 'Grace', 'Hana', 'Hector', 'Imani', 'Isaac', 'Isabella', 'Jamal', 'Jasmine', 'Javier', 'Jayden', 'Kai', 'Kayla', 'Keisha', 'Leah', 'Liam', 'Lucas', 'Luna', 'Malik', 'Maria', 'Mason', 'Maya', 'Mia', 'Miguel', 'Naomi', 'Nathan', 'Nia', 'Noah', 'Olivia', 'Omar', 'Priya', 'Rafael', 'Riley', 'Rosa', 'Ryan', 'Samuel', 'Sara', 'Sofia', 'Tariq', 'Thomas', 'Trinity', 'Tyler', 'Valeria', 'Victor', 'Wei', 'Xavier', 'Yusuf', 'Zara', 'Zoe'];
const LAST = ['Adams', 'Ahmed', 'Alvarez', 'Baker', 'Bennett', 'Brooks', 'Campbell', 'Castillo', 'Chavez', 'Cole', 'Cruz', 'Davis', 'Diaz', 'Edwards', 'Ellis', 'Evans', 'Flores', 'Foster', 'Garcia', 'Gomez', 'Gonzalez', 'Gray', 'Green', 'Hall', 'Harris', 'Hayes', 'Hernandez', 'Hughes', 'Jackson', 'James', 'Jenkins', 'Johnson', 'Kim', 'Lee', 'Lopez', 'Martin', 'Martinez', 'Mendoza', 'Miller', 'Mitchell', 'Moore', 'Morales', 'Murphy', 'Nguyen', 'Ortiz', 'Patel', 'Perez', 'Phillips', 'Price', 'Ramirez', 'Reed', 'Rivera', 'Roberts', 'Robinson', 'Rodriguez', 'Ross', 'Sanchez', 'Scott', 'Shah', 'Singh', 'Stewart', 'Sullivan', 'Taylor', 'Torres', 'Tran', 'Turner', 'Walker', 'Ward', 'Washington', 'White', 'Williams', 'Wilson', 'Wright', 'Young'];

const DOMAIN = 'sample-isd.org';
export const SAMPLE_ADMIN_EMAIL = `admin@${DOMAIN}`;

const STAFF = [
  { id: 'u-admin', first: 'Dana', last: 'Ortiz', email: SAMPLE_ADMIN_EMAIL, role: 'administrator', org: 'org-district' },
  { id: 'u-bell', first: 'Marcus', last: 'Bell', email: `mbell@${DOMAIN}`, role: 'administrator', org: 'org-oak' },
  { id: 'u-patel', first: 'Anita', last: 'Patel', email: `apatel@${DOMAIN}`, role: 'teacher', org: 'org-oak' },
  { id: 'u-kim', first: 'Daniel', last: 'Kim', email: `dkim@${DOMAIN}`, role: 'teacher', org: 'org-oak' },
  { id: 'u-chen', first: 'Wei', last: 'Chen', email: `wchen@${DOMAIN}`, role: 'teacher', org: 'org-oak' },
  { id: 'u-rivera', first: 'Lucia', last: 'Rivera', email: `lrivera@${DOMAIN}`, role: 'teacher', org: 'org-oak' },
  { id: 'u-delgado', first: 'Ramon', last: 'Delgado', email: `rdelgado@${DOMAIN}`, role: 'teacher', org: 'org-ridge' },
  { id: 'u-okafor', first: 'Grace', last: 'Okafor', email: `gokafor@${DOMAIN}`, role: 'teacher', org: 'org-ridge' },
];

const CLASSES = [
  { id: 'c-k-patel', title: 'Kindergarten - Patel', grade: 0, school: 'oak' as const, teacher: 'u-patel', subject: 'Homeroom', n: 18 },
  { id: 'c-1-kim', title: 'Grade 1 - Kim', grade: 1, school: 'oak' as const, teacher: 'u-kim', subject: 'Homeroom', n: 20 },
  { id: 'c-3-chen', title: 'Grade 3 - Chen', grade: 3, school: 'oak' as const, teacher: 'u-chen', subject: 'Homeroom', n: 22 },
  { id: 'c-5-rivera', title: 'Grade 5 - Rivera', grade: 5, school: 'oak' as const, teacher: 'u-rivera', subject: 'Homeroom', n: 24 },
  { id: 'c-8-delgado-2', title: 'ELA 8 - Period 2 - Delgado', grade: 8, school: 'ridge' as const, teacher: 'u-delgado', subject: 'English Language Arts', n: 26 },
  { id: 'c-7-okafor-4', title: 'Math 7 - Period 4 - Okafor', grade: 7, school: 'ridge' as const, teacher: 'u-okafor', subject: 'Mathematics', n: 25 },
];

// Standard normal CDF (Abramowitz-Stegun), for turning ability into percentiles.
function phi(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
const pct = (z: number) => clamp(Math.round(phi(z) * 100), 1, 99);
const gradeLabel = (g: number) => (g === 0 ? 'K' : String(g));
const mdY = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}/${iso.slice(0, 4)}`;

function kids(): Kid[] {
  const rand = mulberry32(4242);
  const used = new Set<string>();
  const out: Kid[] = [];
  let n = 0;
  for (const c of CLASSES) {
    for (let i = 0; i < c.n; i++) {
      let first = '';
      let last = '';
      do {
        first = pick(rand, FIRST);
        last = pick(rand, LAST);
      } while (used.has(first + last));
      used.add(first + last);
      n++;
      const birthYear = 2026 - 6 - c.grade + (rand() < 0.7 ? 0 : 1);
      const dob = `${birthYear}-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}`;
      const g = normal(rand) * 0.9;
      out.push({
        sourceId: `stu-${1000 + n}`,
        localId: String(204000 + n * 7),
        stateId: `S${String(88000000 + n * 131)}`,
        first,
        last,
        dob,
        grade: c.grade,
        school: c.school,
        classId: c.id,
        zr: g + normal(rand) * 0.45,
        zm: g + normal(rand) * 0.45,
      });
    }
  }
  return out;
}

export function sampleRoster(): SampleFile[] {
  const ks = kids();
  const orgs = toCsv(
    ['sourcedId', 'status', 'dateLastModified', 'name', 'type', 'identifier', 'parentSourcedId'],
    [
      ['org-district', 'active', '2026-08-01', 'Sample Independent School District', 'district', 'D001', ''],
      ['org-oak', 'active', '2026-08-01', 'Oak Elementary (sample)', 'school', '101', 'org-district'],
      ['org-ridge', 'active', '2026-08-01', 'Ridge Middle (sample)', 'school', '201', 'org-district'],
    ],
  );
  const userHeaders = ['sourcedId', 'status', 'dateLastModified', 'enabledUser', 'orgSourcedIds', 'role', 'username', 'userIds', 'givenName', 'familyName', 'middleName', 'identifier', 'email', 'sms', 'phone', 'agentSourcedIds', 'grades', 'password'];
  const users = toCsv(userHeaders, [
    ...STAFF.map((s) => [s.id, 'active', '2026-08-01', 'true', s.org, s.role, s.email, '', s.first, s.last, '', s.id.toUpperCase(), s.email, '', '', '', '', '']),
    ...ks.map((k) => [
      k.sourceId,
      'active',
      '2026-08-01',
      'true',
      k.school === 'oak' ? 'org-oak' : 'org-ridge',
      'student',
      `${k.first.toLowerCase()}.${k.last.toLowerCase()}`,
      `{state:${k.stateId}}`,
      k.first,
      k.last,
      '',
      k.localId,
      '',
      '',
      '',
      '',
      k.grade === 0 ? 'KG' : String(k.grade).padStart(2, '0'),
      '',
    ]),
  ]);
  const classes = toCsv(
    ['sourcedId', 'status', 'dateLastModified', 'title', 'grades', 'courseSourcedId', 'classCode', 'classType', 'location', 'schoolSourcedId', 'termSourcedIds', 'subjects', 'subjectCodes', 'periods'],
    CLASSES.map((c) => [c.id, 'active', '2026-08-01', c.title, c.grade === 0 ? 'KG' : String(c.grade).padStart(2, '0'), `course-${c.id}`, c.id.toUpperCase(), c.subject === 'Homeroom' ? 'homeroom' : 'scheduled', '', `org-${c.school}`, 'term-2627', c.subject, '', '']),
  );
  const enrollments = toCsv(
    ['sourcedId', 'status', 'dateLastModified', 'classSourcedId', 'schoolSourcedId', 'userSourcedId', 'role', 'primary', 'beginDate', 'endDate'],
    [
      ...CLASSES.map((c) => [`e-${c.id}-${c.teacher}`, 'active', '2026-08-01', c.id, `org-${c.school}`, c.teacher, 'teacher', 'true', '2026-08-12', '2027-05-28']),
      ...ks.map((k) => [`e-${k.classId}-${k.sourceId}`, 'active', '2026-08-01', k.classId, `org-${k.school}`, k.sourceId, 'student', 'false', '2026-08-12', '2027-05-28']),
    ],
  );
  const demographics = toCsv(
    ['sourcedId', 'status', 'dateLastModified', 'birthDate', 'sex'],
    ks.map((k) => [k.sourceId, 'active', '2026-08-01', k.dob, '']),
  );
  return [
    { name: 'orgs.csv', text: orgs },
    { name: 'users.csv', text: users },
    { name: 'classes.csv', text: classes },
    { name: 'enrollments.csv', text: enrollments },
    { name: 'demographics.csv', text: demographics },
  ];
}

type Window = 'fall' | 'winter';
const WINDOW_DATE: Record<Window, string> = { fall: '2026-09-10', winter: '2027-01-12' };

/** Ability for a window: a little growth plus test noise, with a fixed seed per test. */
function z(rand: () => number, base: number, w: Window) {
  return base + (w === 'winter' ? 0.08 : 0) + normal(rand) * 0.3;
}

function day(rand: () => number, w: Window) {
  const d = new Date(`${WINDOW_DATE[w]}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.floor(rand() * 9));
  return d.toISOString().slice(0, 10);
}

/** Some rows that won't match by ID: a transfer not in the roster, and a typo'd ID with a nickname. */
function oddRows<T>(w: Window, list: Kid[], build: (k: Kid, tweak: Partial<Kid>) => T[]): T[][] {
  if (w !== 'winter' || list.length < 3) return [];
  const a = list[1];
  const b = list[2];
  return [
    build({ ...a, first: 'Jordan', last: 'Newcomb', localId: '299991', stateId: 'S99999901', dob: a.dob }, {}),
    build({ ...b, first: b.first.slice(0, 3), localId: `${b.localId}0`, stateId: '' }, {}),
  ];
}

export function sampleMap(w: Window): SampleFile {
  const rand = mulberry32(w === 'fall' ? 11 : 12);
  const list = kids().filter((k) => k.grade >= 2);
  const headers = ['TermName', 'DistrictName', 'SchoolName', 'StudentLastName', 'StudentFirstName', 'StudentID', 'StudentDateOfBirth', 'Grade', 'Subject', 'Course', 'TestType', 'TestStartDate', 'TestRITScore', 'TestStandardError', 'TestPercentile', 'AchievementQuintile', 'FallToWinterConditionalGrowthPercentile', 'Goal1Name', 'Goal1RitScore', 'Goal2Name', 'Goal2RitScore'];
  const term = w === 'fall' ? 'Fall 2026-2027' : 'Winter 2026-2027';
  const quint = (p: number) => (p < 21 ? 'Low' : p < 41 ? 'LoAvg' : p < 61 ? 'Avg' : p < 81 ? 'HiAvg' : 'High');
  const row = (k: Kid, subject: 'Mathematics' | 'Reading') => {
    const zz = z(rand, subject === 'Reading' ? k.zr : k.zm, w);
    const p = pct(zz);
    const rit = Math.round(165 + k.grade * 9 + zz * 13);
    const goals = subject === 'Reading' ? ['Literary Text', 'Informational Text'] : ['Operations and Algebraic Thinking', 'Number and Operations'];
    return [term, 'Sample ISD', k.school === 'oak' ? 'Oak Elementary (sample)' : 'Ridge Middle (sample)', k.last, k.first, k.localId, mdY(k.dob), gradeLabel(k.grade), subject, subject === 'Reading' ? 'Reading' : 'Math K-12', 'Survey With Goals', mdY(day(rand, w)), rit, 3.1, p, quint(p), w === 'winter' ? Math.round(clamp(50 + normal(rand) * 25, 1, 99)) : '', goals[0], rit + Math.round(normal(rand) * 5), goals[1], rit + Math.round(normal(rand) * 5)];
  };
  const rows = list.flatMap((k) => [row(k, 'Mathematics'), row(k, 'Reading')]);
  rows.push(...oddRows(w, list, (k) => row(k, 'Reading')));
  return { name: `map-growth-${w}.csv`, text: toCsv(headers, rows) };
}

export function sampleStar(w: Window): SampleFile {
  const rand = mulberry32(w === 'fall' ? 21 : 22);
  const list = kids().filter((k) => k.school === 'ridge');
  const headers = ['Student ID', 'Student State ID', 'Student First Name', 'Student Last Name', 'Current Grade', 'Assessment Type', 'Completed Date', 'Screening Window Name', 'Unified Scaled Score', 'Percentile Rank', 'District Benchmark Category Name', 'Current SGP'];
  const cat = (p: number) => (p < 10 ? 'Urgent Intervention' : p < 25 ? 'Intervention' : p < 40 ? 'On Watch' : 'At/Above Benchmark');
  const row = (k: Kid, subject: 'Star Reading' | 'Star Math') => {
    const zz = z(rand, subject === 'Star Reading' ? k.zr : k.zm, w);
    const p = pct(zz);
    return [k.localId, k.stateId, k.first, k.last, gradeLabel(k.grade), subject, mdY(day(rand, w)), w === 'fall' ? 'Fall Screening' : 'Winter Screening', Math.round(880 + k.grade * 25 + zz * 60), p, cat(p), w === 'winter' ? Math.round(clamp(50 + normal(rand) * 25, 1, 99)) : ''];
  };
  const rows = list.flatMap((k) => [row(k, 'Star Reading'), row(k, 'Star Math')]);
  rows.push(...oddRows(w, list, (k) => row(k, 'Star Reading')));
  return { name: `star-${w}.csv`, text: toCsv(headers, rows) };
}

export function sampleIready(w: Window): SampleFile {
  const rand = mulberry32(w === 'fall' ? 31 : 32);
  const list = kids().filter((k) => k.school === 'oak');
  const readingDomains = ['Phonological Awareness', 'Phonics', 'High-Frequency Words', 'Vocabulary', 'Comprehension: Literature', 'Comprehension: Informational Text'];
  const mathDomains = ['Number and Operations', 'Algebra and Algebraic Thinking', 'Measurement and Data', 'Geometry'];
  const headers = ['Student ID', 'Last Name', 'First Name', 'Student Grade', 'Academic Year', 'School', 'Subject', 'Start Date', 'Completion Date', 'Overall Scale Score', 'Overall Placement', 'Overall Relative Placement', 'Percentile', 'Percent Progress to Annual Typical Growth (%)', ...readingDomains.map((d) => `${d} Placement`), ...mathDomains.map((d) => `${d} Placement`)];
  const placementFor = (g: number, levelsBelow: number) => {
    const target = g - levelsBelow;
    if (levelsBelow <= 0) return { overall: `${levelsBelow < 0 ? 'Mid' : 'Early'} ${gradeLabel(g)}`, rel: levelsBelow < 0 ? 'Mid or Above Grade Level' : 'Early On Grade Level' };
    const label = target <= 0 ? 'Level K' : `Level ${target}`;
    return { overall: label, rel: levelsBelow >= 3 ? '3 or More Grade Levels Below' : `${levelsBelow} Grade Level${levelsBelow > 1 ? 's' : ''} Below` };
  };
  const row = (k: Kid, subject: 'Reading' | 'Math') => {
    const zz = z(rand, subject === 'Reading' ? k.zr : k.zm, w);
    const p = pct(zz);
    const below = p >= 50 ? -1 : p >= 35 ? 0 : p >= 18 ? 1 : p >= 8 ? 2 : 3;
    const pl = k.grade === 0 && below > 0 ? { overall: 'Emerging K', rel: 'Emerging K' } : placementFor(k.grade, below);
    const domainCell = () => placementFor(k.grade, clamp(below + Math.round(normal(rand) * 0.6), -1, 3)).overall;
    const done = day(rand, w);
    return [
      k.localId,
      k.last,
      k.first,
      gradeLabel(k.grade),
      '2026-2027',
      'Oak Elementary (sample)',
      subject,
      mdY(done),
      mdY(done),
      Math.round(380 + k.grade * 28 + zz * 30),
      pl.overall,
      pl.rel,
      p,
      w === 'winter' ? Math.round(clamp(45 + normal(rand) * 25, 0, 150)) : '',
      ...readingDomains.map(() => (subject === 'Reading' ? domainCell() : '')),
      ...mathDomains.map(() => (subject === 'Math' ? domainCell() : '')),
    ];
  };
  const rows = list.flatMap((k) => [row(k, 'Reading'), row(k, 'Math')]);
  rows.push(...oddRows(w, list, (k) => row(k, 'Math')));
  return { name: `iready-diagnostic-${w}.csv`, text: toCsv(headers, rows) };
}

export function sampleMclass(w: Window): SampleFile {
  const rand = mulberry32(w === 'fall' ? 41 : 42);
  const list = kids().filter((k) => k.grade <= 3);
  const headers = ['School Name', 'Student Last Name', 'Student First Name', 'Student Primary ID', 'State ID', 'Assessment Grade', 'Assessment', 'Benchmark Period', 'Client Date', 'Composite Score', 'Composite Level', 'LNF', 'PSF', 'NWF-CLS', 'ORF'];
  const level = (p: number) => (p < 15 ? 'Well Below Benchmark' : p < 35 ? 'Below Benchmark' : p < 75 ? 'At Benchmark' : 'Above Benchmark');
  const row = (k: Kid) => {
    // Early literacy leans on reading ability, but not perfectly: this is where tests sometimes disagree.
    const zz = z(rand, k.zr * 0.8 + normal(rand) * 0.35, w);
    const p = pct(zz);
    const comp = Math.round(330 + k.grade * 70 + zz * 55);
    return [
      'Oak Elementary (sample)',
      k.last,
      k.first,
      k.localId,
      k.stateId,
      gradeLabel(k.grade),
      'DIBELS 8th Edition',
      w === 'fall' ? 'BOY' : 'MOY',
      day(rand, w),
      comp,
      level(p),
      k.grade <= 1 ? Math.round(clamp(30 + k.grade * 15 + zz * 12, 0, 100)) : '',
      k.grade <= 1 ? Math.round(clamp(25 + zz * 12, 0, 70)) : '',
      Math.round(clamp(20 + k.grade * 25 + zz * 15, 0, 140)),
      k.grade >= 1 ? Math.round(clamp(20 + k.grade * 30 + zz * 22, 0, 200)) : '',
    ];
  };
  const rows = list.map(row);
  rows.push(...oddRows(w, list, (k) => row(k)));
  return { name: `mclass-dibels8-${w === 'fall' ? 'boy' : 'moy'}.csv`, text: toCsv(headers, rows) };
}

export function sampleAmira(w: Window): SampleFile {
  const rand = mulberry32(w === 'fall' ? 51 : 52);
  const list = kids().filter((k) => k.grade <= 3);
  const headers = ['Student ID', 'First Name', 'Last Name', 'Grade', 'School', 'Benchmark Window', 'Assessment Date', 'ARM Score', 'ARM Percentile Rank', 'MAST Score', 'DRI Score'];
  const row = (k: Kid) => {
    const zz = z(rand, k.zr, w);
    const p = pct(zz);
    return [k.localId, k.first, k.last, gradeLabel(k.grade), 'Oak Elementary (sample)', w === 'fall' ? 'BOY' : 'MOY', mdY(day(rand, w)), Math.round(150 + k.grade * 110 + zz * 70), p, Math.round(clamp(50 + zz * 20, 0, 100)), Math.round(clamp(30 - zz * 22, 0, 100))];
  };
  const rows = list.map(row);
  rows.push(...oddRows(w, list, (k) => row(k)));
  return { name: `amira-${w === 'fall' ? 'boy' : 'moy'}.csv`, text: toCsv(headers, rows) };
}

export function sampleAssessments(w: Window): SampleFile[] {
  return [sampleMap(w), sampleStar(w), sampleIready(w), sampleMclass(w), sampleAmira(w)];
}
