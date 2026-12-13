import type { SuggestedGroup } from '../../../shared/types.js';

export interface GroupCandidate {
  id: string;
  // focus id -> score (lower = bigger need)
  scores: Record<string, number>;
}

/**
 * Suggest small groups by shared need.
 * 1. Each student starts in the group for their biggest need (lowest score).
 * 2. Groups smaller than `minSize` are dissolved and their students move to the
 *    open group for their next-biggest need, so teachers do not get a pile of
 *    one-student groups.
 * 3. Groups larger than `maxSize` are split evenly (A, B, ...).
 */
export function suggestGroups(
  candidates: GroupCandidate[],
  focusNames: Record<string, string>,
  maxSize = 5,
  minSize = 3,
): SuggestedGroup[] {
  const ranked = new Map(
    candidates
      .filter((c) => Object.keys(c.scores).length > 0)
      .map((c) => [c.id, Object.entries(c.scores).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))] as const),
  );
  const assignment = new Map<string, string>();
  for (const [id, needs] of ranked) assignment.set(id, needs[0][0]);

  const sizes = () => {
    const m = new Map<string, number>();
    for (const f of assignment.values()) m.set(f, (m.get(f) ?? 0) + 1);
    return m;
  };

  // Dissolve undersized groups, smallest first, while there is somewhere better to go.
  for (let guard = 0; guard < 50; guard++) {
    const size = sizes();
    const small = [...size.entries()].filter(([, n]) => n < minSize).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    if (small.length === 0) break;
    let moved = false;
    for (const [focus] of small) {
      const members = [...assignment.entries()].filter(([, f]) => f === focus).map(([id]) => id);
      const mySize = size.get(focus) ?? 0;
      // Prefer a group that is already big enough; otherwise any larger group.
      const targets = members.map(
        (id) =>
          ranked.get(id)!.find(([f]) => f !== focus && (size.get(f) ?? 0) >= minSize) ??
          ranked.get(id)!.find(([f]) => f !== focus && (size.get(f) ?? 0) > mySize),
      );
      if (targets.every((t) => t)) {
        members.forEach((id, i) => assignment.set(id, targets[i]![0]));
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }

  // Still several tiny groups (common with few flagged students): combine them on
  // the shared need where those students score lowest overall.
  const leftovers = [...sizes().entries()].filter(([, n]) => n < minSize).map(([f]) => f);
  if (leftovers.length > 1) {
    const members = [...assignment.entries()].filter(([, f]) => leftovers.includes(f)).map(([id]) => id);
    const total = (f: string) => members.reduce((t, id) => t + (ranked.get(id)!.find(([ff]) => ff === f)?.[1] ?? 1e6), 0);
    const best = leftovers.reduce((a, b) => (total(b) < total(a) ? b : a));
    for (const id of members) if (ranked.get(id)!.some(([f]) => f === best)) assignment.set(id, best);
  }

  const byFocus = new Map<string, { id: string; score: number }[]>();
  for (const [id, focus] of assignment) {
    if (!byFocus.has(focus)) byFocus.set(focus, []);
    const score = ranked.get(id)!.find(([f]) => f === focus)![1];
    byFocus.get(focus)!.push({ id, score });
  }

  const groups: SuggestedGroup[] = [];
  for (const [focusId, members] of byFocus) {
    members.sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
    const chunks = Math.ceil(members.length / maxSize);
    const size = Math.ceil(members.length / chunks);
    for (let i = 0; i < chunks; i++) {
      const ids = members.slice(i * size, (i + 1) * size).map((m) => m.id);
      const suffix = chunks > 1 ? ` (${String.fromCharCode(65 + i)})` : '';
      groups.push({ focusId, focusName: `${focusNames[focusId] ?? focusId}${suffix}`, studentIds: ids });
    }
  }
  return groups.sort((a, b) => b.studentIds.length - a.studentIds.length || a.focusName.localeCompare(b.focusName));
}
