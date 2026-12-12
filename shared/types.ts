// Types shared by the server and the client.
// Every student, teacher and school in this prototype is synthetic.

export type Subject = 'math' | 'reading';
export type Risk = 'on_track' | 'some_risk' | 'high_risk';
export type ScreeningWindow = 'fall' | 'winter' | 'spring';
export type MathBand = 'k2' | 'g34' | 'g56';
export type ReaderProfileId = 'decoding' | 'fluency' | 'vocabulary' | 'comprehension' | 'on_track';

export interface SkillDef {
  id: string;
  name: string;
  short: string;
}

export interface TeacherSummary {
  id: string;
  name: string;
  subject: Subject;
  grade: number;
  school: string;
  role: string;
  classes: { id: string; name: string }[];
}

export interface MathScreeningResult {
  window: ScreeningWindow;
  date: string;
  percentCorrect: number;
  risk: Risk;
  skills: Record<string, number>; // skillId -> 0..100
  misconceptions: string[]; // plain-language descriptions
  source: 'synthetic' | 'live';
}

export interface ReadingComponents {
  decoding: number; // % of multisyllable words read correctly
  fluencyWcpm: number; // words correct per minute
  vocabulary: number; // % correct
  comprehension: number; // % correct
}

export interface ReadingScreeningResult {
  window: ScreeningWindow;
  date: string;
  comprehension: number; // % correct
  efficiencyWpm: number | null; // silent reading words per minute; null when read-aloud was used
  risk: Risk;
  source: 'synthetic' | 'live';
}

export interface ProgressPoint {
  week: number;
  date: string;
  score: number;
}

export interface ProgressSeries {
  measure: string; // e.g. "Fact fluency probe (correct in 3 min)"
  baseline: number;
  goal: number;
  goalWeeks: number; // weeks from baseline to goal
  points: ProgressPoint[];
}

export interface ProgressAnalysis {
  goalSlope: number;
  trendSlope: number | null;
  trendIntercept: number | null;
  dataPoints: number;
  status: 'not_enough_data' | 'on_track' | 'not_responding';
}

export interface SessionLog {
  date: string;
  minutes: number;
  presentIds: string[];
}

export interface InterventionGroup {
  id: string;
  teacherId: string;
  classIds: string[];
  name: string;
  focusId: string; // skill id (math) or profile id (reading)
  focusName: string;
  studentIds: string[];
  meets: string;
  lessons: string[];
  nextLessonIndex: number;
  sessions: SessionLog[];
}

export interface StudentRow {
  id: string;
  name: string;
  firstName: string;
  classId: string;
  className: string;
  ell: boolean;
  iep: boolean;
  fallRisk: Risk | null;
  currentRisk: Risk | null;
  winterDone: boolean;
  // math
  skills?: Record<string, number>;
  misconceptions?: string[];
  // reading
  comprehension?: number;
  efficiencyWpm?: number | null;
  profile?: ReaderProfileId;
  groupId: string | null;
  progressStatus: ProgressAnalysis['status'] | null;
}

export interface ActionItem {
  kind: 'screening' | 'groups' | 'flags' | 'deadline' | 'unassigned';
  title: string;
  detail: string;
  cta?: { label: string; to: string };
}

export interface SuggestedGroup {
  focusId: string;
  focusName: string;
  studentIds: string[];
  existingGroupId?: string; // set when the suggestion is to add students to a group that already meets
}

export interface FlaggedStudent {
  studentId: string;
  name: string;
  groupName: string;
  reason: string;
  nextStep: string;
  points: number[];
  goalSlope: number;
  trendSlope: number;
}

export interface Deadline {
  label: string;
  due: string;
  done: number;
  total: number;
}

export interface DashboardData {
  teacher: TeacherSummary;
  subject: Subject;
  today: string;
  window: { id: ScreeningWindow; label: string; opens: string; closes: string };
  focusDefs: SkillDef[]; // skills (math) or reader profiles (reading)
  students: StudentRow[];
  risk: { fall: Record<Risk, number>; current: Record<Risk, number>; movedOutOfHighRisk: number };
  screening: { done: number; total: number; missing: { id: string; name: string }[] };
  groups: InterventionGroup[];
  suggestedGroups: SuggestedGroup[];
  flags: FlaggedStudent[];
  actions: ActionItem[];
  deadlines: Deadline[];
}

export interface StudentDetail {
  id: string;
  name: string;
  firstName: string;
  grade: number;
  school: string;
  className: string;
  subject: Subject;
  ell: boolean;
  iep: boolean;
  accommodations: string[];
  focusDefs: SkillDef[];
  mathScreenings?: MathScreeningResult[];
  readingScreenings?: ReadingScreeningResult[];
  components?: ReadingComponents | null;
  profile?: ReaderProfileId;
  profileText?: { title: string; plain: string; helps: string };
  group: InterventionGroup | null;
  progress: ProgressSeries | null;
  progressAnalysis: ProgressAnalysis | null;
  fidelity: { sessionsHeld: number; sessionsAttended: number; minutes: number } | null;
  nextStep: string;
  parentReportSent: boolean;
  readingAttempts?: ReadingAttemptResult[];
}

export interface FamilyLetter {
  lang: 'en' | 'es';
  subject: string;
  body: string;
}

// ---- Math screener ----

export type MathVisual =
  | { kind: 'dots'; count: number }
  | { kind: 'compare'; left: number; right: number }
  | { kind: 'tens'; tens: number; ones: number }
  | { kind: 'fraction'; numerator: number; denominator: number };

export interface MathItemPublic {
  id: string;
  skillId: string;
  type: 'choice' | 'numberline';
  prompt: string;
  speak: string; // read-aloud text
  visual?: MathVisual;
  options?: string[];
  numberline?: { min: number; max: number; labels: string[] };
}

export interface MathScreenerForm {
  student: { id: string; firstName: string; grade: number };
  band: MathBand;
  bandLabel: string;
  autoReadAloud: boolean;
  showTimer: boolean;
  items: MathItemPublic[];
}

export interface MathResponse {
  itemId: string;
  choice?: number;
  value?: number;
  ms?: number;
}

// ---- Reading tool ----

export interface GlossaryEntry {
  word: string;
  definition: string;
  parts?: string; // e.g. "bio (life) + logy (study of)"
}

export type QuestionType = 'literal' | 'inference' | 'vocabulary' | 'structure';

export interface PassageQuestionPublic {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
}

export interface PassageSummary {
  id: string;
  title: string;
  topic: string;
  blurb: string;
  wordCount: number;
  lexileBand: string;
}

export interface PassagePublic extends PassageSummary {
  paragraphs: string[];
  glossary: GlossaryEntry[];
  questions: PassageQuestionPublic[];
}

export interface ReadingAttemptRequest {
  studentId: string;
  passageId: string;
  readingSeconds: number;
  readAloudUsed: boolean;
  wordsLookedUp: string[];
  answers: { questionId: string; choice: number }[];
}

export interface ReadingAttemptResult {
  passageId: string;
  passageTitle: string;
  date: string;
  comprehension: number;
  byType: Record<QuestionType, { correct: number; total: number }>;
  wpm: number | null; // null when read-aloud was used
  readAloudUsed: boolean;
  wordsLookedUp: string[];
  studentMessage: string;
  teacherNote: string;
  review: { questionId: string; prompt: string; type: QuestionType; correct: boolean; answer: string; explanation: string }[];
}

export interface TextSupportResult {
  wordCount: number;
  sentenceCount: number;
  gradeLevel: number;
  avgSentenceLength: number;
  vocabulary: { word: string; count: number; syllables: number; parts: string | null }[];
  keySentences: string[];
  shortSummary: string;
  questions: { id: string; prompt: string; answer: string; options: string[] }[];
  longSentences: string[];
}
