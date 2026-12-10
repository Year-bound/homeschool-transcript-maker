import { DEFAULT_CUSTOM } from "./grades";
import type { Course, TranscriptData, YearKey } from "./types";

// localStorage only: one versioned key, saved on every change.
export const STORAGE_KEY = "yb.transcript.v1";

let counter = 0;
export function uid(prefix = "c"): string {
  counter += 1;
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function emptyData(): TranscriptData {
  return {
    student: {
      legalName: "",
      dob: "",
      gradMonth: 6,
      gradYear: 0,
      gradDay: 0,
      gradStatus: "projected",
      parentName: "",
      parentTitle: "Parent and administrator",
      schoolName: "",
      address: "",
      email: "",
      phone: "",
    },
    courses: [],
    grading: {
      scale: "standard",
      custom: DEFAULT_CUSTOM.map((g, i) => ({ ...g, id: `g${i}` })), // static ids, so two empty transcripts are equal
      weighted: false,
      dualBonus: 0,
      creditMeaning: "fullyear",
    },
  };
}

export function newCourse(year: YearKey, name = ""): Course {
  return { id: uid(), year, name, credits: 100, grade: "", type: "standard", college: "", takenIn: "" };
}

/** True when the parent has typed anything worth calling "saved". */
export function hasContent(d: TranscriptData): boolean {
  return Boolean(d.student.legalName.trim() || d.courses.length || d.student.parentName.trim());
}

export function load(): TranscriptData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v?: number; data?: TranscriptData };
    if (parsed?.v !== 1 || !parsed.data) return null;
    // Merge onto defaults so a missing field never crashes the page.
    const base = emptyData();
    return {
      student: { ...base.student, ...parsed.data.student },
      courses: Array.isArray(parsed.data.courses) ? parsed.data.courses.map((c) => ({ ...newCourse(c.year), ...c })) : [],
      grading: { ...base.grading, ...parsed.data.grading },
    };
  } catch {
    return null;
  }
}

export function save(data: TranscriptData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, data }));
  } catch {
    /* storage full or blocked: the tool still works for this visit */
  }
}

export function clear(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Quick-add chips per year. */
export const SUGGESTIONS: Record<YearKey, string[]> = {
  "9": ["English 9", "Algebra I", "Biology", "World History", "Spanish I", "Health"],
  "10": ["English 10", "Geometry", "Chemistry", "U.S. History", "Spanish II", "Physical Education"],
  "11": ["English 11", "Algebra II", "Physics", "Government", "Economics", "Pre-Calculus"],
  "12": ["English 12", "Pre-Calculus", "Anatomy & Physiology", "Personal Finance", "Psychology", "Health"],
};
