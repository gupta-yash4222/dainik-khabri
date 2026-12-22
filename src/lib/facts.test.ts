import { describe, expect, it } from "vitest";
import { digitNumbers, unsupportedNumbers } from "./facts";

describe("digitNumbers", () => {
  it("normalises Devanagari digits, Indian digit grouping and ordinals", () => {
    expect(digitNumbers("१२०० लोग, 1,20,000 रुपये, 10वीं बैठक, 4.5 डिग्री")).toEqual(["1200", "120000", "10", "4.5"]);
  });
});

describe("unsupportedNumbers", () => {
  const article = "अधिकतम तापमान नौ डिग्री और न्यूनतम चार डिग्री रहा। दृश्यता 10 से 20 मीटर।";

  it("accepts numbers the reference writes as digits or Hindi words", () => {
    expect(unsupportedNumbers("तापमान 4 डिग्री, दृश्यता १० मीटर, अधिकतम 9", article)).toEqual([]);
  });

  it("reports changed or added numbers once each", () => {
    expect(unsupportedNumbers("तापमान 3 डिग्री, 50 मीटर, फिर 3 डिग्री", article)).toEqual(["3", "50"]);
  });
});
