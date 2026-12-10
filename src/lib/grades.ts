import type { CourseType, CustomGrade, Grading, ScaleKind } from "./types";

// All points are integers in hundredths (400 = 4.0) so the GPA maths never
// touches floating point.

/** cutoff: the lowest whole percent for the letter (0 = everything below the next letter up). Read this, never
 *  the printed range text. */
export type ScaleEntry = { letter: string; points: number; range?: string; cutoff: number };
export type GradingScale = Pick<Grading, "scale" | "custom" | "aPlus">;

export const STANDARD: ScaleEntry[] = [
  { letter: "A", points: 400, range: "90–100", cutoff: 90 },
  { letter: "B", points: 300, range: "80–89", cutoff: 80 },
  { letter: "C", points: 200, range: "70–79", cutoff: 70 },
  { letter: "D", points: 100, range: "60–69", cutoff: 60 },
  { letter: "F", points: 0, range: "below 60", cutoff: 0 },
];

// Default plus/minus cutoffs (a common split, not a standard).
// A+ is off by default; when a parent adds it, it's 97–100 and still 4.0.
export const PLUS_MINUS: ScaleEntry[] = [
  { letter: "A", points: 400, range: "93–100", cutoff: 93 },
  { letter: "A−", points: 370, range: "90–92", cutoff: 90 },
  { letter: "B+", points: 330, range: "87–89", cutoff: 87 },
  { letter: "B", points: 300, range: "83–86", cutoff: 83 },
  { letter: "B−", points: 270, range: "80–82", cutoff: 80 },
  { letter: "C+", points: 230, range: "77–79", cutoff: 77 },
  { letter: "C", points: 200, range: "73–76", cutoff: 73 },
  { letter: "C−", points: 170, range: "70–72", cutoff: 70 },
  { letter: "D+", points: 130, range: "67–69", cutoff: 67 },
  { letter: "D", points: 100, range: "63–66", cutoff: 63 },
  { letter: "D−", points: 70, range: "60–62", cutoff: 60 },
  { letter: "F", points: 0, range: "below 60", cutoff: 0 },
];

const PLUS_MINUS_WITH_A_PLUS: ScaleEntry[] = [
  { letter: "A+", points: 400, range: "97–100", cutoff: 97 },
  { letter: "A", points: 400, range: "93–96", cutoff: 93 },
  ...PLUS_MINUS.slice(1),
];

export const DEFAULT_CUSTOM: Omit<CustomGrade, "id">[] = [
  { letter: "A", cutoff: 90, points: 400 },
  { letter: "B", cutoff: 80, points: 300 },
  { letter: "C", cutoff: 70, points: 200 },
  { letter: "D", cutoff: 60, points: 100 },
  { letter: "F", cutoff: 0, points: 0 },
];

/** P (pass) and IP (in progress) carry no points. */
export const NON_POINT = ["P", "IP"] as const;

export function scaleEntries(grading: GradingScale): ScaleEntry[] {
  if (grading.scale === "standard") return STANDARD;
  if (grading.scale === "plusminus") return grading.aPlus ? PLUS_MINUS_WITH_A_PLUS : PLUS_MINUS;
  return customEntries(grading.custom);
}

/** Custom scale, sorted by cutoff high → low, with printed ranges. */
export function customEntries(custom: CustomGrade[]): ScaleEntry[] {
  const valid = custom
    .filter((g) => g.letter.trim() !== "")
    .map((g) => ({ ...g, letter: g.letter.trim() }))
    .sort((a, b) => b.cutoff - a.cutoff);
  return valid.map((g, i) => {
    const upper = i === 0 ? 100 : valid[i - 1].cutoff - 1;
    let range: string;
    if (g.cutoff <= 0) range = i === 0 ? "0–100" : `below ${valid[i - 1].cutoff}`;
    else range = upper <= g.cutoff ? `${g.cutoff}` : `${g.cutoff}–${upper}`;
    return { letter: g.letter, points: g.points, range, cutoff: Math.max(0, g.cutoff) };
  });
}

/** Whole percent (0–100) → the scale's letter, or null when no letter covers it (a custom scale with no 0 row:
 *  40% on A 90 / B 80 / C 70 has no grade, never "C"). Entries are sorted high → low. */
export function letterForPercent(percent: number, entries: ScaleEntry[]): string | null {
  for (const e of entries) if (percent >= e.cutoff) return e.letter;
  return null;
}

/** True when every percent 0–100 has a letter (the lowest letter's cutoff is 0). */
export const coversZero = (entries: ScaleEntry[]) => entries.length > 0 && entries[entries.length - 1].cutoff <= 0;

/** Letters a parent can pick for a course of this type. */
export function gradeOptions(grading: GradingScale, type: CourseType): string[] {
  if (type === "passfail") return ["P", "F", "IP"];
  return [...scaleEntries(grading).map((e) => e.letter), "P", "IP"];
}

/** Points in hundredths for a letter grade, or null when it has none. */
export function pointsFor(grading: GradingScale, grade: string): number | null {
  if (grade === "P" || grade === "IP" || grade === "") return null;
  const entry = scaleEntries(grading).find((e) => e.letter === grade);
  return entry ? entry.points : null;
}

/** True when the letter is the scale's failing grade (zero points). */
export function isFail(grading: GradingScale, grade: string): boolean {
  if (grade === "F") return true;
  const p = pointsFor(grading, grade);
  return p === 0;
}

export function scaleLabel(scale: ScaleKind): string {
  return scale === "standard" ? "Standard" : scale === "plusminus" ? "Plus and minus" : "Custom";
}

/** Format hundredths with fixed decimals, e.g. 350 → "3.50", 100 → "1.0" (digits=1). */
export function fmtHundredths(value: number, digits: 1 | 2 = 2): string {
  if (!Number.isFinite(value)) return "—"; // never "NaN.NaN"
  const neg = value < 0;
  const v = Math.abs(value);
  if (digits === 2) {
    return `${neg ? "-" : ""}${Math.floor(v / 100)}.${String(v % 100).padStart(2, "0")}`;
  }
  // One decimal, half-up (credits are quarter steps: 0.25 → "0.25" is kept below).
  const tenths = Math.floor((v + 5) / 10);
  return `${neg ? "-" : ""}${Math.floor(tenths / 10)}.${tenths % 10}`;
}

/** Credits print as 1.0 / 0.5 / 0.25 / 1.75 (quarters keep two decimals). */
export function fmtCredits(hundredths: number): string {
  if (hundredths % 10 === 0) return fmtHundredths(hundredths, 1);
  return fmtHundredths(hundredths, 2);
}
