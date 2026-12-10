import { isRealDate } from "./dates";
import { gradeOptions } from "./grades";
import type { TranscriptData } from "./types";

export type FieldId =
  | "legalName"
  | "dob"
  | "graduation"
  | "parentName"
  | "courses"
  | "gradStatus"
  | `course-name-${string}`
  | `course-grade-${string}`
  | `course-college-${string}`
  | "custom-scale";

export type Step = "student" | "courses" | "grading";

export type Problem = {
  field: FieldId;
  step: Step;
  /** Inline message next to the field. */
  message: string;
  /** Hint next to the button ("… to make the transcript."). */
  hint: string;
  /** Course id when the problem is on a course row. */
  courseId?: string;
};

export type Note = { field: FieldId; step: Step; message: string };

export type Check = {
  /** Blocking problems, in the order the hint should name them. */
  problems: Problem[];
  /** Yellow notes: shown, never blocking. */
  notes: Note[];
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (m: number) => MONTHS[m - 1] ?? "";

function parseISO(d: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  if (!isRealDate(+m[1], +m[2], +m[3])) return null; // "2008-02-31" is not a date
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

function yearsBetween(a: Date, b: Date): number {
  let years = b.getUTCFullYear() - a.getUTCFullYear();
  const beforeBirthday = b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate());
  if (beforeBirthday) years -= 1;
  return years;
}

/** Graduation as a date: the entered day, or the last day of the month. */
export function graduationDate(data: TranscriptData): Date | null {
  const { gradYear, gradMonth, gradDay } = data.student;
  if (!gradYear || !gradMonth) return null;
  const day = gradDay || new Date(Date.UTC(gradYear, gradMonth, 0)).getUTCDate();
  return new Date(Date.UTC(gradYear, gradMonth - 1, day));
}

/** 9th grade starts in the fall four years before the graduation year (Aug 1). */
export function ninthGradeStart(gradYear: number): Date {
  return new Date(Date.UTC(gradYear - 4, 7, 1));
}

/** `today` is optional so the check can run before the date is known; date-relative notes need it. */
export function check(data: TranscriptData, today?: Date | null): Check {
  const s = data.student;
  const problems: Problem[] = [];
  const notes: Note[] = [];
  const add = (field: FieldId, step: Step, message: string, hint: string, courseId?: string) =>
    problems.push({ field, step, message, hint, courseId });

  // Required, in the order the hint names them.
  if (!s.legalName.trim())
    add("legalName", "student", "Add the student’s legal name.", "Add the student’s legal name to make the transcript.");

  const dob = parseISO(s.dob);
  if (!dob) add("dob", "student", "Add the date of birth.", "Add the date of birth to make the transcript.");

  if (!s.gradMonth || !s.gradYear)
    add("graduation", "student", "Add the graduation month and year.", "Add the graduation month and year to make the transcript.");

  // A stored day the month doesn't have (Feb 29 after the year changed).
  else if (s.gradDay && !isRealDate(s.gradYear, s.gradMonth, s.gradDay))
    add("graduation", "student", "Check the graduation date.", "Check the graduation date to make the transcript.");

  if (!s.parentName.trim())
    add("parentName", "student", "Add the parent or administrator name.", "Add the parent or administrator name to make the transcript.");

  if (data.courses.length === 0) add("courses", "courses", "Add at least one course.", "Add at least one course");

  // Every course needs a title and a grade from the active scale.
  for (const c of data.courses) {
    if (!c.name.trim())
      add(`course-name-${c.id}`, "courses", "Add the course title.", "Add a title to every course to make the transcript.", c.id);
    if (!c.grade || !gradeOptions(data.grading, c.type).includes(c.grade))
      add(
        `course-grade-${c.id}`,
        "courses",
        "Pick a grade.",
        `Pick a grade for ${c.name.trim() || "every course"} to make the transcript.`,
        c.id,
      );
    if (c.type === "dual" && !c.college.trim())
      add(
        `course-college-${c.id}`,
        "courses",
        "Add the college name.",
        `Add the college for ${c.name.trim() || "each dual-enrollment course"} to make the transcript.`,
        c.id,
      );
  }

  if (data.grading.scale === "custom") {
    const letters = data.grading.custom.filter((g) => g.letter.trim());
    if (letters.length === 0)
      add("custom-scale", "grading", "Add at least one grade to your scale.", "Add at least one grade to your custom scale.");
  }

  // IP is allowed only when graduation is projected.
  if (s.gradStatus === "graduated" && data.courses.some((c) => c.grade === "IP"))
    add(
      "gradStatus",
      "student",
      "Change in-progress grades to final grades, or set graduation to projected.",
      "Change in-progress grades to final grades, or set graduation to projected.",
    );

  // Date of birth must be before 9th grade starts (blocking); age checks are notes.
  if (dob && s.gradYear) {
    const start = ninthGradeStart(s.gradYear);
    if (dob >= start) add("dob", "student", "Check the date of birth.", "Check the date of birth to make the transcript.");
    else {
      const grad = graduationDate(data);
      const tooYoung = yearsBetween(dob, start) < 12;
      const tooOld = grad ? yearsBetween(dob, grad) > 21 : false;
      if (tooYoung || tooOld) notes.push({ field: "dob", step: "student", message: "Check the date of birth." });
    }
  }

  // Graduation date vs status: a yellow note, never a block.
  const grad = graduationDate(data);
  if (grad && today) {
    const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    // With no day entered, "has passed" means the whole month has passed.
    if (s.gradStatus === "graduated" && grad.getTime() > todayUTC && (s.gradDay || startOfMonth(grad) > todayUTC))
      notes.push({
        field: "graduation",
        step: "student",
        message: "Graduated is set, but this date is still ahead. Check the date or choose Projected.",
      });
    if (s.gradStatus === "projected" && grad.getTime() < todayUTC)
      notes.push({
        field: "graduation",
        step: "student",
        message: "Projected is set, but this date has passed. Check the date or choose Graduated.",
      });
  }

  return { problems, notes };
}

function startOfMonth(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

/** Firstname-Lastname-transcript.pdf, ASCII-safe. */
export function pdfFilename(legalName: string): string {
  const ascii = legalName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9\s'-]/g, " ")
    .replace(/'/g, "")
    .trim();
  const parts = ascii.split(/\s+/).filter(Boolean);
  const name = parts.length > 1 ? `${parts[0]}-${parts[parts.length - 1]}` : parts[0] || "Student";
  return `${name}-transcript.pdf`;
}

export function firstName(legalName: string): string {
  return legalName.trim().split(/\s+/)[0] ?? "";
}

/** "Ada’s" — possessive for headings. */
export function possessive(name: string): string {
  if (!name) return "Your";
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}
