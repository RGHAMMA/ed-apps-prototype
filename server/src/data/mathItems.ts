import type { MathBand, MathItemPublic, SkillDef } from '../../../shared/types.js';

// Skill domains by grade band, from the design document.
export const MATH_SKILLS: Record<MathBand, SkillDef[]> = {
  k2: [
    { id: 'counting', name: 'Counting and cardinality', short: 'Counting' },
    { id: 'compare', name: 'Comparing quantities', short: 'Compare' },
    { id: 'numberline', name: 'Number line estimation', short: 'Number line' },
    { id: 'addsub', name: 'Early addition and subtraction', short: 'Add/subtract' },
    { id: 'placevalue100', name: 'Place value to 100', short: 'Place value' },
  ],
  g34: [
    { id: 'facts', name: 'Math fact fluency', short: 'Facts' },
    { id: 'placevalue', name: 'Place value', short: 'Place value' },
    { id: 'multidigit', name: 'Multi-digit operations', short: 'Multi-digit' },
    { id: 'fractions', name: 'Fraction meaning and size', short: 'Fractions' },
    { id: 'wordproblems', name: 'Word problems', short: 'Word problems' },
  ],
  g56: [
    { id: 'fracnumline', name: 'Fractions and decimals on the number line', short: 'Frac. & decimals' },
    { id: 'fracops', name: 'Operations with fractions', short: 'Fraction ops' },
    { id: 'ratio', name: 'Ratio and rate', short: 'Ratio' },
    { id: 'expressions', name: 'Early expressions and algebra readiness', short: 'Expressions' },
  ],
};

export const BAND_LABEL: Record<MathBand, string> = {
  k2: 'Grades K-2',
  g34: 'Grades 3-4',
  g56: 'Grades 5-6',
};

export function bandForGrade(grade: number): MathBand {
  if (grade <= 2) return 'k2';
  if (grade <= 4) return 'g34';
  return 'g56';
}

export interface MathItem extends MathItemPublic {
  band: MathBand;
  answer?: number; // index of the correct option
  target?: number; // numberline target value
  tolerance?: number; // allowed numberline error, as a fraction of the line length
  // option index -> the misconception that answer usually signals, in plain words for teachers
  misconceptions?: Record<number, string>;
  numberlineMisconception?: string;
}

// Wrong answers are written to reveal common errors, so a miss tells the teacher something.
export const MATH_ITEMS: MathItem[] = [
  // ---------- K-2 ----------
  {
    id: 'k2-count-1', band: 'k2', skillId: 'counting', type: 'choice',
    prompt: 'How many dots?', speak: 'How many dots are there?',
    visual: { kind: 'dots', count: 7 }, options: ['6', '7', '8'], answer: 1,
    misconceptions: { 0: 'Skips an object while counting (one-to-one correspondence)', 2: 'Counts an object twice (one-to-one correspondence)' },
  },
  {
    id: 'k2-count-2', band: 'k2', skillId: 'counting', type: 'choice',
    prompt: 'How many dots?', speak: 'How many dots are there?',
    visual: { kind: 'dots', count: 12 }, options: ['10', '12', '21'], answer: 1,
    misconceptions: { 0: 'Stops counting at a familiar number instead of the last object', 2: 'Reverses the digits of teen and twenty numbers' },
  },
  {
    id: 'k2-compare-1', band: 'k2', skillId: 'compare', type: 'choice',
    prompt: 'Which number is bigger?', speak: 'Which number is bigger? 9 or 6?',
    visual: { kind: 'compare', left: 9, right: 6 }, options: ['9', '6'], answer: 0,
    misconceptions: { 1: 'Is not yet sure which of two numbers is greater' },
  },
  {
    id: 'k2-compare-2', band: 'k2', skillId: 'compare', type: 'choice',
    prompt: 'Which number is bigger?', speak: 'Which number is bigger? 41 or 38?',
    visual: { kind: 'compare', left: 38, right: 41 }, options: ['38', '41'], answer: 1,
    misconceptions: { 0: 'Compares the ones digits instead of the tens digits' },
  },
  {
    id: 'k2-nl-1', band: 'k2', skillId: 'numberline', type: 'numberline',
    prompt: 'Tap where 5 goes.', speak: 'Here is a number line from 0 to 10. Tap where 5 goes.',
    numberline: { min: 0, max: 10, labels: ['0', '10'] }, target: 5, tolerance: 0.12,
    numberlineMisconception: 'Does not yet picture numbers as distances on a line',
  },
  {
    id: 'k2-nl-2', band: 'k2', skillId: 'numberline', type: 'numberline',
    prompt: 'Tap where 80 goes.', speak: 'Here is a number line from 0 to 100. Tap where 80 goes.',
    numberline: { min: 0, max: 100, labels: ['0', '100'] }, target: 80, tolerance: 0.12,
    numberlineMisconception: 'Squeezes larger numbers together at the end of the line',
  },
  {
    id: 'k2-add-1', band: 'k2', skillId: 'addsub', type: 'choice',
    prompt: '5 + 3 = ?', speak: 'What is 5 plus 3?',
    options: ['7', '8', '53'], answer: 1,
    misconceptions: { 0: 'Counts on but includes the starting number (counting error)', 2: 'Writes the numbers side by side instead of combining them' },
  },
  {
    id: 'k2-sub-1', band: 'k2', skillId: 'addsub', type: 'choice',
    prompt: '9 − 4 = ?', speak: 'What is 9 minus 4?',
    options: ['5', '13', '6'], answer: 0,
    misconceptions: { 1: 'Adds when the problem asks to subtract', 2: 'Counts back but includes the starting number' },
  },
  {
    id: 'k2-pv-1', band: 'k2', skillId: 'placevalue100', type: 'choice',
    prompt: 'What number is this?', speak: 'There are 4 tens and 6 ones. What number is this?',
    visual: { kind: 'tens', tens: 4, ones: 6 }, options: ['46', '64', '10'], answer: 0,
    misconceptions: { 1: 'Swaps the tens and ones places', 2: 'Adds the digits instead of using place value' },
  },
  {
    id: 'k2-pv-2', band: 'k2', skillId: 'placevalue100', type: 'choice',
    prompt: 'What is 10 more than 37?', speak: 'What is 10 more than 37?',
    options: ['38', '47', '137'], answer: 1,
    misconceptions: { 0: 'Adds one instead of one ten', 2: 'Writes 10 in front of the number instead of adding a ten' },
  },

  // ---------- Grades 3-4 ----------
  {
    id: 'g34-facts-1', band: 'g34', skillId: 'facts', type: 'choice',
    prompt: '7 × 8 = ?', speak: 'What is 7 times 8?',
    options: ['54', '56', '15', '64'], answer: 1,
    misconceptions: { 0: 'Is still retrieving harder multiplication facts (close miss)', 2: 'Adds instead of multiplies', 3: 'Mixes up nearby facts (8 × 8)' },
  },
  {
    id: 'g34-facts-2', band: 'g34', skillId: 'facts', type: 'choice',
    prompt: '42 ÷ 6 = ?', speak: 'What is 42 divided by 6?',
    options: ['6', '7', '36', '8'], answer: 1,
    misconceptions: { 0: 'Is not yet connecting division to known multiplication facts', 2: 'Subtracts instead of divides', 3: 'Is not yet connecting division to known multiplication facts' },
  },
  {
    id: 'g34-pv-1', band: 'g34', skillId: 'placevalue', type: 'choice',
    prompt: 'Which digit is in the hundreds place in 3,482?', speak: 'Which digit is in the hundreds place in the number 3,482?',
    options: ['3', '4', '8', '2'], answer: 1,
    misconceptions: { 0: 'Counts place names from the left instead of the right', 2: 'Confuses hundreds with tens', 3: 'Confuses hundreds with ones' },
  },
  {
    id: 'g34-pv-2', band: 'g34', skillId: 'placevalue', type: 'choice',
    prompt: 'What is 600 + 40 + 5?', speak: 'What is 600 plus 40 plus 5?',
    options: ['645', '6405', '6045', '651'], answer: 0,
    misconceptions: { 1: 'Writes each part side by side instead of using place value', 2: 'Writes each part side by side instead of using place value', 3: 'Adds the digits as if all were ones' },
  },
  {
    id: 'g34-md-1', band: 'g34', skillId: 'multidigit', type: 'choice',
    prompt: '503 − 268 = ?', speak: 'What is 503 minus 268?',
    options: ['365', '235', '245', '335'], answer: 1,
    misconceptions: { 0: 'Subtracts the smaller digit from the larger in each column instead of regrouping', 2: 'Regroups across zero incorrectly', 3: 'Regroups across zero incorrectly' },
  },
  {
    id: 'g34-md-2', band: 'g34', skillId: 'multidigit', type: 'choice',
    prompt: '34 × 6 = ?', speak: 'What is 34 times 6?',
    options: ['184', '204', '1824', '40'], answer: 1,
    misconceptions: { 0: 'Forgets to add the regrouped ten', 2: 'Writes partial products side by side instead of adding them', 3: 'Adds instead of multiplies' },
  },
  {
    id: 'g34-frac-1', band: 'g34', skillId: 'fractions', type: 'choice',
    prompt: 'Which fraction is bigger?', speak: 'Which fraction is bigger, one third or one fifth?',
    options: ['1/3', '1/5', 'They are the same'], answer: 0,
    misconceptions: { 1: 'Thinks a bigger denominator means a bigger fraction (whole-number thinking)', 2: 'Thinks fractions with the same numerator are equal' },
  },
  {
    id: 'g34-frac-2', band: 'g34', skillId: 'fractions', type: 'choice',
    prompt: 'What fraction of the bar is shaded?', speak: 'What fraction of the bar is shaded?',
    visual: { kind: 'fraction', numerator: 3, denominator: 4 }, options: ['3/4', '3/1', '1/4', '4/3'], answer: 0,
    misconceptions: { 1: 'Compares shaded parts to unshaded parts instead of to the whole', 2: 'Names the unshaded part', 3: 'Puts the whole on top of the fraction' },
  },
  {
    id: 'g34-wp-1', band: 'g34', skillId: 'wordproblems', type: 'choice',
    prompt: 'Maya has 24 stickers. She gives 9 to her brother. How many does she have left?',
    speak: 'Maya has 24 stickers. She gives 9 to her brother. How many does she have left?',
    options: ['33', '15', '25', '13'], answer: 1,
    misconceptions: { 0: 'Picks the operation from key numbers instead of the story', 2: 'Makes a regrouping error when subtracting', 3: 'Makes a regrouping error when subtracting' },
  },
  {
    id: 'g34-wp-2', band: 'g34', skillId: 'wordproblems', type: 'choice',
    prompt: 'There are 5 tables. Each table has 4 chairs. How many chairs are there?',
    speak: 'There are 5 tables. Each table has 4 chairs. How many chairs are there?',
    options: ['9', '20', '1', '54'], answer: 1,
    misconceptions: { 0: 'Adds when the story describes equal groups', 2: 'Subtracts the numbers in the story', 3: 'Writes the numbers side by side' },
  },

  // ---------- Grades 5-6 ----------
  {
    id: 'g56-nl-1', band: 'g56', skillId: 'fracnumline', type: 'numberline',
    prompt: 'Tap where 3/4 goes.', speak: 'Here is a number line from 0 to 1. Tap where three fourths goes.',
    numberline: { min: 0, max: 1, labels: ['0', '1'] }, target: 0.75, tolerance: 0.08,
    numberlineMisconception: 'Does not yet see fractions as numbers with a place on the number line',
  },
  {
    id: 'g56-nl-2', band: 'g56', skillId: 'fracnumline', type: 'choice',
    prompt: 'Which is greater: 0.5 or 0.45?', speak: 'Which is greater, five tenths or forty-five hundredths?',
    options: ['0.5', '0.45', 'They are equal'], answer: 0,
    misconceptions: { 1: 'Thinks a decimal with more digits is larger ("longer is larger")', 2: 'Ignores place value after the decimal point' },
  },
  {
    id: 'g56-nl-3', band: 'g56', skillId: 'fracnumline', type: 'numberline',
    prompt: 'Tap where 1.5 goes.', speak: 'Here is a number line from 0 to 2. Tap where one and five tenths goes.',
    numberline: { min: 0, max: 2, labels: ['0', '1', '2'] }, target: 1.5, tolerance: 0.08,
    numberlineMisconception: 'Does not yet place decimals between whole numbers',
  },
  {
    id: 'g56-ops-1', band: 'g56', skillId: 'fracops', type: 'choice',
    prompt: '1/2 + 1/3 = ?', speak: 'What is one half plus one third?',
    options: ['2/5', '5/6', '2/6', '1/6'], answer: 1,
    misconceptions: { 0: 'Adds numerators and denominators straight across', 2: 'Finds a common denominator but does not rename the numerators', 3: 'Multiplies instead of adds' },
  },
  {
    id: 'g56-ops-2', band: 'g56', skillId: 'fracops', type: 'choice',
    prompt: '3/4 × 8 = ?', speak: 'What is three fourths times 8?',
    options: ['24/32', '6', '3/32', '11/4'], answer: 1,
    misconceptions: { 0: 'Multiplies both numerator and denominator by the whole number', 2: 'Multiplies the denominator by the whole number', 3: 'Adds the whole number to the numerator' },
  },
  {
    id: 'g56-ratio-1', band: 'g56', skillId: 'ratio', type: 'choice',
    prompt: 'A recipe uses 3 cups of flour for every 2 cups of sugar. How much flour goes with 6 cups of sugar?',
    speak: 'A recipe uses 3 cups of flour for every 2 cups of sugar. How much flour goes with 6 cups of sugar?',
    options: ['7 cups', '9 cups', '4 cups', '12 cups'], answer: 1,
    misconceptions: { 0: 'Adds the same amount to both quantities instead of scaling (additive reasoning)', 2: 'Scales the wrong quantity', 3: 'Doubles instead of finding the scale factor' },
  },
  {
    id: 'g56-ratio-2', band: 'g56', skillId: 'ratio', type: 'choice',
    prompt: 'A car travels 150 miles in 3 hours. At that rate, how far does it go in 1 hour?',
    speak: 'A car travels 150 miles in 3 hours. At that rate, how far does it go in 1 hour?',
    options: ['50 miles', '147 miles', '450 miles', '153 miles'], answer: 0,
    misconceptions: { 1: 'Subtracts instead of finding a unit rate', 2: 'Multiplies instead of finding a unit rate', 3: 'Adds instead of finding a unit rate' },
  },
  {
    id: 'g56-expr-1', band: 'g56', skillId: 'expressions', type: 'choice',
    prompt: 'What is 3 + 4 × 2?', speak: 'What is 3 plus 4 times 2?',
    options: ['14', '11', '10', '24'], answer: 1,
    misconceptions: { 0: 'Works left to right instead of following order of operations', 2: 'Adds all the numbers', 3: 'Multiplies all the numbers' },
  },
  {
    id: 'g56-expr-2', band: 'g56', skillId: 'expressions', type: 'choice',
    prompt: 'If n + 5 = 12, what is n?', speak: 'If n plus 5 equals 12, what is n?',
    options: ['17', '7', '5', '12'], answer: 1,
    misconceptions: { 0: 'Treats the equals sign as "write the answer" and adds everything', 2: 'Is not yet reading the letter as an unknown number', 3: 'Is not yet reading the letter as an unknown number' },
  },
];

export function itemsForBand(band: MathBand): MathItem[] {
  return MATH_ITEMS.filter((i) => i.band === band);
}

export function toPublic(item: MathItem): MathItemPublic {
  const { id, skillId, type, prompt, speak, visual, options, numberline } = item;
  return { id, skillId, type, prompt, speak, visual, options, numberline };
}

// Misconceptions the synthetic data generator draws from, per skill.
export function misconceptionsForSkill(skillId: string): string[] {
  const set = new Set<string>();
  for (const item of MATH_ITEMS.filter((i) => i.skillId === skillId)) {
    if (item.misconceptions) Object.values(item.misconceptions).forEach((m) => set.add(m));
    if (item.numberlineMisconception) set.add(item.numberlineMisconception);
  }
  return [...set];
}

// Short lesson sequences for intervention groups (15-minute, concrete -> pictorial -> abstract).
export const MATH_LESSONS: Record<string, string[]> = {
  counting: ['Count and move: one touch, one number', 'Counting collections in groups of 5', 'How many? Count on from a known group', 'Dot cards: quick look and count'],
  compare: ['More or less with cube towers', 'Comparing on a number path', 'Tens first: comparing two-digit numbers', 'Greater, less, equal game'],
  numberline: ['Walk the floor number line', 'Halfway and benchmarks (0, 5, 10)', 'Estimate on an empty number line', 'Number line to 100: tens as landmarks'],
  addsub: ['Join and separate stories with counters', 'Count on from the bigger number', 'Making ten with ten-frames', 'Related facts: addition and subtraction'],
  placevalue100: ['Bundle sticks into tens', 'Tens and ones on a place value mat', '10 more, 10 less on the hundred chart', 'Build it, draw it, write it'],
  facts: ['Doubles and near doubles', 'Using 5s and 10s to find 6s, 7s, 8s, 9s', 'Fact families with arrays', 'Division as missing factor'],
  placevalue: ['Base-ten blocks to 1,000', 'Expanded form with place value cards', 'Reading and writing four-digit numbers', 'Rounding on a number line'],
  multidigit: ['Subtraction with base-ten blocks', 'Regrouping across zero', 'Area model for multiplication', 'From area model to partial products'],
  fractions: ['Fair shares with fraction strips', 'Unit fractions: more parts, smaller pieces', 'Comparing fractions with the same numerator', 'Fractions on a number line'],
  wordproblems: ['Act it out, then draw it', 'Bar models for join and separate stories', 'Bar models for equal groups', 'Two-step stories with a plan'],
  fracnumline: ['Fraction strips to number line', 'Decimals as tenths and hundredths', 'Benchmark fractions: 0, 1/2, 1', 'Ordering fractions and decimals'],
  fracops: ['Adding like fractions with strips', 'Why we need common denominators', 'Fraction of a set with counters', 'Multiplying a fraction by a whole number'],
  ratio: ['Ratio tables with real recipes', 'Double number lines', 'Unit rate: how much for one?', 'Scaling up and down'],
  expressions: ['Order of operations with grouped objects', 'The equals sign means "the same as"', 'Balance scales and unknowns', 'Writing expressions from stories'],
};
