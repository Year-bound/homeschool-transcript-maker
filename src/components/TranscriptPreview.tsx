import type { Layout } from "../lib/layout";

/** Text is drawn at 4× inside a ¼ scale, so small print stays crisp in every browser. */
const T = 4;

const FAMILY = {
  serif: { fontFamily: '"Times New Roman", Times, Georgia, serif', fontWeight: 400 },
  sans: { fontFamily: "Helvetica, Arial, system-ui, sans-serif", fontWeight: 400 },
  sansMedium: { fontFamily: "Helvetica, Arial, system-ui, sans-serif", fontWeight: 700 },
} as const;

/** Draws the exact layout the PDF uses, as SVG, one per page (`firstPage` shows page 1 only).
 *  A decorative copy of the PDF: hidden from screen readers. */
export function TranscriptPreview({
  layout,
  className = "",
  firstPage = false,
}: {
  layout: Layout;
  className?: string;
  firstPage?: boolean;
}) {
  const pages = firstPage ? [layout.items] : layout.pages;
  return (
    <div className="preview-pages">
      {pages.map((items, p) => (
        <svg key={p} viewBox={`0 0 ${layout.width} ${layout.height}`} className={className} aria-hidden="true" focusable="false">
          <rect width={layout.width} height={layout.height} fill="#fff" />
          {items.map((it, i) =>
            it.kind === "text" ? (
              <text
                key={i}
                x={it.x * T}
                y={it.y * T}
                fontSize={it.size * T}
                transform={`scale(${1 / T})`}
                fill={it.color}
                style={FAMILY[it.font]}
                xmlSpace="preserve"
              >
                {it.text}
              </text>
            ) : (
              <line key={i} x1={it.x1} y1={it.y1} x2={it.x2} y2={it.y2} stroke={it.color} strokeWidth={it.width} />
            ),
          )}
        </svg>
      ))}
    </div>
  );
}
