// One layout engine for the transcript: it places every line of text on a
// US Letter page (612 × 792 pt). The PDF writer and the on-page preview both
// draw from its output, so what the parent sees is what downloads.

import { coursesByYear, GRADE_NAMES, schoolYearLabel, totals, weightingRule, yearTotals } from "./calc";
import { fmtCredits, fmtHundredths, scaleEntries } from "./grades";
import type { Course, TranscriptData, YearKey } from "./types";
import { YEARS } from "./types";
import { monthName } from "./validate";
import { paginate, type FlowDoc, type Repeat } from "./paginate";

export type FontKey = "serif" | "sans" | "sansMedium";
export type Measure = (text: string, font: FontKey, size: number) => number;

export type TextItem = {
  kind: "text";
  x: number; // left edge, pt from the page's left
  y: number; // baseline, pt from the page's top
  text: string;
  font: FontKey;
  size: number;
  color: string;
};
export type LineItem = { kind: "line"; x1: number; y1: number; x2: number; y2: number; width: number; color: string };
export type Item = TextItem | LineItem;

export type Layout = {
  width: number;
  height: number;
  /** Page 1 (kept for callers that draw one page). */
  items: Item[];
  /** Every page; one entry when it fits on one page. */
  pages: Item[][];
  bodySize: number;
  /** True when it doesn't fit on one page even at the 8pt minimum (then it runs to more pages). */
  overflow: boolean;
};

export const PAGE = { width: 612, height: 792 };
const M = { top: 44, side: 44, bottom: 36 };
const COL_GAP = 24;
const INK = "#17221E";
const TEXT2 = "#454E4B";
const TEXT3 = "#6B726F";
const RULE = "#C9CCCB";

const SUPERS = ["¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];
export const footnoteMark = (i: number) => SUPERS[i] ?? `(${i + 1})`;

export type TranscriptText = {
  title: string;
  school: string;
  student: [string, string][];
  contact: [string, string][];
  years: {
    key: YearKey;
    heading: string;
    rows: { course: string; credits: string; grade: string }[];
    footer: string;
  }[];
  summary: string[];
  key: string[];
  footnotes: string[];
  certification: string;
  signer: string;
  footer: string;
};

function fmtDob(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  return `${monthName(+m[2])} ${+m[3]}, ${m[1]}`;
}

/** Printed on the PDF and beside the weighted GPA; lives in calc.ts with the bonuses. */
export { weightingRule };

/** "a full-year course", or "[n] hours" for any hour count (120, 150 or the parent's own). */
export function creditMeaningText(m: TranscriptData["grading"]["creditMeaning"]): string {
  const hours = Number(m);
  return m === "fullyear" || !Number.isFinite(hours) || hours <= 0 ? "a full-year course" : `${hours} hours`;
}

const fmtGpa = (g: number | null) => (g === null ? "—" : fmtHundredths(g, 2));

/** Layout options (the maker leaves the first two off):
 *  omitEmptyYears drops grade years with no courses; gradYearOnly prints the graduation year when no month is set,
 *  and leaves the graduation row out when there's no year either (never a label with no value). */
export type TranscriptOptions = { omitEmptyYears?: boolean; gradYearOnly?: boolean; blank?: boolean };

/** The blank template: every label and table, every box empty, to fill by hand. */
export const BLANK_ROWS = 8;
const FILL = "________";
function blankText(data: TranscriptData): TranscriptText {
  const entries = scaleEntries(data.grading);
  const keyLine = entries
    .map((e) =>
      (e.range ? `${e.letter} ${e.range} = ${fmtCredits(e.points)}` : `${e.letter} = ${fmtCredits(e.points)}`).replace(/ /g, "\u00a0"),
    )
    .join(" · ");
  return {
    title: "High School Transcript",
    school: "",
    student: [
      ["Student", ""],
      ["Date of birth", ""],
      ["Graduation", ""],
    ],
    contact: [
      ["School", ""],
      ["Address", ""],
      ["Email", ""],
      ["Phone", ""],
    ],
    years: YEARS.map((y) => ({
      key: y,
      heading: `${GRADE_NAMES[y]} · School year ${FILL}`,
      rows: Array.from({ length: BLANK_ROWS }, () => ({ course: "", credits: "", grade: "" })),
      footer: `Credits ${FILL} · GPA ${FILL}`,
    })),
    summary: [`Cumulative GPA (unweighted): ${FILL}`, `Credits earned: ${FILL}`],
    key: [keyLine, `1 credit = ${FILL}${FILL}`],
    footnotes: [],
    certification: `I certify that this is a true and accurate record of ${FILL}${FILL}’s high school work.`,
    signer: "Parent and administrator",
    footer: "Parent-issued record · Made with Yearbound (yearbound.org)",
  };
}

/** Every string that prints, in reading order. Pure, so it's easy to test. */
export function transcriptText(data: TranscriptData, opts: TranscriptOptions = {}): TranscriptText {
  if (opts.blank) return blankText(data);
  const { student: s, grading } = data;
  const all = totals(data.courses, grading);
  const perYear = yearTotals(data);
  const by = coursesByYear(data.courses);

  // Dual-enrollment footnotes: one per college, numbered in reading order.
  const colleges: string[] = [];
  for (const y of YEARS)
    for (const c of by[y])
      if (c.type === "dual") {
        const name = c.college.trim();
        if (!colleges.includes(name)) colleges.push(name);
      }
  const markFor = (c: Course) => (c.type === "dual" ? footnoteMark(colleges.indexOf(c.college.trim())) : "");

  let gradLine: [string, string] = ["Graduation", ""];
  if (s.gradMonth && s.gradYear) {
    if (s.gradStatus === "projected") gradLine = ["Projected graduation", `${monthName(s.gradMonth)} ${s.gradYear}`];
    else
      gradLine = [
        "Graduation date",
        s.gradDay ? `${monthName(s.gradMonth)} ${s.gradDay}, ${s.gradYear}` : `${monthName(s.gradMonth)} ${s.gradYear}`,
      ];
  }

  if (opts.gradYearOnly && !gradLine[1] && s.gradYear)
    gradLine = [s.gradStatus === "projected" ? "Projected graduation" : "Graduation", String(s.gradYear)];
  const studentRows: [string, string][] = [["Student", s.legalName.trim()], ["Date of birth", fmtDob(s.dob)], gradLine].filter(
    ([, v]) => !opts.gradYearOnly || v,
  ) as [string, string][];
  const contact: [string, string][] = [];
  if (s.address.trim()) contact.push(["Address", s.address.trim()]);
  if (s.email.trim()) contact.push(["Email", s.email.trim()]);
  if (s.phone.trim()) contact.push(["Phone", s.phone.trim()]);

  const years = YEARS.filter((y) => !opts.omitEmptyYears || by[y].length > 0).map((y) => {
    const t = perYear[y];
    // "Credits 3.0 · GPA 3.67 · 1.0 in progress"; an all-IP year reads
    // "In progress · 4.0 credits"; never "Credits 0.0" for a year still in progress. No courses: no footer.
    const allIP = by[y].length > 0 && by[y].every((c) => c.grade === "IP");
    let footer = "";
    if (allIP) footer = `In progress · ${fmtCredits(t.inProgress)} credits`;
    else if (by[y].length) {
      footer = `Credits ${fmtCredits(t.earned)} · GPA ${fmtGpa(t.unweighted.gpa)}`;
      if (t.hasIP) footer += ` · ${fmtCredits(t.inProgress)} in progress`;
    }
    return {
      key: y,
      heading: `${GRADE_NAMES[y]} · ${schoolYearLabel(y, s.gradYear)}`,
      rows: by[y].map((c) => ({
        course: `${c.name.trim()}${markFor(c)}${c.year === "9" && c.takenIn ? ` (${c.takenIn}th grade)` : ""}`,
        credits: fmtCredits(c.credits),
        grade: c.grade,
      })),
      footer,
    };
  });

  const summary: string[] = [`Cumulative GPA (unweighted): ${fmtGpa(all.unweighted.gpa)}`];
  if (all.weighted) {
    summary.push(`Cumulative GPA (weighted): ${fmtGpa(all.weighted.gpa)}`);
    summary.push(`Weighted: ${weightingRule(grading)}`);
  }
  summary.push(
    all.projected !== null
      ? `Credits earned: ${fmtCredits(all.earned)} · Projected: ${fmtCredits(all.projected)}`
      : `Credits earned: ${fmtCredits(all.earned)}`,
  );
  if (all.hasIP) summary.push("GPA to date; in-progress courses not included");

  const entries = scaleEntries(grading);
  const keyLine = entries
    .map((e) =>
      (e.range ? `${e.letter} ${e.range} = ${fmtCredits(e.points)}` : `${e.letter} = ${fmtCredits(e.points)}`).replace(/ /g, "\u00a0"),
    )
    .join(" · ");
  const key = [keyLine];
  if (all.hasPass) key.push("P = Pass, not counted in GPA");
  if (all.hasIP) key.push("IP = In progress");
  key.push(`1 credit = ${creditMeaningText(grading.creditMeaning)}`);

  const footnotes = colleges.map(
    (name, i) =>
      name
        ? `${footnoteMark(i)} Dual enrollment, taken at ${name}. Grade as reported by the college.`
        : `${footnoteMark(i)} Dual enrollment. Grade as reported by the college.`, // never "taken at ."
  );

  const title = s.parentTitle.trim();
  return {
    title: "High School Transcript",
    school: s.schoolName.trim(),
    student: studentRows,
    contact,
    years,
    summary,
    key,
    footnotes,
    certification: `I certify that this is a true and accurate record of ${s.legalName.trim()}’s high school work.`,
    signer: title ? `${s.parentName.trim()}, ${title}` : s.parentName.trim(),
    footer: "Parent-issued record · Made with Yearbound (yearbound.org)",
  };
}

// ── Placement ───────────────────────────────────────────────────────────────

function wrap(text: string, font: FontKey, size: number, maxWidth: number, measure: Measure): string[] {
  if (!text) return [""];
  const words = text.split(/ +/); // NBSP keeps "A 90–100 = 4.0" together
  const lines: string[] = [];
  let line = "";
  const push = (w: string) => {
    // Hard-break a single word that is wider than the column.
    let rest = w;
    while (measure(rest, font, size) > maxWidth && rest.length > 1) {
      let cut = rest.length - 1;
      while (cut > 1 && measure(rest.slice(0, cut), font, size) > maxWidth) cut--;
      const hy = Math.max(rest.lastIndexOf("-", cut - 1), rest.lastIndexOf("‑", cut - 1)); // break after a hyphen if one fits
      if (hy > 0) cut = hy + 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    return rest;
  };
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measure(candidate, font, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = push(word);
    }
  }
  if (line) lines.push(line);
  return lines;
}

type Placed = { items: Item[]; fits: boolean; doc: FlowDoc<Item> };

function place(data: TranscriptData, measure: Measure, b: number, opts: TranscriptOptions = {}): Placed {
  const t = transcriptText(data, opts);
  const items: Item[] = [];
  const W = PAGE.width - M.side * 2;
  const lh = Math.round(b * 1.42 * 100) / 100; // body line height
  const text = (x: number, y: number, str: string, font: FontKey, size: number, color: string) =>
    items.push({ kind: "text", x, y, text: str, font, size, color });
  const right = (xr: number, y: number, str: string, font: FontKey, size: number, color: string) =>
    text(xr - measure(str, font, size), y, str, font, size, color);
  const rule = (x1: number, y: number, x2: number, color = RULE, width = 0.5) =>
    items.push({ kind: "line", x1, y1: y, x2, y2: y, width, color });

  const keeps: [number, number][] = [];
  const repeats: Repeat<Item>[] = [];
  const top = (baseline: number, size = b) => baseline - size * 0.8;

  let y = M.top;

  // 1. Title + school name (nothing when no school name).
  const titleSize = 20;
  y += titleSize * 0.75;
  text(M.side, y, t.title, "serif", titleSize, INK);
  if (t.school) {
    y += b + 6;
    // A long school name wraps.
    wrap(t.school, "sans", b + 1, W, measure).forEach((ln, i) => {
      if (i) y += (b + 1) * 1.3;
      text(M.side, y, ln, "sans", b + 1, TEXT2);
    });
  }
  y += 12;
  rule(M.side, y, M.side + W);

  // 2. Student block: required details left, contact right.
  y += 10 + b;
  const colW = (W - COL_GAP) / 2;
  const keyW = Math.max(...[...t.student, ...t.contact].map(([k]) => measure(k, "sans", b))) + 12;
  const kv = (rows: [string, string][], x: number, startY: number) => {
    let yy = startY;
    for (const [k, v] of rows) {
      const lines = wrap(v, "sans", b, colW - keyW, measure);
      text(x, yy, k, "sans", b, TEXT3);
      lines.forEach((ln, i) => text(x + keyW, yy + i * lh, ln, "sans", b, INK));
      if (opts.blank) rule(x + keyW, yy + 3, x + colW); // a line to write on
      yy += lh * lines.length;
    }
    return yy;
  };
  const leftEnd = kv(t.student, M.side, y);
  const rightEnd = kv(t.contact, M.side + colW + COL_GAP, y);
  y = Math.max(leftEnd, rightEnd) - lh;
  keeps.push([0, y + b * 0.3]);

  // 3. Year blocks in a 2×2 grid.
  const creditsW = measure("Credits", "sansMedium", b) + 6;
  const gradeW = measure("Grade", "sansMedium", b) + 10;
  const hs = b + 2.5;
  const head = (yr: TranscriptText["years"][number], x: number, startY: number) => {
    let yy = startY + hs;
    text(x, yy, yr.heading, "serif", hs, INK);
    yy += 6 + b;
    text(x, yy, "Course", "sansMedium", b, TEXT3);
    right(x + colW - gradeW, yy, "Credits", "sansMedium", b, TEXT3);
    right(x + colW, yy, "Grade", "sansMedium", b, TEXT3);
    yy += 4;
    rule(x, yy, x + colW);
    return yy + lh;
  };
  const block = (yr: TranscriptText["years"][number], x: number, startY: number) => {
    let yy = head(yr, x, startY);
    const courseW = colW - creditsW - gradeW - 6;
    const rowTops: number[] = [];
    yr.rows.forEach((row, ri) => {
      const lines = wrap(row.course, "sans", b, courseW, measure);
      lines.forEach((ln, i) => text(x, yy + i * lh, ln, "sans", b, INK));
      right(x + colW - gradeW, yy, row.credits, "sans", b, INK);
      right(x + colW, yy, row.grade, "sans", b, INK);
      if (opts.blank && ri < yr.rows.length - 1) rule(x, yy + 4, x + colW, "#E3E5E4"); // a row to write on (the block's own rule closes the last)
      rowTops.push(top(yy));
      keeps.push([top(yy), yy + lh * (lines.length - 1) + b * 0.3]); // a wrapped title stays together
      yy += lh * lines.length;
    });
    const firstRowEnd = rowTops.length > 1 ? rowTops[1] - 1 : yy;
    keeps.push([startY, firstRowEnd]); // heading + column header + first row
    yy += 4 - lh + b * 0.3;
    rule(x, yy, x + colW);
    yy += 4 + b;
    if (yr.footer) text(x, yy, yr.footer, "sansMedium", b, TEXT2);
    keeps.push([rowTops.length ? rowTops[rowTops.length - 1] : startY, yy + b * 0.3]); // last row + footer
    // On a page after a break inside this block: the heading and column header again.
    const first = startY + hs + 6 + b + 4 + lh;
    repeats.push({
      y0: top(first),
      y1: yy,
      height: hs + 6 + b + 4 + lh - b * 0.8,
      draw: (t) => {
        const at = items.length;
        head(yr, x, t);
        return items.splice(at);
      },
    });
    return yy;
  };
  y += 22;
  for (let i = 0; i < t.years.length; i += 2) {
    const a = block(t.years[i], M.side, y);
    const c = t.years[i + 1] ? block(t.years[i + 1], M.side + colW + COL_GAP, y) : a;
    y = Math.max(a, c) + 18;
  }

  // 4–5. Academic summary | Grading key.
  y -= 4;
  rule(M.side, y, M.side + W);
  const section = (heading: string, lines: string[], x: number, startY: number) => {
    let yy = startY + b + 2.5 + 10;
    text(x, yy, heading, "serif", b + 2.5, INK);
    yy += 6 + b;
    for (const l of lines) {
      for (const ln of wrap(l, "sans", b, colW, measure)) {
        text(x, yy, ln, "sans", b, TEXT2);
        yy += lh;
      }
    }
    keeps.push([startY, yy - lh + b * 0.3]);
    return yy - lh;
  };
  const s1 = section("Academic summary", t.summary, M.side, y);
  const s2 = section("Grading key", t.key, M.side + colW + COL_GAP, y);
  y = Math.max(s1, s2);

  // 6. Footnotes.
  if (t.footnotes.length) {
    y += 10;
    for (const f of t.footnotes) {
      const from = y + lh - b * 0.8;
      for (const ln of wrap(f, "sans", b, W, measure)) {
        y += lh;
        text(M.side, y, ln, "sans", b, TEXT2);
      }
      keeps.push([from, y + b * 0.3]);
    }
  }
  const flowEnd = y;

  // 7–8. Certification and footer, pinned to the bottom of the page.
  const bottom: Item[] = [];
  const fs = 7;
  let by = PAGE.height - M.bottom;
  bottom.push({ kind: "text", x: M.side, y: by, text: t.footer, font: "sans", size: fs, color: TEXT3 });
  // Signature line + signer, with the date on the right. A long signer line wraps under the line,
  // and the block grows upward so it never reaches the footer.
  const dateText = "Date: ________________";
  const dateW = measure(dateText, "sans", b);
  const signerLines = wrap(t.signer, "sans", b, W - dateW - 32, measure);
  by -= 22 + (signerLines.length - 1) * lh;
  signerLines.forEach((ln, i) => bottom.push({ kind: "text", x: M.side, y: by + i * lh, text: ln, font: "sans", size: b, color: TEXT2 }));
  const sigY = by - b - 4;
  bottom.push({ kind: "line", x1: M.side, y1: sigY, x2: M.side + W - dateW - 32, y2: sigY, width: 0.75, color: INK });
  bottom.push({ kind: "text", x: M.side + W - dateW, y: sigY, text: dateText, font: "sans", size: b, color: INK });
  let cy = sigY - 30;
  const certLines = wrap(t.certification, "sans", b, W, measure);
  for (let i = certLines.length - 1; i >= 0; i--) {
    bottom.push({ kind: "text", x: M.side, y: cy, text: certLines[i], font: "sans", size: b, color: INK });
    cy -= lh;
  }
  const certTop = cy + lh - b - 12;
  bottom.push({ kind: "line", x1: M.side, y1: certTop, x2: M.side + W, y2: certTop, width: 0.5, color: RULE });

  const flow = [...items];
  items.push(...bottom);
  const footerItem = bottom[0];
  const name = data.student.legalName.trim();
  const doc: FlowDoc<Item> = {
    flow,
    keeps,
    repeats,
    bottom: bottom.slice(1),
    bottomTop: certTop,
    limit: PAGE.height - M.bottom - fs - 16,
    contTop: M.top + b + 24,
    footer: (i, n) => {
      const label = `Page ${i + 1} of ${n}`;
      return [
        footerItem,
        {
          kind: "text",
          x: M.side + W - measure(label, "sans", fs),
          y: PAGE.height - M.bottom,
          text: label,
          font: "sans",
          size: fs,
          color: TEXT3,
        },
      ];
    },
    header: () => [
      { kind: "text", x: M.side, y: M.top + b, text: name ? `${t.title} · ${name}` : t.title, font: "sans", size: b, color: TEXT3 },
      { kind: "line", x1: M.side, y1: M.top + b + 8, x2: M.side + W, y2: M.top + b + 8, width: 0.5, color: RULE },
    ],
  };
  return { items, fits: flowEnd + 16 <= certTop, doc };
}

/** Lay out the page, shrinking body text from 9pt down to 8pt to fit; beyond that, more pages at 9pt. */
export function layoutTranscript(data: TranscriptData, measure: Measure, opts: TranscriptOptions = {}): Layout {
  for (const b of [9, 8.5, 8]) {
    const { items, fits } = place(data, measure, b, opts);
    if (fits) return { ...PAGE, items, pages: [items], bodySize: b, overflow: false };
  }
  const pages = paginate(place(data, measure, 9, opts).doc);
  return { ...PAGE, items: pages[0], pages, bodySize: 9, overflow: true };
}
