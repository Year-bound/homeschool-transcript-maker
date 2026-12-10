// Writes the transcript PDF with pdf-lib: US Letter (one page, more only past the 8pt minimum),
// real selectable text in the standard PDF fonts. Works in the browser and in Node (tests).

import { PDFDocument, rgb } from "pdf-lib";
import { drawText, embedFaces, missingGlyphs, widthOf } from "./pdf-fonts";
import { layoutTranscript, type Layout, type Measure, type TranscriptOptions } from "./layout";
import type { TranscriptData } from "./types";

function hex(color: string) {
  const n = parseInt(color.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** missing: characters the PDF can't print; the maker warns before download. */
export type Built = { layout: Layout; bytes: Uint8Array; missing: string[] };

export async function buildTranscriptPdf(data: TranscriptData, opts: TranscriptOptions = {}): Promise<Built> {
  const doc = await PDFDocument.create();
  const faces = await embedFaces(doc);
  const measure: Measure = (text, font, size) => widthOf(text, faces[font], size);
  const layout = layoutTranscript(data, measure, opts);

  const name = opts.blank ? "" : data.student.legalName.trim();
  doc.setTitle(opts.blank ? "Blank homeschool transcript" : name ? `${name} · High School Transcript` : "High School Transcript");
  doc.setAuthor(opts.blank ? "" : data.student.parentName.trim());
  doc.setSubject("Parent-issued high school transcript");
  doc.setCreator("Homeschool transcript maker");
  doc.setProducer("pdf-lib");

  for (const items of layout.pages) {
    const page = doc.addPage([layout.width, layout.height]);
    for (const item of items) {
      if (item.kind === "text") {
        if (!item.text) continue;
        drawText(page, item.text, faces[item.font], { x: item.x, y: layout.height - item.y, size: item.size, color: hex(item.color) });
      } else {
        page.drawLine({
          start: { x: item.x1, y: layout.height - item.y1 },
          end: { x: item.x2, y: layout.height - item.y2 },
          thickness: item.width,
          color: hex(item.color),
        });
      }
    }
  }
  const bytes = await doc.save();
  return { layout, bytes, missing: missingGlyphs(layout.pages.flat(), faces) };
}
