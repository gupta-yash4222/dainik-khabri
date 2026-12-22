import type { ProofreadChange } from "../types";

/**
 * Keeps the AI's proofreading only if it looks like proofreading: a grammar fix barely changes the
 * length. A much shorter or longer text means the AI rewrote or summarised her post, so her own
 * text is kept instead.
 */
export function acceptCorrection(
  original: string,
  corrected: string,
  changes: ProofreadChange[],
): { corrected: string; changes: ProofreadChange[] } {
  const before = original.trim();
  const after = corrected.trim();
  if (!after || after === before) return { corrected: before, changes: [] };
  const ratio = after.length / before.length;
  if (ratio < 0.8 || ratio > 1.25) return { corrected: before, changes: [] };
  return {
    corrected: after,
    changes: changes.filter((change) => change.from.trim() && change.from.trim() !== change.to.trim()),
  };
}
