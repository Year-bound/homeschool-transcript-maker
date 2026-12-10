// Splits a document laid out on one endless page into US Letter pages.
// Used only when the content doesn't fit on one page at the smallest body size;
// a document that fits keeps its one-page layout untouched.
//
// Rules: a break never cuts through a line of text or a "keep" range (a heading
// with its first row, a comment, a boxed paragraph); rects (tints) are clipped
// across pages; table headers repeat on the page after a break inside the table;
// the bottom block (certification, signature) goes on the last page only; the
// footer and "Page N of M" go on every page.

type Text = { kind: "text"; y: number; size: number };
type Line = { kind: "line"; y1: number; y2: number };
type Rect = { kind: "rect"; y: number; h: number };
export type PItem = Text | Line | Rect;

/** A table or block whose header repeats when a page break falls inside it. */
export type Repeat<I> = { y0: number; y1: number; height: number; draw: (top: number) => I[] };

export type FlowDoc<I extends PItem> = {
  /** Everything above the bottom block, in page-1 coordinates (the page-1 header included). */
  flow: I[];
  /** y ranges (flow coordinates) that must stay on one page. */
  keeps: [number, number][];
  repeats: Repeat<I>[];
  /** Pinned block for the last page, in page coordinates, without the footer. */
  bottom: I[];
  /** Top of the bottom block on the page (flow must end 16pt above it). */
  bottomTop: number;
  /** The lowest a flow item may reach on a page that has no bottom block. */
  limit: number;
  /** Where flow resumes on pages 2+ (below the running header). */
  contTop: number;
  /** Footer for page i of n (every page). */
  footer: (i: number, n: number) => I[];
  /** Running header for pages 2+. */
  header: () => I[];
};

const GAP = 16;

function extent(it: PItem): [number, number] {
  if (it.kind === "text") return [it.y - it.size * 0.8, it.y + it.size * 0.3];
  if (it.kind === "line") return [Math.min(it.y1, it.y2), Math.max(it.y1, it.y2)];
  return [it.y, it.y + it.h];
}

function merge(ranges: [number, number][]): [number, number][] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

function shift<I extends PItem>(it: I, dy: number): I {
  if (it.kind === "text") return { ...it, y: it.y + dy };
  if (it.kind === "line") return { ...it, y1: it.y1 + dy, y2: it.y2 + dy };
  return { ...it, y: it.y + dy };
}

/** Returns one item list per page. */
export function paginate<I extends PItem>(doc: FlowDoc<I>): I[][] {
  const texts = doc.flow.filter((i) => i.kind === "text").map(extent);
  const strict = merge([...texts, ...doc.keeps]);
  const loose = merge(texts);
  const flowEnd = Math.max(...doc.flow.map((i) => extent(i)[1]));
  const lastLimit = doc.bottomTop - GAP;

  // Choose the breaks: chunk k covers flow y in [starts[k], starts[k + 1]).
  const starts: number[] = [-Infinity];
  const offsets: number[] = [0];
  const extras: Repeat<I>[][] = [[]];
  for (let guard = 0; guard < 200; guard++) {
    const s = starts[starts.length - 1];
    const off = offsets[offsets.length - 1];
    if (flowEnd + off <= lastLimit) break; // the rest and the bottom block fit: last page
    // The rest fits this page but not with the bottom block: break so the tail moves on with it.
    const cap = (flowEnd + off <= doc.limit ? lastLimit : doc.limit) - off;
    const pick = (iv: [number, number][]) => {
      let b: number | null = null;
      for (let k = 1; k < iv.length; k++) {
        if (iv[k][0] <= s) continue;
        if (iv[k - 1][1] > cap) break;
        if (iv[k - 1][1] > s) b = iv[k][0] - 1;
      }
      return b;
    };
    let b = pick(strict) ?? pick(loose);
    if (b === null || b <= s) {
      // Nothing fits before the bottom block: put the bottom block on a page of its own.
      if (flowEnd + off <= doc.limit) {
        starts.push(Infinity);
        offsets.push(0);
        extras.push([]);
        break;
      }
      b = s === -Infinity ? cap : Math.max(cap, s + 1);
    }
    const active = doc.repeats.filter((r) => r.y0 < b! && b! < r.y1);
    const extra = active.length ? Math.max(...active.map((r) => r.height)) : 0;
    starts.push(b);
    offsets.push(doc.contTop + extra - b);
    extras.push(active);
  }

  const n = starts.length;
  const pages: I[][] = [];
  for (let k = 0; k < n; k++) {
    const s = starts[k];
    const e = k + 1 < n ? starts[k + 1] : Infinity;
    const off = offsets[k];
    const items: I[] = [];
    if (k > 0) {
      items.push(...doc.header());
      for (const r of extras[k]) items.push(...r.draw(doc.contTop));
    }
    for (const it of doc.flow) {
      if (it.kind === "rect") {
        const top = Math.max(it.y, s);
        const bottom = Math.min(it.y + it.h, e);
        if (bottom - top > 0.01) items.push(shift({ ...it, y: top, h: bottom - top }, off));
        continue;
      }
      const top = extent(it)[0];
      if (top >= s && top < e) items.push(shift(it, off));
    }
    if (k === n - 1) items.push(...doc.bottom);
    items.push(...doc.footer(k, n));
    pages.push(items);
  }
  return pages;
}
