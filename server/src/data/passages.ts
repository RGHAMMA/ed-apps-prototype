import type { GlossaryEntry, PassagePublic, PassageSummary, QuestionType, ReaderProfileId } from '../../../shared/types.js';

// Original passages written for this prototype: high-interest topics for teens,
// at an accessible reading level, never childish in look or topic.

export interface PassageQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface Passage {
  id: string;
  title: string;
  topic: string;
  blurb: string;
  lexileBand: string;
  paragraphs: string[];
  glossary: GlossaryEntry[];
  questions: PassageQuestion[];
}

export const PASSAGES: Passage[] = [
  {
    id: 'free-throw',
    title: 'The Physics of a Perfect Free Throw',
    topic: 'Sports and science',
    blurb: 'Why the best shooters aim higher than you think.',
    lexileBand: '900L-1000L',
    paragraphs: [
      'Every basketball player has felt it: the gym goes quiet, the ball feels heavy, and the hoop looks smaller than it did in practice. A free throw is the only shot in the game where nobody is guarding you. Yet many professional players make only about three out of four. Scientists who study the shot say the difference between a miss and a swish is mostly physics.',
      'The key idea is the launch angle, the direction the ball leaves your hand. If you shoot the ball on a flat path, it arrives at the rim at a low angle. From the ball\'s point of view, the opening of the hoop looks like a narrow oval, so there is very little room for error. A higher arc makes the ball drop down into the hoop more steeply. Now the opening looks closer to a full circle, and the ball can be a little off target and still go in.',
      'Engineers at one university ran millions of computer simulations of free throws. They found that the best launch angle is about 52 degrees, which is steeper than most players expect. They also found that a little backspin helps. When a spinning ball hits the rim or backboard, the spin slows it down, so it is more likely to bounce softly into the net instead of away from it.',
      'Of course, knowing the physics is not the same as making the shot. Players still need hours of practice so their arms repeat the same motion under pressure. But coaches say that understanding why an arc works helps players trust their form. The next time you watch a game, look at the best shooters. Their shots do not fly at the hoop. They fall into it.',
    ],
    glossary: [
      { word: 'launch angle', definition: 'the direction, measured in degrees, that an object leaves the ground or your hand' },
      { word: 'arc', definition: 'a curved path, like part of a circle' },
      { word: 'simulations', definition: 'computer models that test what would happen in real life', parts: 'simul (like, copy) + ation (the act of)' },
      { word: 'backspin', definition: 'spin that makes the top of a ball turn back toward the shooter', parts: 'back + spin (compound word)' },
      { word: 'professional', definition: 'paid to do something as a job', parts: 'pro (forward) + fess (say) + ion + al' },
    ],
    questions: [
      { id: 'ft-1', type: 'literal', prompt: 'About how often do many professional players make a free throw?', options: ['One out of two shots', 'Three out of four shots', 'Nine out of ten shots', 'Every shot'], answer: 1, explanation: 'Paragraph 1 says many professional players make "only about three out of four."' },
      { id: 'ft-2', type: 'literal', prompt: 'What launch angle did the simulations find works best?', options: ['About 25 degrees', 'About 45 degrees', 'About 52 degrees', 'About 90 degrees'], answer: 2, explanation: 'Paragraph 3 says the best launch angle is about 52 degrees.' },
      { id: 'ft-3', type: 'inference', prompt: 'Why does a higher arc give a shooter more room for error?', options: ['The ball moves faster', 'The hoop looks like a bigger opening when the ball comes down steeply', 'The backboard becomes easier to hit', 'The defender cannot reach the ball'], answer: 1, explanation: 'Paragraph 2 explains that a steep drop makes the opening look "closer to a full circle."' },
      { id: 'ft-4', type: 'vocabulary', prompt: 'In paragraph 3, "simulations" are most like…', options: ['practice games with real players', 'computer tests that model what would happen', 'rules for shooting', 'videos of famous shots'], answer: 1, explanation: 'Engineers "ran millions of computer simulations," so a simulation is a computer model.' },
      { id: 'ft-5', type: 'inference', prompt: 'What does the author suggest players need besides knowing the physics?', options: ['A lighter ball', 'Practice so their motion stays the same under pressure', 'A quieter gym', 'A taller hoop'], answer: 1, explanation: 'Paragraph 4: "Players still need hours of practice so their arms repeat the same motion under pressure."' },
      { id: 'ft-6', type: 'structure', prompt: 'How is paragraph 2 mainly organized?', options: ['A list of famous players', 'A comparison of a flat shot and a high-arc shot', 'A story told in time order', 'A problem with no solution'], answer: 1, explanation: 'Paragraph 2 compares what happens with a flat path and a higher arc.' },
    ],
  },
  {
    id: 'octopus',
    title: 'Nine Brains? The Strange Mind of the Octopus',
    topic: 'Animals and science',
    blurb: 'An animal that can open jars, escape tanks and taste with its arms.',
    lexileBand: '950L-1050L',
    paragraphs: [
      'In an aquarium in New Zealand, workers once came in to find an octopus missing from its tank. Wet tracks led across the floor to a drain that emptied into the ocean. The octopus, named Inky, had squeezed through a small gap at the top of the tank and made its own escape. Stories like this one have made scientists wonder just how smart octopuses really are.',
      'An octopus has about 500 million neurons, the cells that carry signals in the nervous system. That is close to the number in a dog. What makes the octopus unusual is where those neurons are. About two thirds of them are in its eight arms, not its central brain. Each arm has its own cluster of neurons that can react to touch and taste without waiting for orders. Some people describe this as having nine brains, though scientists say it is more like one brain working with eight very independent helpers.',
      'This design lets an octopus do several things at once. One arm can explore a crack in a rock while another tastes a shell and a third holds on to the sea floor. The suckers on each arm have chemical sensors, so an octopus can taste what it touches.',
      'Octopuses also learn quickly. In experiments, they have learned to open screw-top jars to reach food, and some can recognize individual people. Yet most octopuses live only one or two years. Scientists are still trying to understand why an animal with such a short life would evolve such a powerful mind. The octopus reminds us that intelligence can look very different from our own.',
    ],
    glossary: [
      { word: 'neurons', definition: 'cells that carry signals through the brain and body', parts: 'neur (nerve) + on' },
      { word: 'independent', definition: 'able to act without being controlled by something else', parts: 'in (not) + depend (rely on) + ent' },
      { word: 'sensors', definition: 'parts that notice and react to things like touch, light or taste', parts: 'sens (feel) + or (thing that does)' },
      { word: 'evolve', definition: 'to change slowly over many generations', parts: 'e (out) + volve (roll, turn)' },
      { word: 'intelligence', definition: 'the ability to learn, understand and solve problems' },
    ],
    questions: [
      { id: 'oc-1', type: 'literal', prompt: 'Where are most of an octopus\'s neurons?', options: ['In its central brain', 'In its eight arms', 'In its eyes', 'In its suckers only'], answer: 1, explanation: 'Paragraph 2: "About two thirds of them are in its eight arms."' },
      { id: 'oc-2', type: 'literal', prompt: 'How did Inky escape?', options: ['A worker carried it out', 'It squeezed through a gap and went down a drain', 'It opened a jar', 'It broke the glass'], answer: 1, explanation: 'Paragraph 1 describes Inky squeezing through a gap and crossing to a drain.' },
      { id: 'oc-3', type: 'vocabulary', prompt: 'The word "independent" in paragraph 2 means…', options: ['very small', 'able to act on its own', 'easy to see', 'working slowly'], answer: 1, explanation: '"In-" means not and "depend" means rely on, so independent means not relying on something else.' },
      { id: 'oc-4', type: 'inference', prompt: 'Why can an octopus do several things at once?', options: ['It has two hearts', 'Each arm can react without waiting for the central brain', 'It lives in deep water', 'It has a very long life'], answer: 1, explanation: 'Paragraphs 2 and 3 explain that each arm has its own neurons and can act on its own.' },
      { id: 'oc-5', type: 'inference', prompt: 'What puzzle are scientists still trying to solve?', options: ['How octopuses taste with their arms', 'Why an animal that lives only a year or two has such a powerful mind', 'How many arms an octopus has', 'Where Inky went'], answer: 1, explanation: 'Paragraph 4 says scientists want to know why such a short-lived animal evolved such a powerful mind.' },
      { id: 'oc-6', type: 'structure', prompt: 'Why does the author begin with the story of Inky?', options: ['To give directions to an aquarium', 'To grab the reader\'s interest with a real example of octopus intelligence', 'To argue that aquariums should close', 'To compare octopuses and dogs'], answer: 1, explanation: 'The escape story is a hook that introduces the question of how smart octopuses are.' },
    ],
  },
  {
    id: 'first-job',
    title: 'Closing Shift',
    topic: 'Fiction',
    blurb: 'Marcus has one hour to fix a mistake at his first job.',
    lexileBand: '800L-900L',
    paragraphs: [
      'Marcus had worked at Bayside Bikes for exactly eleven days when he realized he had sold the wrong bike. The customer, a woman with a toddler on her hip, had asked for the blue cruiser with the child seat. Marcus had rung up the blue cruiser without the seat, wheeled it to her car and waved goodbye. Now he was staring at the receipt, and his stomach dropped.',
      'The store closed in an hour. Mr. Reyes, the owner, was in the back room fixing a flat tire. Marcus thought about saying nothing. The woman might not notice for days, and by then maybe nobody would remember who had sold it. But he kept picturing her opening the trunk at home, the toddler waiting, and no seat.',
      'He walked to the back room. "I made a mistake," he said, and explained. Mr. Reyes wiped his hands on a rag and was quiet for a moment. Then he picked up the phone. "Her number is on the receipt. You call her. Tell her what happened and that we will install the seat for free tonight if she can come back."',
      'Marcus\'s voice shook on the call, but the woman laughed. "I was about to call you," she said. "I thought I had lost my mind." Twenty minutes later, Marcus was tightening the last bolt on the child seat while the toddler watched. When the store finally closed, Mr. Reyes handed him the keys. "Lock up," he said. "Anyone who fixes his own mistakes can close."',
    ],
    glossary: [
      { word: 'receipt', definition: 'a paper or email that shows what someone bought and paid' },
      { word: 'cruiser', definition: 'a comfortable bike made for easy riding', parts: 'cruise (travel easily) + er (thing that does)' },
      { word: 'install', definition: 'to put something in place so it is ready to use', parts: 'in (in) + stall (place)' },
      { word: 'toddler', definition: 'a young child who is just learning to walk', parts: 'toddle (walk unsteadily) + er' },
    ],
    questions: [
      { id: 'fj-1', type: 'literal', prompt: 'What mistake did Marcus make?', options: ['He charged the wrong price', 'He sold the bike without the child seat', 'He sold a red bike instead of a blue one', 'He forgot to lock the store'], answer: 1, explanation: 'Paragraph 1: he rang up the cruiser "without the seat."' },
      { id: 'fj-2', type: 'inference', prompt: 'Why does Marcus decide to tell Mr. Reyes?', options: ['He is afraid of being caught on camera', 'He keeps imagining how the customer will feel without the seat', 'Mr. Reyes asks him what is wrong', 'The customer calls the store'], answer: 1, explanation: 'Paragraph 2: "he kept picturing her opening the trunk at home… and no seat."' },
      { id: 'fj-3', type: 'inference', prompt: 'Why does Mr. Reyes let Marcus close the store?', options: ['He is too tired to do it himself', 'Marcus showed he could be trusted by fixing his mistake', 'It is Marcus\'s eleventh day', 'The customer asked him to'], answer: 1, explanation: 'Mr. Reyes says, "Anyone who fixes his own mistakes can close," showing new trust.' },
      { id: 'fj-4', type: 'vocabulary', prompt: 'In paragraph 3, "install" most nearly means…', options: ['return', 'put in place', 'pay for', 'take apart'], answer: 1, explanation: 'They will "install the seat," meaning put it on the bike so it is ready to use.' },
      { id: 'fj-5', type: 'literal', prompt: 'How did the customer react to Marcus\'s call?', options: ['She was angry', 'She laughed and was relieved', 'She did not answer', 'She asked for a refund'], answer: 1, explanation: 'Paragraph 4: "the woman laughed. \'I was about to call you.\'"' },
      { id: 'fj-6', type: 'structure', prompt: 'What is the main conflict in the story?', options: ['Marcus versus Mr. Reyes', 'Marcus deciding whether to admit his mistake', 'The customer versus her toddler', 'The store closing early'], answer: 1, explanation: 'The story turns on Marcus choosing between staying quiet and owning up.' },
    ],
  },
];

function wordCount(p: Passage): number {
  return p.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
}

export function passageSummary(p: Passage): PassageSummary {
  return { id: p.id, title: p.title, topic: p.topic, blurb: p.blurb, wordCount: wordCount(p), lexileBand: p.lexileBand };
}

export function passagePublic(p: Passage): PassagePublic {
  return {
    ...passageSummary(p),
    paragraphs: p.paragraphs,
    glossary: p.glossary,
    questions: p.questions.map(({ id, type, prompt, options }) => ({ id, type, prompt, options })),
  };
}

export const READER_PROFILES: Record<ReaderProfileId, { title: string; short: string; plain: string; helps: string; lessons: string[]; measure: string }> = {
  decoding: {
    title: 'Decoding gap',
    short: 'Decoding',
    plain: 'Reads slowly and inaccurately, especially longer words. Needs word-level instruction.',
    helps: 'Provide audio or read key passages aloud; preview 3-5 long words before reading.',
    lessons: ['How English words are built: syllable types', 'Breaking multisyllable words', 'Prefixes that change meaning', 'Suffixes and spelling changes', 'Greek and Latin roots in science words'],
    measure: 'Multisyllable word list (words correct of 40)',
  },
  fluency: {
    title: 'Fluency gap',
    short: 'Fluency',
    plain: 'Reads accurately but slowly, so long texts are tiring. Needs repeated and assisted reading.',
    helps: 'Allow extra time on long readings; offer audio for texts over two pages.',
    lessons: ['Model, practice, record: sports article', 'Phrase-cued reading', 'Partner reading with a timer', 'Reader\'s theater: short scene', 'Record and compare: personal best'],
    measure: 'Oral reading fluency (words correct per minute)',
  },
  vocabulary: {
    title: 'Language and vocabulary gap',
    short: 'Vocabulary',
    plain: 'Reads words well but misses meaning. Needs vocabulary and background knowledge.',
    helps: 'Pre-teach 5 key academic words; give a short background video or image before reading.',
    lessons: ['Academic word families: analyze, analysis, analytic', 'Context clues in science texts', 'Word parts: bio, geo, graph', 'Building background: short video plus discussion', 'Using new words in writing'],
    measure: 'Vocabulary in context (% correct)',
  },
  comprehension: {
    title: 'Comprehension strategy gap',
    short: 'Comprehension',
    plain: 'Word reading and vocabulary are in place. Needs strategies for complex text.',
    helps: 'Give a purpose question before reading; chunk long texts with stop-and-summarize points.',
    lessons: ['Finding the main idea and key details', 'Making inferences with evidence', 'Text structure: compare and contrast', 'Summarizing in 20 words', 'Asking questions while reading'],
    measure: 'Passage comprehension (% correct)',
  },
  on_track: {
    title: 'On track',
    short: 'On track',
    plain: 'Reading skills are on track for grade-level text.',
    helps: 'No extra supports needed.',
    lessons: [],
    measure: '',
  },
};
