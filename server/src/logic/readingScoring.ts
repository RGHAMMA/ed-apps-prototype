import type { QuestionType, ReadingAttemptRequest, ReadingAttemptResult } from '../../../shared/types.js';
import type { Passage } from '../data/passages.js';

const TYPE_LABEL: Record<QuestionType, string> = {
  literal: 'finding stated details',
  inference: 'making inferences',
  vocabulary: 'word meaning in context',
  structure: 'text structure',
};

export function scoreReadingAttempt(
  passage: Passage,
  req: ReadingAttemptRequest,
  date: string,
  previous: ReadingAttemptResult[] = [],
): ReadingAttemptResult {
  const byType = {
    literal: { correct: 0, total: 0 },
    inference: { correct: 0, total: 0 },
    vocabulary: { correct: 0, total: 0 },
    structure: { correct: 0, total: 0 },
  } as ReadingAttemptResult['byType'];
  const answers = new Map(req.answers.map((a) => [a.questionId, a.choice]));
  const review: ReadingAttemptResult['review'] = [];
  for (const q of passage.questions) {
    const choice = answers.get(q.id);
    const correct = choice === q.answer;
    byType[q.type].total++;
    if (correct) byType[q.type].correct++;
    review.push({ questionId: q.id, prompt: q.prompt, type: q.type, correct, answer: q.options[q.answer], explanation: q.explanation });
  }
  const total = passage.questions.length;
  const correctCount = review.filter((r) => r.correct).length;
  const comprehension = total ? Math.round((100 * correctCount) / total) : 0;

  const words = passage.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  // Silent reading efficiency is only valid when the student read the text themselves.
  const seconds = Math.max(1, req.readingSeconds);
  const wpm = req.readAloudUsed ? null : Math.round(words / (seconds / 60));

  const notes: string[] = [];
  const missedTypes = (Object.keys(byType) as QuestionType[]).filter((k) => byType[k].total && byType[k].correct < byType[k].total);
  const strongTypes = (Object.keys(byType) as QuestionType[]).filter((k) => byType[k].total && byType[k].correct === byType[k].total);
  if (missedTypes.length) notes.push(`Missed questions on ${missedTypes.map((t) => TYPE_LABEL[t]).join(', ')}.`);
  if (strongTypes.length) notes.push(`All correct on ${strongTypes.map((t) => TYPE_LABEL[t]).join(', ')}.`);
  if (req.readAloudUsed) notes.push('Used read-aloud, so reading speed is not scored for this text.');
  else if (wpm !== null && wpm > 400) notes.push(`Read time was very short (${wpm} words per minute); the student may have skimmed.`);
  else if (wpm !== null && wpm < 100) notes.push(`Read slowly (${wpm} words per minute). Consider a fluency check.`);
  if (req.wordsLookedUp.length) notes.push(`Looked up: ${req.wordsLookedUp.join(', ')}.`);
  if (byType.literal.correct === byType.literal.total && byType.inference.correct < byType.inference.total)
    notes.push('Pattern fits a comprehension strategy gap: details are there, inferences are not.');
  if (byType.vocabulary.total && byType.vocabulary.correct === 0 && byType.literal.correct < byType.literal.total)
    notes.push('Pattern may point to a vocabulary gap; check with the component diagnostic.');

  // Students see growth in words they care about, never a risk label.
  const prevWpm = [...previous].reverse().find((p) => p.wpm !== null)?.wpm ?? null;
  let studentMessage = `You answered ${correctCount} of ${total} questions correctly.`;
  if (wpm !== null && wpm <= 400) {
    studentMessage += ` You read about ${wpm} words per minute.`;
    if (prevWpm !== null && wpm > prevWpm) studentMessage += ` That's ${wpm - prevWpm} more words per minute than last time.`;
  }

  return {
    passageId: passage.id,
    passageTitle: passage.title,
    date,
    comprehension,
    byType,
    wpm,
    readAloudUsed: req.readAloudUsed,
    wordsLookedUp: req.wordsLookedUp,
    studentMessage,
    teacherNote: notes.join(' '),
    review,
  };
}
