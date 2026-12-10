import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { describe, expect, test } from "vitest";
import { gpaOf, schoolYearLabel, totals, weightingRule } from "../src/lib/calc";
import { customEntries, fmtCredits, fmtHundredths, gradeOptions, letterForPercent } from "../src/lib/grades";
import { transcriptText } from "../src/lib/layout";
import { buildTranscriptPdf } from "../src/lib/pdf";
import { emptyData, newCourse } from "../src/lib/store";
import type { Course, CourseType, TranscriptData, YearKey } from "../src/lib/types";
import { check, firstName, pdfFilename, possessive } from "../src/lib/validate";
import { assertPages } from "./pages";

const FOOTER = "Parent-issued record · Made with Yearbound (yearbound.org)";
function course(year: YearKey, name: string, grade: string, credits = 100, type: CourseType = "standard", college = ""): Course {
  return { ...newCourse(year, name), grade, credits, type, college };
}

function data(courses: Course[], over: Partial<TranscriptData["student"]> = {}): TranscriptData {
  const d = emptyData();
  d.student = {
    ...d.student,
    legalName: "Ada Example",
    dob: "2008-03-04",
    gradMonth: 6,
    gradYear: 2026,
    parentName: "Jordan Example",
    ...over,
  };
  d.courses = courses;
  return d;
}

const gpa = (g: number | null) => (g === null ? "—" : fmtHundredths(g, 2));
test("GPA example: A 1.0, B 1.0, A 0.5, B 0.5, P 0.5, IP 1.0", () => {
  const d = data([
    course("12", "A1", "A", 100),
    course("12", "B1", "B", 100),
    course("12", "A2", "A", 50),
    course("12", "B2", "B", 50),
    course("12", "P", "P", 50),
    course("12", "IP", "IP", 100),
  ]);
  const t = totals(d.courses, d.grading);
  assert.equal(gpa(t.unweighted.gpa), "3.50");
  assert.equal(t.earned, 350); // 3.5
  assert.equal(t.projected, 450); // 4.5
});

test("Averaging trap: cumulative is from all credits, not the mean of yearly GPAs", () => {
  const d = data([
    course("9", "English 9", "A"),
    course("10", "One", "B"),
    course("10", "Two", "B"),
    course("10", "Three", "B"),
    course("10", "Four", "B"),
  ]);
  assert.equal(gpa(totals(d.courses, d.grading).unweighted.gpa), "3.20");
  const y9 = gpaOf(
    d.courses.filter((c) => c.year === "9"),
    d.grading,
  ).gpa!;
  const y10 = gpaOf(
    d.courses.filter((c) => c.year === "10"),
    d.grading,
  ).gpa!;
  assert.equal((y9 + y10) / 2, 350); // the wrong answer, 3.50, is not what we print
});

test("F counts in GPA but not in earned credits", () => {
  const d = data([course("9", "Algebra I", "A"), course("9", "Biology", "F")]);
  const t = totals(d.courses, d.grading);
  assert.equal(gpa(t.unweighted.gpa), "2.00");
  assert.equal(t.earned, 100);
});

test("Weighted: Honors A + AP B → weighted 4.25, unweighted 3.50, both printed", () => {
  const d = data([course("11", "English 11", "A", 100, "honors"), course("11", "Physics", "B", 100, "ap")]);
  d.grading.weighted = true;
  const t = totals(d.courses, d.grading);
  assert.equal(gpa(t.unweighted.gpa), "3.50");
  assert.equal(gpa(t.weighted!.gpa), "4.25");
  const text = transcriptText(d);
  assert.ok(text.summary.includes("Cumulative GPA (unweighted): 3.50"));
  assert.ok(text.summary.includes("Cumulative GPA (weighted): 4.25"));
  assert.ok(text.summary.includes("Weighted: Honors +0.5, AP +1.0"));
});

test("No bonus on F; Pass/fail type and P/IP stay out of the GPA", () => {
  const d = data([course("11", "A", "F", 100, "ap"), course("11", "B", "A", 100, "standard"), course("11", "PE", "P", 100, "passfail")]);
  d.grading.weighted = true;
  const t = totals(d.courses, d.grading);
  assert.equal(gpa(t.weighted!.gpa), "2.00");
  assert.equal(gpa(t.unweighted.gpa), "2.00");
  assert.equal(t.earned, 200);
});

test("Plus and minus scale: A− = 3.7, B+ = 3.3; rounding half-up at display", () => {
  const d = data([course("9", "x", "A−"), course("9", "y", "B+")]);
  d.grading.scale = "plusminus";
  assert.equal(gpa(totals(d.courses, d.grading).unweighted.gpa), "3.50");
  // 3.7×1 + 3.0×2 = 9.7 / 3 = 3.2333… → 3.23 ; 4×1 + 3.3×1 + 3.7×1 = 11/3 = 3.666… → 3.67
  const d2 = data([course("9", "a", "A"), course("9", "b", "B+"), course("9", "c", "A−")]);
  d2.grading.scale = "plusminus";
  assert.equal(gpa(totals(d2.courses, d2.grading).unweighted.gpa), "3.67");
});

test("No graded courses prints — and never 0.00", () => {
  const d = data([course("12", "English 12", "IP")]);
  assert.equal(totals(d.courses, d.grading).unweighted.gpa, null);
  assert.ok(transcriptText(d).summary.includes("Cumulative GPA (unweighted): —"));
});

test("Graduated + IP is blocked with the handoff wording", () => {
  const d = data([course("12", "English 12", "IP")], { gradStatus: "graduated" });
  const { problems } = check(d, new Date(2026, 6, 1));
  assert.ok(problems.some((p) => p.message === "Change in-progress grades to final grades, or set graduation to projected."));
  const ok = data([course("12", "English 12", "IP")], { gradStatus: "projected" });
  assert.equal(check(ok, new Date(2025, 10, 1)).problems.length, 0);
});

test("School years derive from June 2026 graduation", () => {
  assert.equal(schoolYearLabel("12", 2026), "2025–26");
  assert.equal(schoolYearLabel("11", 2026), "2024–25");
  assert.equal(schoolYearLabel("10", 2026), "2023–24");
  assert.equal(schoolYearLabel("9", 2026), "2022–23");
});

test("Required items: the hint names the first one missing", () => {
  const d = emptyData();
  const { problems } = check(d);
  assert.equal(problems[0].hint, "Add the student’s legal name to make the transcript.");
  assert.ok(problems.some((p) => p.hint === "Add at least one course"));
});

test("Date of birth checks: after 9th-grade start blocks, odd ages are notes", () => {
  const late = data([course("9", "x", "A")], { dob: "2023-01-01" });
  assert.ok(check(late).problems.some((p) => p.field === "dob"));
  const young = data([course("9", "x", "A")], { dob: "2012-01-01" });
  assert.ok(check(young, new Date(2025, 0, 1)).notes.some((n) => n.message === "Check the date of birth."));
});

test("Graduation line wording", () => {
  const p = transcriptText(data([course("9", "x", "A")]));
  assert.deepEqual(p.student[2], ["Projected graduation", "June 2026"]);
  const g = transcriptText(data([course("9", "x", "A")], { gradStatus: "graduated", gradDay: 5 }));
  assert.deepEqual(g.student[2], ["Graduation date", "June 5, 2026"]);
});

test("Filename is Firstname-Lastname-transcript.pdf, ASCII-safe", () => {
  assert.equal(pdfFilename("Ada Example"), "Ada-Example-transcript.pdf");
  assert.equal(pdfFilename("  Zoë  Marie O'Brien "), "Zoe-OBrien-transcript.pdf");
  assert.equal(pdfFilename("José"), "Jose-transcript.pdf");
});
const NAMES = ["English", "Algebra I", "Biology with Lab", "World History", "Spanish I", "Studio Art", "Physical Education"];

test("A 4-year, 28-course transcript fits on one Letter page with real text", async () => {
  const courses: Course[] = [];
  const years: YearKey[] = ["9", "10", "11", "12"];
  years.forEach((y, yi) => {
    NAMES.forEach((n, i) => {
      const dual = y === "11" && i === 0;
      courses.push(
        course(
          y,
          `${n}${i === 0 ? ` ${9 + yi}` : ""}`,
          y === "12" ? "IP" : i % 3 ? "A" : "B",
          i > 4 ? 50 : 100,
          dual ? "dual" : "standard",
          dual ? "Example Community College" : "",
        ),
      );
    });
  });
  const d = data(courses, {
    schoolName: "Example Home Academy",
    address: "12 Example Lane, Springfield",
    email: "ada@example.com",
    phone: "(555) 010-0100",
  });
  courses[0].takenIn = "8";
  d.grading.weighted = true;
  d.grading.dualBonus = 50;
  assert.equal(courses.length, 28);
  assert.equal(check(d, new Date(2025, 10, 1)).problems.length, 0);

  const { layout, bytes } = await buildTranscriptPdf(d);
  assert.equal(layout.overflow, false, "fits on one page");
  assert.ok(layout.bodySize >= 8);
  for (const it of layout.items) {
    if (it.kind !== "text") continue;
    assert.ok(it.y <= 792 && it.y >= 0, `inside the page: ${it.text}`);
    assert.ok(it.x >= 0 && it.x <= 612, `inside the page: ${it.text}`);
  }
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(layout.pages.length, 1);
  assert.ok(!layout.items.some((i) => i.kind === "text" && i.text.startsWith("Page ")), "no page number on a one-page transcript");
  const [page] = pdf.getPages();
  assert.deepEqual([page.getWidth(), page.getHeight()], [612, 792]);

  const all = layout.items.flatMap((i) => (i.kind === "text" ? [i.text] : [])).join("\n");
  for (const banned of [/official/i, /accredited/i, /\bcertified\b/i]) assert.ok(!banned.test(all), `never prints ${banned}`);
  assert.ok(all.includes("(8th grade)"));
  assert.ok(all.includes("¹ Dual enrollment, taken at Example Community College. Grade as reported by the college."));
  assert.ok(all.includes(FOOTER));
  assert.ok(all.includes("I certify that this is a true and accurate record of Ada Example’s high school work."));
});

test("Too much for one page at the 8pt minimum runs to a second page at 9pt ", async () => {
  const courses: Course[] = [];
  for (const y of ["9", "10", "11", "12"] as YearKey[])
    for (let i = 0; i < 16; i++) courses.push(course(y, `A rather long course title number ${i} with extra words`, "A"));
  const { layout, bytes } = await buildTranscriptPdf(data(courses));
  assert.equal(layout.overflow, true);
  assert.equal(layout.bodySize, 9);
  assert.ok(layout.pages.length >= 2);
  await assertPages(layout, bytes, FOOTER, "I certify that this is a true and accurate record");
  const texts = layout.pages.flat().flatMap((i) => (i.kind === "text" ? [i.text] : []));
  for (let i = 0; i < 16; i++)
    assert.equal(
      texts.filter((t) => t.startsWith(`A rather long course title number ${i} `)).length,
      4,
      `course ${i} printed once per year`,
    );
  assert.ok(texts.includes("Academic summary") && texts.includes("Grading key"));
});

test("18 courses a year (audit W3 case) and 60 in one year: pages, repeated year headers, nothing overprinted", async () => {
  for (const [perYear, big] of [
    [18, 18],
    [10, 60],
  ]) {
    const courses: Course[] = [];
    for (const y of ["9", "10", "11", "12"] as YearKey[])
      for (let i = 0; i < (y === "11" ? big : perYear); i++)
        courses.push(
          course(
            y,
            i % 5 ? `Course ${i}` : `Advanced Placement English Literature and Composition ${i}`,
            y === "12" && i % 2 ? "IP" : "A",
            100,
            i === 1 ? "dual" : "standard",
            i === 1 ? "Example Community College" : "",
          ),
        );
    const d = data(courses, { schoolName: "Example Home Academy", address: "12 Example Lane, Springfield" });
    const { layout, bytes } = await buildTranscriptPdf(d);
    await assertPages(layout, bytes, FOOTER, "I certify that this is a true and accurate record");
    const page2 = layout.pages[1].flatMap((i) => (i.kind === "text" ? [i.text] : []));
    assert.ok(page2[0].startsWith("High School Transcript · Ada Example"), "running header on page 2");
    assert.ok(
      page2.some((t) => t.startsWith("11th grade")),
      "the year continuing on page 2 repeats its heading",
    );
    if (big === 60) assert.equal(layout.pages.length, 3);
  }
});

test("Plus/minus key prints the default cutoffs; A+ is off unless added", () => {
  const d = data([course("9", "x", "A−")]);
  d.grading.scale = "plusminus";
  const key = transcriptText(d).key[0].replace(/\u00a0/g, " ");
  assert.ok(key.startsWith("A 93–100 = 4.0 · A− 90–92 = 3.7 · B+ 87–89 = 3.3"));
  assert.ok(key.includes("D− 60–62 = 0.7 · F below 60 = 0.0"));
  assert.ok(!key.includes("A+"));
  assert.ok(!gradeOptions(d.grading, "standard").includes("A+"));
  d.grading.aPlus = true;
  assert.ok(
    transcriptText(d)
      .key[0].replace(/\u00a0/g, " ")
      .startsWith("A+ 97–100 = 4.0 · A 93–96 = 4.0"),
  );
  assert.ok(gradeOptions(d.grading, "standard").includes("A+"));
});

test("Year footers: IP mixed, all IP, and empty years", () => {
  const d = data([
    course("11", "a", "A"),
    course("11", "b", "A"),
    course("11", "c", "B"),
    course("11", "d", "IP"),
    course("12", "e", "IP"),
    course("12", "f", "IP"),
    course("12", "g", "IP"),
    course("12", "h", "IP"),
  ]);
  const years = transcriptText(d).years;
  assert.equal(years[2].footer, "Credits 3.0 · GPA 3.67 · 1.0 in progress");
  assert.equal(years[3].footer, "In progress · 4.0 credits");
  assert.equal(years[0].footer, "");
});

describe("grade scales", () => {
  test("custom scale sorts by cutoff and prints ranges", () => {
    const e = customEntries([
      { id: "1", letter: "B", cutoff: 80, points: 300 },
      { id: "2", letter: " A ", cutoff: 90, points: 400 },
      { id: "3", letter: "", cutoff: 50, points: 100 },
      { id: "4", letter: "F", cutoff: 0, points: 0 },
    ]);
    expect(e.map((x) => [x.letter, x.range])).toEqual([
      ["A", "90–100"],
      ["B", "80–89"],
      ["F", "below 80"],
    ]);
  });

  test("a custom scale with no 0 row has no letter for low percents", () => {
    const e = customEntries([
      { id: "1", letter: "A", cutoff: 90, points: 400 },
      { id: "2", letter: "B", cutoff: 80, points: 300 },
    ]);
    expect(letterForPercent(95, e)).toBe("A");
    expect(letterForPercent(40, e)).toBeNull();
  });

  test("Pass/fail courses offer P, F and IP only", () => {
    expect(gradeOptions(emptyData().grading, "passfail")).toEqual(["P", "F", "IP"]);
  });

  test("number formatting", () => {
    expect(fmtCredits(100)).toBe("1.0");
    expect(fmtCredits(25)).toBe("0.25");
    expect(fmtCredits(175)).toBe("1.75");
    expect(fmtHundredths(350)).toBe("3.50");
    expect(fmtHundredths(Number.NaN)).toBe("—");
  });

  test("weighting rule includes the dual-enrollment bonus when set", () => {
    expect(weightingRule({ dualBonus: 0 })).toBe("Honors +0.5, AP +1.0");
    expect(weightingRule({ dualBonus: 50 })).toBe("Honors +0.5, AP +1.0, Dual enrollment +0.5");
  });
});

describe("validation", () => {
  test("a dual-enrollment course needs a college", () => {
    const d = data([course("11", "ENG 110", "A", 100, "dual")]);
    expect(check(d).problems.map((p) => p.message)).toContain("Add the college name.");
  });

  test("a graduation day the month doesn't have is blocked", () => {
    const d = data([course("9", "x", "A")], { gradStatus: "graduated", gradMonth: 2, gradDay: 30 });
    expect(check(d).problems.some((p) => p.message === "Check the graduation date.")).toBe(true);
  });

  test("projected graduation in the past is a note, not a block", () => {
    const d = data([course("9", "x", "A")], { gradYear: 2024, dob: "2006-03-04" });
    const r = check(d, new Date(2025, 0, 1));
    expect(r.problems).toHaveLength(0);
    expect(r.notes.map((n) => n.field)).toContain("graduation");
  });

  test("names for headings", () => {
    expect(firstName("  Ada  Example ")).toBe("Ada");
    expect(possessive("Ada")).toBe("Ada’s");
    expect(possessive("James")).toBe("James’");
    expect(possessive("")).toBe("Your");
  });
});

describe("PDF", () => {
  test("characters outside the PDF fonts: stand-ins print, the rest are reported", async () => {
    const d = data([course("9", "Algebra I", "A−")], { legalName: "Ada 李 Example" });
    d.grading.scale = "plusminus";
    const { missing } = await buildTranscriptPdf(d);
    expect(missing).toEqual(["李"]);
  });

  test("the blank template has every year and no student data", async () => {
    const { layout } = await buildTranscriptPdf(emptyData(), { blank: true });
    const texts = layout.items.flatMap((i) => (i.kind === "text" ? [i.text] : []));
    for (const y of ["9th grade", "10th grade", "11th grade", "12th grade"]) expect(texts.some((t) => t.startsWith(y))).toBe(true);
    expect(layout.pages).toHaveLength(1);
  });
});
