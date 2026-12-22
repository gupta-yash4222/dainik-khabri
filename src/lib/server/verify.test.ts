import { describe, expect, it } from "vitest";
import type { CheckedClaim } from "../types";
import { buildVerifyResult } from "./verify";

const supported: CheckedClaim = { claim: "बैठक चित्रकूट में", status: "supported", explanation: "" };
const opinion: CheckedClaim = { claim: "अच्छी पहल", status: "opinion", explanation: "" };
const REFERENCE = "चित्रकूट में 10वीं कैबिनेट बैठक होगी।";

describe("buildVerifyResult", () => {
  it("passes only when every fact is supported and every number is in the reference", () => {
    const result = buildVerifyResult("चित्रकूट में 10वीं बैठक, अच्छी पहल", { claims: [supported, opinion], suggestion: "x" }, "newspaper+online", REFERENCE);
    expect(result).toMatchObject({ verdict: "pass", unsupportedNumbers: [], suggestion: null });
  });

  it("fails on any contradicted claim and keeps the suggested fix", () => {
    const wrong: CheckedClaim = { claim: "11वीं बैठक", status: "contradicted", explanation: "लेख में 10वीं है" };
    const result = buildVerifyResult("चित्रकूट में 11वीं बैठक", { claims: [supported, wrong], suggestion: "चित्रकूट में 10वीं बैठक" }, "newspaper+online", REFERENCE);
    expect(result.verdict).toBe("fail");
    expect(result.unsupportedNumbers).toEqual(["11"]);
    expect(result.suggestion).toBe("चित्रकूट में 10वीं बैठक");
  });

  it("asks for a check when a number is not in the reference even if the AI saw no problem", () => {
    expect(buildVerifyResult("चित्रकूट में 12 मंत्री", { claims: [supported], suggestion: null }, "newspaper", REFERENCE).verdict).toBe("check");
  });

  it("asks for a check when the AI found no factual claims at all", () => {
    expect(buildVerifyResult("वाह!", { claims: [opinion], suggestion: null }, "newspaper", REFERENCE).verdict).toBe("check");
  });
});
