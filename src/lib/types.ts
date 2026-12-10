// Data model for the transcript maker: Student, Courses and Grading.
// Nothing here is ever sent to a server.

export type YearKey = "9" | "10" | "11" | "12";
export const YEARS: YearKey[] = ["9", "10", "11", "12"];

export type CourseType = "standard" | "honors" | "ap" | "dual" | "passfail";
export type TakenIn = "" | "7" | "8"; // early high-school credit, 9th-grade block only

export type Course = {
  id: string;
  year: YearKey;
  name: string;
  /** Credits in hundredths (25 = 0.25, 100 = 1.0, 200 = 2.0). */
  credits: number;
  /** Letter from the active scale, "P", "IP", or "" (not picked yet). */
  grade: string;
  type: CourseType;
  college: string; // dual enrollment only
  takenIn: TakenIn;
};

export type GraduationStatus = "projected" | "graduated";

export type Student = {
  legalName: string;
  dob: string; // YYYY-MM-DD
  gradMonth: number; // 1–12, 0 = not set
  gradYear: number; // 0 = not set
  gradDay: number; // 0 = not entered
  gradStatus: GraduationStatus;
  parentName: string;
  parentTitle: string;
  schoolName: string;
  address: string;
  email: string;
  phone: string;
};

export type ScaleKind = "standard" | "plusminus" | "custom";

export type CustomGrade = {
  id: string;
  letter: string;
  /** Lowest percentage for this letter (e.g. 90). */
  cutoff: number;
  /** Grade points in hundredths (400 = 4.0). */
  points: number;
};

/** "fullyear", or the hours in one credit ("120", "150", or the parent's own number). */
export type CreditMeaning = "fullyear" | `${number}`;

export type Grading = {
  scale: ScaleKind;
  custom: CustomGrade[];
  /** Plus and minus only: add A+ (97–100, 4.0). Off by default. */
  aPlus?: boolean;
  weighted: boolean;
  /** Dual-enrollment bonus in hundredths: 0, 50 or 100. */
  dualBonus: 0 | 50 | 100;
  creditMeaning: CreditMeaning;
};

export type TranscriptData = {
  student: Student;
  courses: Course[];
  grading: Grading;
};
