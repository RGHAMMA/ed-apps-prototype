import type {
  InterventionGroup,
  MathScreeningResult,
  ProgressSeries,
  ReaderProfileId,
  ReadingAttemptResult,
  ReadingComponents,
  ReadingScreeningResult,
  Subject,
} from '../../../shared/types.js';
import { clamp, mulberry32, normal, pick } from '../rng.js';
import { MATH_LESSONS, MATH_SKILLS, bandForGrade, misconceptionsForSkill } from './mathItems.js';
import { READER_PROFILES } from './passages.js';
import { mathRisk, readingRisk } from '../logic/scoring.js';
import { readerProfile } from '../logic/readingProfile.js';
import { suggestGroups } from '../logic/grouping.js';

// ---------------------------------------------------------------------------
// Every person, school and score below is generated. Nothing here is real data.
// ---------------------------------------------------------------------------

export const DEMO_TODAY = '2026-12-12';
export const SCHOOL_START = '2026-08-12';
export const GROUPS_START = '2026-09-21'; // week 0 of progress monitoring (a Monday)

export interface Student {
  id: string;
  firstName: string;
  lastName: string;
  grade: number;
  school: string;
  classIds: string[];
  ell: boolean;
  iep: boolean;
  accommodations: string[];
}

export interface Teacher {
  id: string;
  name: string;
  subject: Subject;
  grade: number;
  school: string;
  role: string;
  classIds: string[];
}

export interface ClassSection {
  id: string;
  name: string;
  grade: number;
  subject: Subject;
  teacherId: string;
  studentIds: string[];
}

export interface Db {
  today: string;
  teachers: Map<string, Teacher>;
  classes: Map<string, ClassSection>;
  students: Map<string, Student>;
  mathScreenings: Map<string, MathScreeningResult[]>;
  readingScreenings: Map<string, ReadingScreeningResult[]>;
  readingComponents: Map<string, ReadingComponents>;
  groups: InterventionGroup[];
  progress: Map<string, ProgressSeries>;
  readingAttempts: Map<string, ReadingAttemptResult[]>;
  parentReportsSent: Set<string>; // students whose Q2 family progress report went out
}

const FIRST = [
  'Aaliyah', 'Aarav', 'Abigail', 'Adrian', 'Aisha', 'Alejandro', 'Amara', 'Andre', 'Anika', 'Ava', 'Benjamin', 'Brianna',
  'Caleb', 'Camila', 'Carlos', 'Chloe', 'Daniel', 'Deja', 'Diego', 'Elijah', 'Elena', 'Emily', 'Ethan', 'Fatima',
  'Gabriel', 'Grace', 'Hana', 'Hector', 'Imani', 'Isaac', 'Isabella', 'Jamal', 'Jasmine', 'Javier', 'Jayden', 'Kai',
  'Kayla', 'Keisha', 'Leah', 'Liam', 'Lucas', 'Luna', 'Malik', 'Maria', 'Mason', 'Maya', 'Mia', 'Miguel', 'Mohammed',
  'Naomi', 'Nathan', 'Nia', 'Noah', 'Olivia', 'Omar', 'Priya', 'Rafael', 'Riley', 'Rosa', 'Ryan', 'Samuel', 'Sara',
  'Sofia', 'Tariq', 'Thomas', 'Trinity', 'Tyler', 'Valeria', 'Victor', 'Wei', 'Xavier', 'Yusuf', 'Zara', 'Zoe',
];
const LAST = [
  'Adams', 'Ahmed', 'Alvarez', 'Baker', 'Bennett', 'Brooks', 'Campbell', 'Castillo', 'Chavez', 'Cole', 'Cruz', 'Davis',
  'Diaz', 'Edwards', 'Ellis', 'Evans', 'Fischer', 'Flores', 'Foster', 'Garcia', 'Gomez', 'Gonzalez', 'Gray', 'Green',
  'Hall', 'Harris', 'Hayes', 'Hernandez', 'Hughes', 'Jackson', 'James', 'Jenkins', 'Johnson', 'Kim', 'Lee', 'Lopez',
  'Martin', 'Martinez', 'Mendoza', 'Miller', 'Mitchell', 'Moore', 'Morales', 'Murphy', 'Nguyen', 'Ortiz', 'Patel',
  'Perez', 'Phillips', 'Price', 'Ramirez', 'Reed', 'Rivera', 'Roberts', 'Robinson', 'Rodriguez', 'Ross', 'Sanchez',
  'Scott', 'Shah', 'Singh', 'Stewart', 'Sullivan', 'Taylor', 'Thomas', 'Torres', 'Tran', 'Turner', 'Walker', 'Ward',
  'Washington', 'Watson', 'White', 'Williams', 'Wilson', 'Wright', 'Young',
];

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weeksBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.floor((b - a) / (7 * 24 * 3600 * 1000));
}

export function createDb(seed = 20261212): Db {
  const rand = mulberry32(seed);
  const db: Db = {
    today: DEMO_TODAY,
    teachers: new Map(),
    classes: new Map(),
    students: new Map(),
    mathScreenings: new Map(),
    readingScreenings: new Map(),
    readingComponents: new Map(),
    groups: [],
    progress: new Map(),
    readingAttempts: new Map(),
    parentReportsSent: new Set(),
  };

  const usedNames = new Set<string>();
  let studentCounter = 0;
  function makeStudent(grade: number, school: string, classId: string): Student {
    let first = '';
    let last = '';
    do {
      first = pick(rand, FIRST);
      last = pick(rand, LAST);
    } while (usedNames.has(`${first} ${last}`));
    usedNames.add(`${first} ${last}`);
    const iep = rand() < 0.12;
    const ell = rand() < 0.16;
    const accommodations: string[] = [];
    if (iep) accommodations.push('Read-aloud of items', 'Extended time');
    if (ell) accommodations.push('Translated math items (Spanish)');
    const s: Student = { id: `s${++studentCounter}`, firstName: first, lastName: last, grade, school, classIds: [classId], ell, iep, accommodations };
    db.students.set(s.id, s);
    return s;
  }

  const weeksSoFar = weeksBetween(GROUPS_START, DEMO_TODAY); // last completed probe week

  // ------------------------- K-6 math classes -------------------------
  const elem = 'Maple Grove Elementary (fictional)';
  const mathTeachers: { id: string; name: string; grade: number; room: string; size: number }[] = [
    { id: 't-rivera', name: 'Ms. Rivera', grade: 1, room: 'Room 104', size: 22 },
    { id: 't-chen', name: 'Mr. Chen', grade: 3, room: 'Room 210', size: 25 },
    { id: 't-okafor', name: 'Ms. Okafor', grade: 5, room: 'Room 305', size: 26 },
  ];

  for (const mt of mathTeachers) {
    const classId = `c-${mt.id.slice(2)}`;
    const cls: ClassSection = { id: classId, name: `Grade ${mt.grade} · ${mt.room}`, grade: mt.grade, subject: 'math', teacherId: mt.id, studentIds: [] };
    db.classes.set(classId, cls);
    db.teachers.set(mt.id, { id: mt.id, name: mt.name, subject: 'math', grade: mt.grade, school: elem, role: `Grade ${mt.grade} classroom teacher`, classIds: [classId] });

    const band = bandForGrade(mt.grade);
    const skills = MATH_SKILLS[band];
    const skillOffset = Object.fromEntries(skills.map((s) => [s.id, normal(rand) * 6]));
    const responder = new Map<string, boolean>();
    const atRisk: { id: string; scores: Record<string, number> }[] = [];

    for (let i = 0; i < mt.size; i++) {
      const s = makeStudent(mt.grade, elem, classId);
      cls.studentIds.push(s.id);
      let theta = normal(rand);
      if (rand() < 0.12) theta -= 1.1; // a heavier lower tail, as in real classrooms
      const skillScores: Record<string, number> = {};
      for (const sk of skills) {
        skillScores[sk.id] = Math.round(clamp(80 + 19 * theta + skillOffset[sk.id] + normal(rand) * 11, 5, 100));
      }
      const pct = Math.round(Object.values(skillScores).reduce((a, b) => a + b, 0) / skills.length);
      const misconceptions = skills
        .filter((sk) => skillScores[sk.id] < 60)
        .map((sk) => pick(rand, misconceptionsForSkill(sk.id)));
      const fall: MathScreeningResult = {
        window: 'fall',
        date: addDays('2026-08-24', Math.floor(rand() * 10)),
        percentCorrect: pct,
        risk: mathRisk(pct),
        skills: skillScores,
        misconceptions: [...new Set(misconceptions)],
        source: 'synthetic',
      };
      db.mathScreenings.set(s.id, [fall]);
      if (fall.risk !== 'on_track') {
        atRisk.push({ id: s.id, scores: skillScores });
        responder.set(s.id, rand() > 0.28);
      }
    }

    // Leave a couple of flagged students out of groups (new arrivals) so suggested groups have work to do.
    const unassigned = new Set(atRisk.slice(-2).map((a) => a.id));
    const toGroup = atRisk.filter((a) => !unassigned.has(a.id));
    const names = Object.fromEntries(skills.map((s) => [s.id, s.name]));
    const suggestions = suggestGroups(toGroup, names, 5);
    suggestions.forEach((g, gi) => {
      const group: InterventionGroup = {
        id: `g-${mt.id.slice(2)}-${gi + 1}`,
        teacherId: mt.id,
        classIds: [classId],
        name: `${skills.find((s) => s.id === g.focusId)?.short ?? g.focusId} group${g.focusName.match(/\(\w\)$/) ? ' ' + g.focusName.slice(-3) : ''}`,
        focusId: g.focusId,
        focusName: names[g.focusId],
        studentIds: g.studentIds,
        meets: 'Mon / Wed / Fri · 15 min',
        lessons: MATH_LESSONS[g.focusId] ?? [],
        nextLessonIndex: 0,
        sessions: [],
      };
      // Mon/Wed/Fri sessions from the start of groups until the demo date.
      for (let day = 0; addDays(GROUPS_START, day) < DEMO_TODAY; day++) {
        if (![0, 2, 4].includes(day % 7)) continue;
        if (rand() < 0.08) continue; // a missed session (assembly, field trip)
        const present = g.studentIds.filter(() => rand() < 0.9);
        group.sessions.push({ date: addDays(GROUPS_START, day), minutes: 15, presentIds: present });
      }
      group.nextLessonIndex = group.lessons.length ? group.sessions.length % group.lessons.length : 0;
      db.groups.push(group);

      // Weekly progress probes for each student in the group.
      for (const sid of g.studentIds) {
        const baseline = Math.round(band === 'k2' ? 8 + rand() * 6 : band === 'g34' ? 10 + rand() * 8 : 9 + rand() * 7);
        const goalWeeks = 18;
        const goalSlope = band === 'k2' ? 0.7 : 0.8;
        const goal = Math.round(baseline + goalSlope * goalWeeks);
        const r = responder.get(sid) ? goalSlope * (1.05 + rand() * 0.45) : goalSlope * (0.1 + rand() * 0.45);
        const lateStart = rand() < 0.1 ? weeksSoFar - 4 : 0;
        const points = [];
        for (let w = Math.max(0, lateStart); w <= weeksSoFar; w++) {
          points.push({ week: w, date: addDays(GROUPS_START, w * 7 + 2), score: Math.max(0, Math.round(baseline + r * w + normal(rand) * 1.6)) });
        }
        const measure =
          band === 'k2' ? 'Early numeracy probe (correct in 3 min)' : band === 'g34' ? 'Computation probe (correct in 3 min)' : 'Concepts and applications probe (points)';
        db.progress.set(sid, { measure, baseline, goal, goalWeeks, points });
      }
    });

    // Winter window opened Dec 1: about two thirds of the class has tested so far.
    for (const sid of cls.studentIds) {
      if (rand() > 0.66) continue;
      const fall = db.mathScreenings.get(sid)![0];
      const inGroup = db.groups.some((g) => g.studentIds.includes(sid));
      const growth = inGroup ? (responder.get(sid) ? 14 + rand() * 8 : 1 + rand() * 5) : 3 + rand() * 6;
      const skillsW: Record<string, number> = {};
      for (const [k, v] of Object.entries(fall.skills)) skillsW[k] = Math.round(clamp(v + growth + normal(rand) * 6, 5, 100));
      const pct = Math.round(Object.values(skillsW).reduce((a, b) => a + b, 0) / skills.length);
      const misc = fall.misconceptions.filter(() => rand() < (growth > 10 ? 0.3 : 0.8));
      db.mathScreenings.get(sid)!.push({
        window: 'winter',
        date: addDays('2026-12-01', Math.floor(rand() * 9)),
        percentCorrect: pct,
        risk: mathRisk(pct),
        skills: skillsW,
        misconceptions: misc,
        source: 'synthetic',
      });
    }
  }

  // ------------------------- Grade 8 reading -------------------------
  const middle = 'Lakeview Middle School (fictional)';
  const periods = [1, 2, 4, 5, 6];
  const readTeacher: Teacher = { id: 't-delgado', name: 'Mr. Delgado', subject: 'reading', grade: 8, school: middle, role: 'Grade 8 ELA teacher', classIds: [] };
  db.teachers.set(readTeacher.id, readTeacher);
  const profileWeights: [ReaderProfileId, number][] = [['decoding', 0.15], ['fluency', 0.3], ['vocabulary', 0.3], ['comprehension', 0.25]];
  const uni = (lo: number, hi: number) => lo + rand() * (hi - lo);
  const componentRanges: Record<Exclude<ReaderProfileId, 'on_track'>, [number, number][]> = {
    decoding: [[52, 76], [68, 110], [40, 68], [30, 58]],
    fluency: [[82, 96], [78, 116], [55, 80], [40, 64]],
    vocabulary: [[84, 98], [124, 158], [36, 62], [36, 60]],
    comprehension: [[86, 99], [126, 168], [66, 86], [36, 62]],
  };
  const readingFlagged: { id: string; scores: Record<string, number>; responder: boolean }[] = [];

  for (const p of periods) {
    const classId = `c-delgado-p${p}`;
    const cls: ClassSection = { id: classId, name: `Period ${p} · ELA 8`, grade: 8, subject: 'reading', teacherId: readTeacher.id, studentIds: [] };
    db.classes.set(classId, cls);
    readTeacher.classIds.push(classId);
    const size = 24 + Math.floor(rand() * 5);
    for (let i = 0; i < size; i++) {
      const s = makeStudent(8, middle, classId);
      cls.studentIds.push(s.id);
      const flagged = rand() < 0.34;
      let comprehension: number;
      let efficiency: number;
      if (flagged) {
        let r = rand();
        let profile: ReaderProfileId = 'comprehension';
        for (const [id, w] of profileWeights) {
          if (r < w) { profile = id; break; }
          r -= w;
        }
        const ranges = componentRanges[profile as Exclude<ReaderProfileId, 'on_track'>];
        const comps: ReadingComponents = {
          decoding: Math.round(uni(...ranges[0])),
          fluencyWcpm: Math.round(uni(...ranges[1])),
          vocabulary: Math.round(uni(...ranges[2])),
          comprehension: Math.round(uni(...ranges[3])),
        };
        db.readingComponents.set(s.id, comps);
        comprehension = Math.round(clamp(comps.comprehension + normal(rand) * 5, 15, 69));
        efficiency = Math.round(comps.fluencyWcpm * uni(0.95, 1.2));
        const prof = readerProfile(comps);
        const scores: Record<string, number> = { [prof]: 0 };
        readingFlagged.push({ id: s.id, scores, responder: rand() > 0.3 });
      } else {
        comprehension = Math.round(uni(70, 96));
        efficiency = Math.round(uni(130, 250));
      }
      const fall: ReadingScreeningResult = {
        window: 'fall',
        date: addDays('2026-08-24', Math.floor(rand() * 10)),
        comprehension,
        efficiencyWpm: efficiency,
        risk: readingRisk(comprehension, efficiency),
        source: 'synthetic',
      };
      db.readingScreenings.set(s.id, [fall]);
    }
  }

  // Reading intervention groups run across periods during the intervention block.
  const unassignedReading = new Set(readingFlagged.filter((_, i) => i % 11 === 10).map((f) => f.id));
  const profileNames = Object.fromEntries(Object.entries(READER_PROFILES).map(([k, v]) => [k, v.title]));
  const readingGroups = suggestGroups(readingFlagged.filter((f) => !unassignedReading.has(f.id)), profileNames, 6);
  const blocks = ['Tue / Thu · Intervention block · 30 min', 'Mon / Wed · Intervention block · 30 min', 'Advisory · Fri · 25 min'];
  readingGroups.forEach((g, gi) => {
    const prof = READER_PROFILES[g.focusId as ReaderProfileId];
    const classIds = [...new Set(g.studentIds.map((sid) => db.students.get(sid)!.classIds[0]))];
    const meets = blocks[gi % blocks.length];
    const days = meets.startsWith('Tue') ? [1, 3] : meets.startsWith('Mon') ? [0, 2] : [4];
    const group: InterventionGroup = {
      id: `g-delgado-${gi + 1}`,
      teacherId: readTeacher.id,
      classIds,
      name: `${prof.short} group${g.focusName.match(/\(\w\)$/) ? ' ' + g.focusName.slice(-3) : ''}`,
      focusId: g.focusId,
      focusName: prof.title,
      studentIds: g.studentIds,
      meets,
      lessons: prof.lessons,
      nextLessonIndex: 0,
      sessions: [],
    };
    for (let day = 0; addDays(GROUPS_START, day) < DEMO_TODAY; day++) {
      if (!days.includes(day % 7)) continue;
      if (rand() < 0.1) continue;
      group.sessions.push({ date: addDays(GROUPS_START, day), minutes: meets.includes('25') ? 25 : 30, presentIds: g.studentIds.filter(() => rand() < 0.87) });
    }
    group.nextLessonIndex = prof.lessons.length ? group.sessions.length % prof.lessons.length : 0;
    db.groups.push(group);

    for (const sid of g.studentIds) {
      const comps = db.readingComponents.get(sid)!;
      const f = readingFlagged.find((x) => x.id === sid)!;
      let baseline: number;
      let goalSlope: number;
      if (g.focusId === 'fluency') { baseline = comps.fluencyWcpm; goalSlope = 1.2; }
      else if (g.focusId === 'decoding') { baseline = Math.round((comps.decoding / 100) * 40); goalSlope = 0.5; }
      else { baseline = g.focusId === 'vocabulary' ? comps.vocabulary : comps.comprehension; goalSlope = 1.3; }
      const goalWeeks = 18;
      const goal = Math.round(baseline + goalSlope * goalWeeks);
      const r = f.responder ? goalSlope * (1.05 + rand() * 0.4) : goalSlope * (0.1 + rand() * 0.45);
      const noise = g.focusId === 'decoding' ? 1.2 : 2.5;
      const cap = g.focusId === 'decoding' ? 40 : g.focusId === 'fluency' ? 250 : 100;
      const points = [];
      for (let w = 0; w <= weeksSoFar; w++) {
        points.push({ week: w, date: addDays(GROUPS_START, w * 7 + 3), score: Math.round(clamp(baseline + r * w + normal(rand) * noise, 0, cap)) });
      }
      db.progress.set(sid, { measure: READER_PROFILES[g.focusId as ReaderProfileId].measure, baseline, goal, goalWeeks, points });
    }
  });

  // Winter reading screening: about 60% done.
  for (const cid of readTeacher.classIds) {
    for (const sid of db.classes.get(cid)!.studentIds) {
      if (rand() > 0.6) continue;
      const fall = db.readingScreenings.get(sid)![0];
      const f = readingFlagged.find((x) => x.id === sid);
      const growth = f ? (f.responder ? 8 + rand() * 10 : rand() * 4) : 2 + rand() * 6;
      const comprehension = Math.round(clamp(fall.comprehension + growth + normal(rand) * 4, 10, 100));
      const efficiencyWpm = Math.round((fall.efficiencyWpm ?? 150) + growth * 1.5 + normal(rand) * 6);
      db.readingScreenings.get(sid)!.push({
        window: 'winter',
        date: addDays('2026-12-01', Math.floor(rand() * 9)),
        comprehension,
        efficiencyWpm,
        risk: readingRisk(comprehension, efficiencyWpm),
        source: 'synthetic',
      });
    }
  }

  // Q2 family progress reports: about 40% of students in intervention have been sent one so far.
  for (const g of db.groups) for (const sid of g.studentIds) if (rand() < 0.4) db.parentReportsSent.add(sid);

  return db;
}
