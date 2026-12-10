// Shared checks for documents that run to more than one page.
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

type T = { kind: "text"; x: number; y: number; text: string; size: number };
type AnyItem = { kind: string; x?: number; y?: number; text?: string; size?: number };
type L = { width: number; height: number; items: AnyItem[]; pages: AnyItem[][] };

/** Every text inside the paper, no two left-aligned lines on top of each other, the footer on
 *  every page with "Page N of M", and `last` (certification/signature) on the last page only. */
export async function assertPages(layout: L, bytes: Uint8Array, footer: string, last: string) {
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), layout.pages.length, "one PDF page per layout page");
  assert.deepEqual(layout.items, layout.pages[0], "items is page 1");
  layout.pages.forEach((page, i) => {
    const texts = page.filter((it) => it.kind === "text") as T[];
    for (const t of texts) {
      assert.ok(t.y - t.size >= 0 && t.y <= layout.height - 30, `inside the page ${i + 1}: ${t.text} at ${t.y}`);
      assert.ok(t.x >= 0 && t.x <= layout.width, `inside the page ${i + 1}: ${t.text}`);
    }
    for (let a = 0; a < texts.length; a++)
      for (let b = a + 1; b < texts.length; b++) {
        const p = texts[a],
          q = texts[b];
        if (Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < Math.min(p.size, q.size) * 0.9)
          assert.fail(`page ${i + 1}: "${p.text}" overprints "${q.text}"`);
      }
    const all = texts.map((t) => t.text);
    assert.ok(all.includes(footer), `footer on page ${i + 1}`);
    if (layout.pages.length > 1) assert.ok(all.includes(`Page ${i + 1} of ${layout.pages.length}`), `page number on page ${i + 1}`);
    const hasLast = all.some((s) => s.includes(last));
    assert.equal(hasLast, i === layout.pages.length - 1, `"${last}" on the last page only (page ${i + 1})`);
  });
}
