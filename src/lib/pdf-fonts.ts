// Fonts for the PDF. The repo bundles no font files, so the PDF uses the standard PDF fonts every
// reader has built in: Times (headings) and Helvetica (body). They cover the Windows-1252
// character set (Western European letters, curly quotes, dashes, the middle dot, ¹ ² ³).
// A few characters outside it get a close stand-in (A− prints as A-); anything else (CJK, Arabic,
// Hebrew, Vietnamese tone marks...) prints as "?" and is reported, so the maker can warn first.

import { StandardFonts, type Color, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

export type FontKey = "serif" | "sans" | "sansMedium";

export const STANDARD_FONTS: Record<FontKey, StandardFonts> = {
  serif: StandardFonts.TimesRoman,
  sans: StandardFonts.Helvetica,
  sansMedium: StandardFonts.HelveticaBold,
};

/** Stand-ins for characters the standard fonts lack. */
export const SUBSTITUTES: Record<string, string> = {
  "−": "-", // minus sign (A−, B−)
  "‑": "-", // non-breaking hyphen
  "‐": "-", // hyphen
  "⁴": "(4)",
  "⁵": "(5)",
  "⁶": "(6)",
  "⁷": "(7)",
  "⁸": "(8)",
  "⁹": "(9)",
};

export type Face = { font: PDFFont; set: Set<number> };
export type Faces = Record<FontKey, Face>;
const KEYS: FontKey[] = ["serif", "sans", "sansMedium"];

export async function embedFaces(doc: PDFDocument): Promise<Faces> {
  const faces = {} as Faces;
  for (const key of KEYS) {
    const font = await doc.embedFont(STANDARD_FONTS[key]);
    faces[key] = { font, set: new Set(font.getCharacterSet()) };
  }
  return faces;
}

const has = (set: Set<number>, ch: string) => /\s/u.test(ch) || set.has(ch.codePointAt(0)!);

/** The text as it can be printed in this face: stand-ins swapped in, anything else unprintable as "?". */
export function printable(text: string, face: Face): string {
  let out = "";
  for (const ch of text) {
    if (has(face.set, ch)) out += ch === "\t" || ch === "\n" ? " " : ch;
    else {
      const sub = SUBSTITUTES[ch];
      out += sub && [...sub].every((c) => has(face.set, c)) ? sub : "?";
    }
  }
  return out;
}

export function widthOf(text: string, face: Face, size: number): number {
  return face.font.widthOfTextAtSize(printable(text, face), size);
}

export function drawText(page: PDFPage, text: string, face: Face, o: { x: number; y: number; size: number; color: Color }): void {
  page.drawText(printable(text, face), { x: o.x, y: o.y, size: o.size, font: face.font, color: o.color });
}

type TextLike = { kind: string; text?: string; font?: string };

/** The distinct characters (in reading order) the PDF can't print, not even with a stand-in. */
export function missingGlyphs(items: Iterable<TextLike>, faces: Faces): string[] {
  const missing: string[] = [];
  for (const it of items) {
    if (it.kind !== "text" || !it.text || !it.font) continue;
    const face = faces[it.font as FontKey];
    if (!face) continue;
    for (const ch of it.text) {
      if (has(face.set, ch) || missing.includes(ch)) continue;
      const sub = SUBSTITUTES[ch];
      if (sub && [...sub].every((c) => has(face.set, c))) continue;
      missing.push(ch);
    }
  }
  return missing;
}
