import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { totals, weightingRule } from "../lib/calc";
import { fmtCredits, fmtHundredths } from "../lib/grades";
import type { Layout } from "../lib/layout";
import { clear, emptyData, hasContent, load, save } from "../lib/store";
import type { Course, Grading, Student, TranscriptData, YearKey } from "../lib/types";
import { YEARS } from "../lib/types";
import { check, firstName, pdfFilename, possessive, type Step } from "../lib/validate";
import { CoursesStep } from "./CoursesStep";
import { Dialog } from "./Dialog";
import { GradingStep } from "./GradingStep";
import { StudentStep } from "./StudentStep";
import { TranscriptPreview } from "./TranscriptPreview";
import { Icon } from "./ui";

type View = "fill" | "making" | "result" | "ready";
type Built = { layout: Layout; url: string; filename: string; missing: string[] };

const STEPS: { key: Step; label: string }[] = [
  { key: "student", label: "Student" },
  { key: "courses", label: "Courses" },
  { key: "grading", label: "Grading" },
];
const NEXT: Record<Step, Step | null> = { student: "courses", courses: "grading", grading: null };

const fmtGpa = (g: number | null) => (g === null ? "—" : fmtHundredths(g, 2));

// pdf-lib loads only when someone makes a PDF.
const loadPdf = () => import("../lib/pdf");

function saveFile(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const pdfUrl = (bytes: Uint8Array) => URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));

/** Reads what this browser saved, once, before the first render. */
function initialState(): { data: TranscriptData; returning: boolean; step: Step; year: YearKey } {
  const saved = typeof window === "undefined" ? null : load();
  if (saved && hasContent(saved)) {
    const firstYear = YEARS.find((y) => saved.courses.some((c) => c.year === y)) ?? "9";
    return { data: saved, returning: true, step: "courses", year: firstYear };
  }
  return { data: emptyData(), returning: false, step: "student", year: "9" };
}

export function Maker() {
  const [init] = useState(initialState);
  const [data, setData] = useState<TranscriptData>(init.data);
  const [returning, setReturning] = useState(init.returning);
  const [view, setView] = useState<View>("fill");
  const [step, setStep] = useState<Step>(init.step);
  const [year, setYear] = useState<YearKey>(init.year);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [showAll, setShowAll] = useState(false);
  const [built, setBuilt] = useState<Built | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [today] = useState(() => new Date());

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstView = useRef(true);
  const pendingFocus = useRef<string | null>(null);
  const stepRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Saved on every change.
  useEffect(() => save(data), [data]);

  // Move focus to the heading when the view changes, so screen readers hear it.
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    const h = headingRef.current;
    if (!h) return;
    h.focus({ preventScroll: true });
    if (h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: "start" });
  }, [view]);

  // Focus a field after a step switch (e.g. clicking the hint).
  useEffect(() => {
    if (!pendingFocus.current) return;
    const el = document.getElementById(pendingFocus.current);
    pendingFocus.current = null;
    el?.focus();
    el?.scrollIntoView({ block: "center" });
  });

  const result = useMemo(() => check(data, today), [data, today]);
  const sums = useMemo(() => totals(data.courses, data.grading), [data]);
  const problemByField = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of result.problems) if (!m.has(p.field)) m.set(p.field, p.message);
    return m;
  }, [result]);

  const errorFor = useCallback(
    (field: string) => (showAll || touched.has(field) ? (problemByField.get(field) ?? null) : null),
    [showAll, touched, problemByField],
  );
  const noteFor = useCallback((field: string) => result.notes.find((n) => n.field === field)?.message ?? null, [result]);
  const touch = useCallback((field: string) => setTouched((t) => (t.has(field) ? t : new Set(t).add(field))), []);

  const setStudent = (patch: Partial<Student>) => setData((d) => ({ ...d, student: { ...d.student, ...patch } }));
  const setGrading = (patch: Partial<Grading>) => setData((d) => ({ ...d, grading: { ...d.grading, ...patch } }));
  const setCourses = (fn: (c: Course[]) => Course[]) => setData((d) => ({ ...d, courses: fn(d.courses) }));

  const first = result.problems[0];
  const ready = result.problems.length === 0;

  function goToProblem() {
    if (!first) return;
    setShowAll(true);
    setStep(first.step);
    if (first.courseId) {
      const c = data.courses.find((x) => x.id === first.courseId);
      if (c) setYear(c.year);
    }
    pendingFocus.current = first.field === "courses" ? "f-add-course" : `f-${first.field}`;
  }

  async function make() {
    if (!ready) return goToProblem();
    setFailed(false);
    setView("making");
    try {
      const { buildTranscriptPdf } = await loadPdf();
      const out = await buildTranscriptPdf(data);
      if (built) URL.revokeObjectURL(built.url);
      setBuilt({ layout: out.layout, url: pdfUrl(out.bytes), filename: pdfFilename(data.student.legalName), missing: out.missing });
      setView("result");
    } catch {
      setFailed(true);
    }
  }

  function download() {
    if (!built) return;
    saveFile(built.url, built.filename);
    setView("ready");
  }

  async function downloadBlank() {
    const { buildTranscriptPdf } = await loadPdf();
    const out = await buildTranscriptPdf(emptyData(), { blank: true });
    const url = pdfUrl(out.bytes);
    saveFile(url, "Blank-Homeschool-Transcript.pdf");
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function edit() {
    setView("fill");
  }

  function clearAll() {
    setConfirmClear(false);
    clear();
    if (built) URL.revokeObjectURL(built.url);
    setBuilt(null);
    setData(emptyData());
    setReturning(false);
    setTouched(new Set());
    setShowAll(false);
    setStep("student");
    setYear("9");
    setView("fill");
    pendingFocus.current = "f-legalName";
  }

  const name = firstName(data.student.legalName);
  const heading =
    view === "result"
      ? `Here’s ${possessive(name)} transcript`
      : view === "ready"
        ? "Your transcript is ready"
        : "Free homeschool transcript maker";

  const stepDone = (k: Step) => !result.problems.some((p) => p.step === k) && (k !== "courses" || data.courses.length > 0);

  const onStepKey = (e: KeyboardEvent, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = STEPS[(i + dir + STEPS.length) % STEPS.length].key;
    setStep(next);
    stepRefs.current[next]?.focus();
  };

  const summaryLine = [
    data.student.legalName.trim(),
    data.courses.length ? `${fmtCredits(sums.earned)} credits` : "",
    sums.unweighted.gpa !== null ? `GPA ${fmtGpa(sums.unweighted.gpa)} so far` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const hintTouched = first && (showAll || touched.has(first.field));
  const pages = built?.layout.pages.length ?? 1;

  return (
    <section aria-labelledby="hero-heading" className="hero">
      <div className="hero-head">
        {view === "ready" && (
          <span className="done-mark" aria-hidden="true">
            <Icon name="tick" size={24} />
          </span>
        )}
        <h1 id="hero-heading" ref={headingRef} tabIndex={-1}>
          {heading}
        </h1>
        <p className="lead">
          {view === "result" ? (
            "Check it over, then download the PDF."
          ) : view === "ready" && built ? (
            <>
              Check your downloads for <span className="ink">{built.filename}</span>.
            </>
          ) : (
            "Add your teen’s courses to a free transcript template and get one page with GPA and credits worked out. No account, nothing to install."
          )}
        </p>
      </div>

      {view === "fill" && (
        <div className="card">
          {returning && (
            <div className="welcome">
              <Icon name="tick" size={16} />
              <p className="grow">Welcome back. Your transcript{name ? ` for ${name}` : ""} is saved here.</p>
              <button type="button" className="link-button" onClick={() => setConfirmClear(true)}>
                Start a new one
              </button>
            </div>
          )}
          <div role="tablist" aria-label="Steps" className="steps">
            {STEPS.map((s, i) => {
              const active = s.key === step;
              const done = !active && stepDone(s.key);
              return (
                <button
                  key={s.key}
                  ref={(el) => {
                    stepRefs.current[s.key] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`step-tab-${s.key}`}
                  aria-selected={active}
                  aria-controls={`step-panel-${s.key}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setStep(s.key)}
                  onKeyDown={(e) => onStepKey(e, i)}
                  className={active ? "step-tab step-tab-on" : "step-tab"}
                >
                  <span aria-hidden="true" className={active ? "step-num step-num-on" : done ? "step-num step-num-done" : "step-num"}>
                    {done ? <Icon name="tick" size={14} /> : i + 1}
                  </span>
                  <span>
                    {s.label}
                    {done && <span className="sr-only"> (complete)</span>}
                  </span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={`step-panel-${step}`} aria-labelledby={`step-tab-${step}`}>
            {step === "student" && (
              <StudentStep
                thisYear={today.getFullYear()}
                student={data.student}
                set={setStudent}
                errorFor={errorFor}
                noteFor={noteFor}
                touch={touch}
              />
            )}
            {step === "courses" && (
              <CoursesStep
                courses={data.courses}
                grading={data.grading}
                gradYear={data.student.gradYear}
                year={year}
                setYear={setYear}
                setCourses={setCourses}
                errorFor={errorFor}
                touch={touch}
              />
            )}
            {step === "grading" && <GradingStep grading={data.grading} set={setGrading} errorFor={errorFor} />}
          </div>

          <div className="card-foot">
            <div className="grow" aria-live="polite">
              {first ? (
                <button type="button" onClick={goToProblem} className={hintTouched ? "hint-button hint-error" : "hint-button"}>
                  <Icon name="info" size={16} />
                  <span>{first.hint}</span>
                </button>
              ) : (
                <p className="small muted">{step === "grading" ? "Most families keep these as they are." : summaryLine}</p>
              )}
            </div>
            <div className="actions">
              {NEXT[step] && (
                <button type="button" className="btn btn-ghost" onClick={() => setStep(NEXT[step]!)}>
                  Next: {STEPS.find((s) => s.key === NEXT[step])!.label}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                aria-disabled={!ready || undefined}
                aria-describedby={first ? "make-hint" : undefined}
                onClick={make}
              >
                Make my transcript
              </button>
              {first && (
                <span id="make-hint" className="sr-only">
                  {first.hint}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {view === "making" && (
        <div className="card card-center" role="status" aria-live="polite">
          {failed ? (
            <>
              <p className="h3">Something went wrong making the PDF.</p>
              <div className="actions">
                <button type="button" className="btn btn-primary" onClick={make}>
                  Try again
                </button>
                <button type="button" className="btn btn-ghost" onClick={edit}>
                  Edit details
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="spinner" aria-hidden="true" />
              <p className="h3">Making your transcript…</p>
            </>
          )}
        </div>
      )}

      {view === "result" && built && (
        <div className="card result">
          <div className="paper-tile">
            <button type="button" onClick={() => setZoom(true)} className="paper" aria-label="Zoom in on the transcript">
              <TranscriptPreview layout={built.layout} />
              <span className="zoom-pill">
                <Icon name="eye" size={16} />
                Click to zoom
              </span>
            </button>
          </div>
          <div className="result-side">
            <div className="stack">
              <div className="stack-s">
                <p className="big">{fmtGpa(sums.unweighted.gpa)}</p>
                <p className="small muted">Cumulative GPA, unweighted{sums.hasIP ? ", to date" : ""}</p>
                {sums.weighted && (
                  <p className="small muted">
                    Weighted: <span className="ink">{fmtGpa(sums.weighted.gpa)}</span> ({weightingRule(data.grading)})
                  </p>
                )}
              </div>
              <div className="figures">
                <Figure value={fmtCredits(sums.earned)} label="Credits earned" />
                {sums.projected !== null && <Figure value={fmtCredits(sums.projected)} label="Projected" />}
              </div>
              <ul className="checks">
                {sums.unweighted.gpa !== null && <Check>GPA worked out from every graded credit</Check>}
                <Check>Grading key printed</Check>
                {data.courses.some((c) => c.type === "dual") && <Check>Dual enrollment footnoted</Check>}
                {built.missing.length > 0 && <Check tone="note">These characters can’t be printed: {built.missing.join(" ")}</Check>}
                {built.layout.overflow && (
                  <Check tone="note">
                    This runs to {pages} pages. Shorter course titles or combining half-credit courses keep it on one.
                  </Check>
                )}
                {result.notes.map((n) => (
                  <Check key={n.message} tone="note">
                    {n.message}
                  </Check>
                ))}
                <Check tone="note">Signature: sign by hand after printing</Check>
              </ul>
            </div>
            <div className="stack-s">
              <button type="button" className="btn btn-primary btn-wide" onClick={download}>
                <Icon name="download" size={20} />
                Download PDF
              </button>
              <button type="button" className="btn btn-ghost btn-wide" onClick={edit}>
                <Icon name="pencil" size={20} />
                Edit details
              </button>
            </div>
          </div>
        </div>
      )}

      {view === "ready" && built && (
        <div className="card ready">
          <div className="paper-tile paper-tile-s">
            <TranscriptPreview layout={built.layout} firstPage />
            <span className="zoom-pill static">
              <Icon name="tick" size={16} />
              Downloaded · {pages === 1 ? "1 page" : `${pages} pages`}
            </span>
          </div>
          <div className="stack grow">
            <h2 className="h3">What to do next</h2>
            <ol className="next-steps">
              <NextStep n={1} title="Print and sign it.">
                Sign as the parent and add the date.
              </NextStep>
              <NextStep n={2} title="Send it with the application.">
                Colleges may also ask for course descriptions and any college transcripts for dual-enrollment classes.
              </NextStep>
              <NextStep n={3} title="Come back to update it.">
                It’s saved in this browser, so next year just add the new courses.
              </NextStep>
            </ol>
            <div className="actions">
              <button type="button" className="btn btn-secondary" onClick={download}>
                <Icon name="download" size={20} />
                Download again
              </button>
              <button type="button" className="btn btn-ghost" onClick={edit}>
                <Icon name="pencil" size={20} />
                Edit transcript
              </button>
            </div>
          </div>
        </div>
      )}

      {view === "fill" && (
        <button type="button" className="link-button blank" onClick={downloadBlank}>
          Or download a blank transcript template (PDF) to fill in by hand
        </button>
      )}
      {(view === "fill" || view === "making") && (
        <ul className="facts" aria-label="About this tool">
          <li>Free</li>
          <li>No sign-up</li>
          <li>Saved only in this browser</li>
          <li>Nothing uploaded</li>
        </ul>
      )}

      <Dialog open={zoom && Boolean(built)} onClose={() => setZoom(false)} title={`${possessive(name)} transcript`} wide>
        {built && <TranscriptPreview layout={built.layout} />}
      </Dialog>
      <Dialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear this transcript from this browser?"
        description="This can’t be undone."
      >
        <div className="actions dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(false)}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={clearAll}>
            Clear transcript
          </button>
        </div>
      </Dialog>
    </section>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div className="figure">
      <p className="h3">{value}</p>
      <p className="small muted">{label}</p>
    </div>
  );
}

function Check({ children, tone = "done" }: { children: ReactNode; tone?: "done" | "note" }) {
  return (
    <li className="check-item">
      <span aria-hidden="true" className={tone === "done" ? "check-mark" : "check-mark check-note"}>
        {tone === "done" ? <Icon name="tick" size={14} /> : "!"}
      </span>
      <span>
        <span className="sr-only">{tone === "done" ? "Done: " : "Note: "}</span>
        {children}
      </span>
    </li>
  );
}

function NextStep({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="next-step">
      <span aria-hidden="true" className={`year-mark y${[9, 10, 11][n - 1]}`}>
        {n}
      </span>
      <div className="stack-s">
        <p className="strong">{title}</p>
        <p className="muted">{children}</p>
      </div>
    </li>
  );
}
