// How each vendor's export is read: header aliases for each field, how to
// recognise the file, how to read the subject, and how the vendor's own
// benchmark or placement label maps onto on track / some risk / high risk.
//
// Column names vary by vendor, export type and year, so these are starting
// guesses. The import screen lets an admin re-map any field, and the mapping is
// saved for the next file from the same vendor.

import type { FieldId, Mapping, SourceId, SubjectId } from '../../../shared/connect.js';
import type { Risk } from '../../../shared/types.js';
import { normHeader } from './csv.js';

export interface SourceDef {
  id: SourceId;
  aliases: Partial<Record<FieldId, string[]>>;
  /** Higher = more confident this file is from this vendor. */
  detect: (normHeaders: Set<string>) => number;
  defaultSubject?: SubjectId;
  vendorLevel?: (label: string) => Risk | null;
  /** Extra columns shown as domain or sub-scores on the student profile. */
  domains?: (headers: string[]) => { name: string; header: string }[];
}

const has = (h: Set<string>, ...names: string[]) => names.some((n) => h.has(normHeader(n)));

export function subjectFrom(raw: string, fallback?: SubjectId): SubjectId | null {
  const s = raw.toLowerCase();
  if (!s.trim()) return fallback ?? null;
  if (/early\s*lit|foundational|dibels|phonolog/.test(s)) return 'early_literacy';
  if (/math|numera|algebra|geometry/.test(s)) return 'math';
  if (/language usage|^language$/.test(s)) return 'language';
  if (/science/.test(s)) return 'science';
  if (/read|ela|literacy|lectura|english/.test(s)) return 'reading';
  return fallback ?? 'other';
}

/** Star benchmark categories. */
function starLevel(label: string): Risk | null {
  const s = label.toLowerCase();
  if (/urgent/.test(s)) return 'high_risk';
  if (/intervention|on watch|watch/.test(s)) return 'some_risk';
  if (/at\/above|above|at benchmark|at or above/.test(s)) return 'on_track';
  return null;
}

/** i-Ready relative placement. */
function ireadyLevel(label: string): Risk | null {
  const s = label.toLowerCase();
  if (/mid or above|above grade|on grade|early on/.test(s)) return 'on_track';
  if (/emerging/.test(s)) return 'some_risk';
  if (/(2|3|two|three).*below|or more.*below/.test(s)) return 'high_risk';
  if (/1|one/.test(s) && /below/.test(s)) return 'some_risk';
  return null;
}

/** DIBELS 8 / mCLASS composite levels. */
function dibelsLevel(label: string): Risk | null {
  const s = label.toLowerCase();
  if (/well below/.test(s)) return 'high_risk';
  if (/below/.test(s)) return 'some_risk';
  if (/at|above/.test(s)) return 'on_track';
  return null;
}

/** Generic labels such as "Low Risk", "Some Risk", "High Risk", "At Risk". */
function genericRiskLevel(label: string): Risk | null {
  const s = label.toLowerCase();
  if (/high|strong|urgent|well below/.test(s)) return 'high_risk';
  if (/some|moderate|at risk|below|weak/.test(s)) return 'some_risk';
  if (/low risk|on track|at benchmark|above|minimal/.test(s)) return 'on_track';
  return null;
}

const COMMON: Partial<Record<FieldId, string[]>> = {
  stateId: ['StudentStateID', 'State Student ID', 'Student State ID', 'State ID', 'SSID', 'State Identifier'],
  firstName: ['StudentFirstName', 'Student First Name', 'First Name', 'FirstName'],
  lastName: ['StudentLastName', 'Student Last Name', 'Last Name', 'LastName'],
  birthDate: ['StudentDateOfBirth', 'Student Date of Birth', 'Birth Date', 'Date of Birth', 'DOB', 'BirthDate'],
  grade: ['Grade', 'Student Grade', 'Current Grade', 'Enrolled Grade', 'Assessment Grade', 'Grade Level'],
};

export const SOURCES: Record<SourceId, SourceDef> = {
  map: {
    id: 'map',
    aliases: {
      ...COMMON,
      studentId: ['StudentID', 'Student ID'],
      subject: ['Subject', 'Discipline', 'Course'],
      testDate: ['TestStartDate', 'Test Start Date', 'TestDate'],
      term: ['TermName', 'Term Name', 'Term'],
      scaleScore: ['TestRITScore', 'RIT Score', 'RIT'],
      percentile: ['TestPercentile', 'Achievement Percentile', 'Percentile'],
      vendorLevel: ['AchievementQuintile', 'Achievement Quintile'],
      growth: ['FallToWinterConditionalGrowthPercentile', 'ConditionalGrowthPercentile', 'Conditional Growth Percentile', 'FallToSpringConditionalGrowthPercentile'],
    },
    detect: (h) => (has(h, 'TestRITScore', 'RIT Score') ? 10 : 0) + (has(h, 'TermName') ? 3 : 0) + (has(h, 'TestPercentile') ? 2 : 0),
    // Quintiles are not benchmarks, so MAP levels come from the percentile cuts.
    vendorLevel: () => null,
    domains: (headers) =>
      headers
        .filter((h) => /^Goal\dName$/i.test(h))
        .map((h) => ({ name: h, header: h.replace(/Name$/i, 'RitScore') }))
        .filter((d) => headers.includes(d.header)),
  },
  star: {
    id: 'star',
    aliases: {
      ...COMMON,
      studentId: ['Student ID', 'StudentLocalID', 'Student Local ID', 'Student Identifier', 'StudentIdentifier'],
      subject: ['Assessment Type', 'Activity Type', 'Assessment Name', 'Test Name', 'Subject'],
      testDate: ['Completed Date', 'Activity Completed Date', 'CompletedDate', 'Assessment Date', 'Test Date'],
      term: ['Screening Period Window Name', 'Screening Window Name', 'Screening Window', 'Benchmark Window'],
      scaleScore: ['Unified Scaled Score', 'Scaled Score', 'ScaledScore', 'Scale Score'],
      percentile: ['Percentile Rank', 'PercentileRank', 'PR'],
      vendorLevel: ['District Benchmark Category Name', 'School Benchmark Category Name', 'State Benchmark Category Name', 'Benchmark Category', 'Benchmark Category Name'],
      growth: ['Current SGP', 'Student Growth Percentile (Fall-Winter)', 'Student Growth Percentile (Fall-Spring)', 'SGP'],
    },
    detect: (h) =>
      (has(h, 'Unified Scaled Score', 'Scaled Score', 'ScaledScore') ? 6 : 0) +
      ([...h].some((x) => x.includes('benchmarkcategory')) ? 4 : 0) +
      (has(h, 'Percentile Rank', 'PR') ? 2 : 0),
    vendorLevel: starLevel,
  },
  iready: {
    id: 'iready',
    aliases: {
      ...COMMON,
      studentId: ['Student ID', 'StudentID'],
      subject: ['Subject'],
      testDate: ['Completion Date', 'Completed Date', 'Start Date'],
      term: ['Academic Year', 'Diagnostic Window', 'Baseline Diagnostic (Y/N)'],
      scaleScore: ['Overall Scale Score'],
      percentile: ['Percentile', 'Overall Percentile', 'National Percentile'],
      vendorLevel: ['Overall Relative Placement', 'Overall Placement'],
      growth: ['Percent Progress to Annual Typical Growth (%)', 'Percent Progress to Annual Typical Growth', 'Diagnostic Gain'],
    },
    detect: (h) => (has(h, 'Overall Scale Score') ? 10 : 0) + (has(h, 'Overall Relative Placement', 'Overall Placement') ? 4 : 0),
    vendorLevel: ireadyLevel,
    domains: (headers) =>
      headers
        .filter((h) => / Placement$/i.test(h) && !/^Overall/i.test(h))
        .map((h) => ({ name: h.replace(/ Placement$/i, ''), header: h })),
  },
  mclass: {
    id: 'mclass',
    defaultSubject: 'early_literacy',
    aliases: {
      ...COMMON,
      studentId: ['Student Primary ID', 'Student ID', 'Primary ID', 'Student Local ID'],
      subject: ['Assessment', 'Assessment Name', 'Assessment Edition', 'Subject'],
      testDate: ['Client Date', 'Assessment Date', 'Date Administered', 'Sync Date', 'Test Date'],
      term: ['Benchmark Period', 'Period', 'Assessment Period'],
      scaleScore: ['Composite Score', 'DIBELS Composite Score', 'Composite'],
      percentile: ['Composite National Norm Percentile', 'National Norm Percentile', 'Composite Percentile', 'Percentile'],
      vendorLevel: ['Composite Level', 'Composite Score Level', 'Assessment Measure-Composite Score-Levels', 'Benchmark Status'],
      growth: ['Pathway of Progress', 'Pathway'],
    },
    detect: (h) =>
      (has(h, 'Composite Score', 'DIBELS Composite Score') ? 6 : 0) +
      (has(h, 'Benchmark Period') ? 4 : 0) +
      (has(h, 'Student Primary ID') ? 4 : 0) +
      ([...h].some((x) => x.includes('dibels') || x.includes('mclass')) ? 3 : 0),
    vendorLevel: dibelsLevel,
    domains: (headers) =>
      headers
        .filter((h) => /\((LNF|PSF|NWF|WRF|ORF|Maze)\)|^(LNF|PSF|NWF-CLS|NWF-WRC|WRF|ORF|ORF-Accu|Maze)( Score)?$/i.test(h))
        .map((h) => ({ name: h.replace(/ Score$/i, ''), header: h })),
  },
  amira: {
    id: 'amira',
    defaultSubject: 'reading',
    aliases: {
      ...COMMON,
      studentId: ['Student ID', 'Student SIS ID', 'SIS ID', 'Student Identifier'],
      subject: ['Subject', 'Assessment Language', 'Assessment Type'],
      testDate: ['Assessment Date', 'Benchmark Date', 'Completed Date', 'Test Date', 'Date'],
      term: ['Benchmark Window', 'Assessment Window', 'Window', 'Season'],
      scaleScore: ['ARM Score', 'ARM', 'Amira Reading Mastery', 'Reading Mastery Score'],
      percentile: ['ARM Percentile Rank', 'ARM PR', 'ARM Percentile', 'National Percentile'],
      vendorLevel: ['Benchmark Status', 'Risk Status', 'Risk Level', 'Benchmark Category'],
    },
    detect: (h) => (has(h, 'ARM Score', 'ARM', 'ARM Percentile Rank', 'ARM PR') ? 10 : 0) + (has(h, 'DRI Score', 'DRI', 'MAST Score') ? 4 : 0),
    vendorLevel: genericRiskLevel,
    domains: (headers) =>
      headers.filter((h) => /^(MAST|MAST Score|DRI|DRI Score|DRI Risk|Dyslexia Risk.*|Lexile.*|WCPM|ORF)$/i.test(h)).map((h) => ({ name: h, header: h })),
  },
};

export const ASSESSMENT_FIELDS: FieldId[] = [
  'studentId',
  'stateId',
  'firstName',
  'lastName',
  'birthDate',
  'grade',
  'subject',
  'testDate',
  'term',
  'scaleScore',
  'percentile',
  'vendorLevel',
  'growth',
];

export function detectSource(headers: string[]): { source: SourceId | null; scores: Record<SourceId, number> } {
  const h = new Set(headers.map(normHeader));
  const scores = Object.fromEntries(Object.values(SOURCES).map((s) => [s.id, s.detect(h)])) as Record<SourceId, number>;
  const best = (Object.entries(scores) as [SourceId, number][]).sort((a, b) => b[1] - a[1])[0];
  return { source: best && best[1] >= 6 ? best[0] : null, scores };
}

/** Auto-map each field to the first header that matches one of its aliases; saved choices win. */
export function autoMapping(source: SourceId, headers: string[], saved?: Mapping): Mapping {
  const byNorm = new Map(headers.map((h) => [normHeader(h), h]));
  const out: Mapping = {};
  for (const f of ASSESSMENT_FIELDS) {
    if (saved && f in saved) {
      const s = saved[f];
      if (s === null || (s && headers.includes(s))) {
        out[f] = s;
        continue;
      }
    }
    const hit = (SOURCES[source].aliases[f] ?? []).map((a) => byNorm.get(normHeader(a))).find(Boolean);
    out[f] = hit ?? null;
  }
  return out;
}

/** Percentile cut points used when the vendor gives no benchmark label (district-adjustable later). */
export const PERCENTILE_CUTS = { highRiskBelow: 20, someRiskBelow: 40 };

export function levelFor(source: SourceId, vendorLabel: string | null, percentile: number | null): Risk | null {
  const fromVendor = vendorLabel ? SOURCES[source].vendorLevel?.(vendorLabel) ?? null : null;
  if (fromVendor) return fromVendor;
  if (percentile === null) return null;
  if (percentile < PERCENTILE_CUTS.highRiskBelow) return 'high_risk';
  if (percentile < PERCENTILE_CUTS.someRiskBelow) return 'some_risk';
  return 'on_track';
}
