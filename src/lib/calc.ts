import { fmtCredits, isFail, pointsFor } from "./grades";
import type { Course, Grading, TranscriptData, YearKey } from "./types";
import { YEARS } from "./types";

// GPA = Σ(points × credits) ÷ Σ(credits), over courses with a letter grade
// (F included; P, IP and the Pass/fail type excluded). Everything is integer
// hundredths; rounding is half-up to 2 decimals, once, at the end.

export type GpaResult = {
  /** GPA in hundredths, or null when there are no graded courses ("—"). */
  gpa: number | null;
  /** Σ(points × credits) in hundredths of grade points (61.0 → 6100). */
  gradePoints: number;
  /** Σ(credits) of graded courses, hundredths. */
  gradedCredits: number;
};

export type Totals = {
  unweighted: GpaResult;
  weighted: GpaResult | null; // only when weighting is on
  earned: number; // hundredths
  inProgress: number; // hundredths of IP credits
  projected: number | null; // earned + IP, only when any course is IP
  hasIP: boolean;
  hasPass: boolean;
};

function roundHalfUp(num: number, den: number): number {
  // num, den > 0 integers → round(num / den) half-up, exact.
  return Math.floor((2 * num + den) / (2 * den));
}

export function isGraded(course: Course, grading: Grading): boolean {
  if (course.type === "passfail") return false;
  return pointsFor(grading, course.grade) !== null;
}

/** Weighted-GPA bonuses in hundredths. The one source for the maths and every printed "Weighted:" line. */
export const HONORS_BONUS = 50;
export const AP_BONUS = 100;

export function bonusFor(course: Course, grading: Grading): number {
  if (!grading.weighted) return 0;
  if (isFail(grading, course.grade)) return 0; // no bonus on F
  if (course.type === "honors") return HONORS_BONUS;
  if (course.type === "ap") return AP_BONUS;
  if (course.type === "dual") return grading.dualBonus;
  return 0;
}

/** "Honors +0.5, AP +1.0[, Dual enrollment +0.5]", from the same values bonusFor uses. */
export function weightingRule(grading: Pick<Grading, "dualBonus">): string {
  const parts = [`Honors +${fmtCredits(HONORS_BONUS)}`, `AP +${fmtCredits(AP_BONUS)}`];
  if (grading.dualBonus) parts.push(`Dual enrollment +${fmtCredits(grading.dualBonus)}`);
  return parts.join(", ");
}

export function gpaOf(courses: Course[], grading: Grading, weighted = false): GpaResult {
  let num = 0; // Σ points(hundredths) × credits(hundredths)
  let den = 0; // Σ credits(hundredths)
  for (const c of courses) {
    if (!isGraded(c, grading)) continue;
    const pts = (pointsFor(grading, c.grade) ?? 0) + (weighted ? bonusFor(c, grading) : 0);
    num += pts * c.credits;
    den += c.credits;
  }
  if (den === 0) return { gpa: null, gradePoints: 0, gradedCredits: 0 };
  return { gpa: roundHalfUp(num, den), gradePoints: roundHalfUp(num, 100), gradedCredits: den };
}

/** Credits earned: letter grades other than F, plus P. */
export function earnedCredits(courses: Course[], grading: Grading): number {
  let total = 0;
  for (const c of courses) {
    if (c.grade === "P") total += c.credits;
    else if (c.grade === "IP" || c.grade === "") continue;
    else if (c.type === "passfail")
      continue; // a Pass/fail course is earned only with P
    else if (pointsFor(grading, c.grade) !== null && !isFail(grading, c.grade)) total += c.credits;
  }
  return total;
}

export function totals(courses: Course[], grading: Grading): Totals {
  const earned = earnedCredits(courses, grading);
  const inProgress = courses.filter((c) => c.grade === "IP").reduce((s, c) => s + c.credits, 0);
  const hasIP = courses.some((c) => c.grade === "IP");
  return {
    unweighted: gpaOf(courses, grading, false),
    weighted: grading.weighted ? gpaOf(courses, grading, true) : null,
    earned,
    inProgress,
    projected: hasIP ? earned + inProgress : null,
    hasIP,
    hasPass: courses.some((c) => c.grade === "P"),
  };
}

export function coursesByYear(courses: Course[]): Record<YearKey, Course[]> {
  const out = { "9": [], "10": [], "11": [], "12": [] } as Record<YearKey, Course[]>;
  for (const c of courses) out[c.year].push(c);
  return out;
}

export function yearTotals(data: TranscriptData): Record<YearKey, Totals> {
  const by = coursesByYear(data.courses);
  const out = {} as Record<YearKey, Totals>;
  for (const y of YEARS) out[y] = totals(by[y], data.grading);
  return out;
}

// ── School years ─────────────────────────────────────────────────────────────
// The school year ends in the graduation year: June 2026 → 12th = 2025–26.

export function schoolYear(year: YearKey, gradYear: number): { start: number; end: number } | null {
  if (!gradYear) return null;
  const offset = 12 - Number(year); // 12th → 0, 9th → 3
  const end = gradYear - offset;
  return { start: end - 1, end };
}

export function schoolYearLabel(year: YearKey, gradYear: number): string {
  const sy = schoolYear(year, gradYear);
  if (!sy) return "";
  return `${sy.start}–${String(sy.end % 100).padStart(2, "0")}`;
}

export const GRADE_NAMES: Record<YearKey, string> = {
  "9": "9th grade",
  "10": "10th grade",
  "11": "11th grade",
  "12": "12th grade",
};
