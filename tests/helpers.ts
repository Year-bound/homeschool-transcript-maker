import { newCourse } from "../src/lib/store";
import type { TranscriptData } from "../src/lib/types";

export function addCourse(d: TranscriptData, name: string): TranscriptData {
  return { ...d, courses: [...d.courses, { ...newCourse("9", name), grade: "A" }] };
}
