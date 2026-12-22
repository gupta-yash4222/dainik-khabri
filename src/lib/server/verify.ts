import { unsupportedNumbers } from "../facts";
import type { CheckedClaim, Verdict, VerifyResult } from "../types";

export interface VerifyReply {
  claims: CheckedClaim[];
  suggestion: string | null;
}

/**
 * Turns the AI's claim-by-claim check into a verdict. The verdict is computed here, not by the AI,
 * and is never "pass" unless the AI found factual claims and every one is supported, and every
 * number in the post (checked without AI) appears in the reference text.
 */
export function buildVerifyResult(
  post: string,
  reply: VerifyReply,
  against: VerifyResult["against"],
  referenceText: string | null,
): VerifyResult {
  const numbers = referenceText === null ? [] : unsupportedNumbers(post, referenceText);
  const facts = reply.claims.filter((claim) => claim.status !== "opinion");
  let verdict: Verdict = "pass";
  if (reply.claims.some((claim) => claim.status === "contradicted")) verdict = "fail";
  else if (facts.length === 0 || facts.some((claim) => claim.status === "missing") || numbers.length > 0) {
    verdict = "check";
  }
  const suggestion = reply.suggestion?.trim();
  return {
    verdict,
    against,
    claims: reply.claims,
    unsupportedNumbers: numbers,
    suggestion: verdict !== "pass" && suggestion && suggestion !== post.trim() ? suggestion : null,
  };
}
