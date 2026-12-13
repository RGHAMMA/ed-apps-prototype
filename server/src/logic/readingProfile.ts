import type { ReaderProfileId, ReadingComponents } from '../../../shared/types.js';

// Prototype thresholds for grade 8. The design calls for district-adjustable benchmarks.
export const PROFILE_THRESHOLDS = { decoding: 80, fluencyWcpm: 120, vocabulary: 65, comprehension: 65 };

// Sort a student into the first component that is behind, in the order instruction
// usually has to address them: words, then speed, then meaning, then strategy.
export function readerProfile(c: ReadingComponents): ReaderProfileId {
  if (c.decoding < PROFILE_THRESHOLDS.decoding) return 'decoding';
  if (c.fluencyWcpm < PROFILE_THRESHOLDS.fluencyWcpm) return 'fluency';
  if (c.vocabulary < PROFILE_THRESHOLDS.vocabulary) return 'vocabulary';
  if (c.comprehension < PROFILE_THRESHOLDS.comprehension) return 'comprehension';
  return 'on_track';
}
