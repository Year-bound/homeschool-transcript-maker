import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { coursesByYear, GRADE_NAMES, schoolYearLabel } from "../lib/calc";
import { fmtCredits, gradeOptions } from "../lib/grades";
import { LIMITS } from "../lib/limits";
import { newCourse, SUGGESTIONS } from "../lib/store";
import type { Course, CourseType, Grading, TakenIn, YearKey } from "../lib/types";
import { YEARS } from "../lib/types";
import { Icon } from "./ui";

type Props = {
  courses: Course[];
  grading: Grading;
  gradYear: number;
  year: YearKey;
  setYear: (y: YearKey) => void;
  setCourses: (fn: (c: Course[]) => Course[]) => void;
  errorFor: (field: string) => string | null;
  touch: (field: string) => void;
};

const CREDIT_OPTIONS = [25, 50, 75, 100, 125, 150, 175, 200];
const TYPES: { value: CourseType; label: string }[] = [
  { value: "standard", label: "Standard" },
  { value: "honors", label: "Honors" },
  { value: "ap", label: "AP" },
  { value: "dual", label: "Dual enrollment" },
  { value: "passfail", label: "Pass/fail" },
];

export function CoursesStep({ courses, grading, gradYear, year, setYear, setCourses, errorFor, touch }: Props) {
  const by = coursesByYear(courses);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const rows = by[year];
  const early = year === "9";

  const update = (id: string, patch: Partial<Course>) =>
    setCourses((cs) =>
      cs.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        // Keep the grade valid when the type changes (Pass/fail has P/F/IP only).
        if (patch.type && next.grade && !gradeOptions(grading, next.type).includes(next.grade)) next.grade = "";
        if (patch.type && patch.type !== "dual") next.college = "";
        return next;
      }),
    );

  const add = (name = "") => {
    const c = newCourse(year, name);
    setCourses((cs) => [...cs, c]);
    // Focus the new row's first empty field.
    requestAnimationFrame(() => document.getElementById(name ? `f-course-grade-${c.id}` : `f-course-name-${c.id}`)?.focus());
  };

  const remove = (c: Course, index: number) => {
    setCourses((cs) => cs.filter((x) => x.id !== c.id));
    requestAnimationFrame(() => {
      const next = rows[index + 1] ?? rows[index - 1];
      (next ? document.getElementById(`f-course-name-${next.id}`) : document.getElementById("f-add-course"))?.focus();
    });
  };

  const onTabKey = (e: KeyboardEvent, i: number) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    let target = -1;
    if (dir) target = (i + dir + YEARS.length) % YEARS.length;
    if (e.key === "Home") target = 0;
    if (e.key === "End") target = YEARS.length - 1;
    if (target < 0) return;
    e.preventDefault();
    setYear(YEARS[target]);
    tabRefs.current[YEARS[target]]?.focus();
  };

  const taken = new Set(rows.map((c) => c.name.trim().toLowerCase()));
  const suggestions = SUGGESTIONS[year].filter((s) => !taken.has(s.toLowerCase())).slice(0, 3);
  const coursesError = errorFor("courses");

  return (
    <div className="step">
      <div role="tablist" aria-label="School year" className="year-tabs">
        {YEARS.map((y, i) => {
          const active = y === year;
          const total = by[y].reduce((s, c) => s + c.credits, 0);
          const sy = schoolYearLabel(y, gradYear);
          return (
            <button
              key={y}
              ref={(el) => {
                tabRefs.current[y] = el;
              }}
              type="button"
              role="tab"
              id={`year-tab-${y}`}
              aria-selected={active}
              aria-controls="year-panel"
              tabIndex={active ? 0 : -1}
              onClick={() => setYear(y)}
              onKeyDown={(e) => onTabKey(e, i)}
              className={active ? "year-tab year-tab-on" : "year-tab"}
            >
              <span aria-hidden="true" className={`year-mark y${y}`}>
                {y}
              </span>
              <span className="year-text">
                <span className="strong">{GRADE_NAMES[y]}</span>
                <span className="small muted">
                  {sy ? <span className="hide-sm">{sy} · </span> : null}
                  {fmtCredits(total)} credits
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="year-panel" aria-labelledby={`year-tab-${year}`} className="stack">
        <div className="table-wrap">
          <table className="courses">
            <caption className="sr-only">{GRADE_NAMES[year]} courses</caption>
            <thead>
              <tr>
                <th scope="col">Course</th>
                {early && (
                  <th scope="col" className="col-s">
                    Taken in
                  </th>
                )}
                <th scope="col" className="col-s">
                  Credits
                </th>
                <th scope="col" className="col-s">
                  Grade
                </th>
                <th scope="col" className="col-m">
                  Type
                </th>
                <th scope="col" className="col-x">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            {rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={early ? 6 : 5} className="empty">
                    No courses in {GRADE_NAMES[year]} yet.
                  </td>
                </tr>
              </tbody>
            ) : (
              rows.map((c, index) => (
                <CourseRow
                  key={c.id}
                  course={c}
                  grading={grading}
                  early={early}
                  update={(patch) => update(c.id, patch)}
                  remove={() => remove(c, index)}
                  errorFor={errorFor}
                  touch={touch}
                />
              ))
            )}
          </table>
        </div>

        <div className="add-row">
          <button id="f-add-course" type="button" className="btn btn-secondary" onClick={() => add()}>
            <Icon name="plus" size={18} />
            Add course
          </button>
          {suggestions.length > 0 && (
            <ul className="chips" aria-label="Quick add">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" className="chip" onClick={() => add(s)} aria-label={`Add ${s}`}>
                    <Icon name="plus" size={14} />
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {coursesError && (
          <p id="f-courses" tabIndex={-1} className="error">
            {coursesError}
          </p>
        )}
        <p className="tip">
          <Icon name="info" size={16} />
          <span>Took Algebra I or a language in 8th grade for high school credit? Add it in 9th grade.</span>
        </p>
      </div>
    </div>
  );
}

function CourseRow({
  course: c,
  grading,
  early,
  update,
  remove,
  errorFor,
  touch,
}: {
  course: Course;
  grading: Grading;
  early: boolean;
  update: (patch: Partial<Course>) => void;
  remove: () => void;
  errorFor: (field: string) => string | null;
  touch: (field: string) => void;
}) {
  const nameErr = errorFor(`course-name-${c.id}`);
  const gradeErr = errorFor(`course-grade-${c.id}`);
  const collegeErr = errorFor(`course-college-${c.id}`);
  const label = c.name.trim() || "new course";
  const sub: { key: string; node: ReactNode }[] = [];
  if (c.type === "dual")
    sub.push({
      key: "college",
      node: (
        <div className="college">
          <label htmlFor={`f-course-college-${c.id}`} className="small strong">
            College
          </label>
          <input
            maxLength={LIMITS.college}
            id={`f-course-college-${c.id}`}
            className="cell"
            placeholder="College name"
            value={c.college}
            aria-invalid={collegeErr ? true : undefined}
            aria-describedby={collegeErr ? `f-course-college-${c.id}-err` : undefined}
            onChange={(e) => update({ college: e.target.value })}
            onBlur={() => touch(`course-college-${c.id}`)}
          />
          {collegeErr && (
            <span id={`f-course-college-${c.id}-err`} className="error">
              {collegeErr}
            </span>
          )}
        </div>
      ),
    });
  if (c.type === "ap")
    sub.push({ key: "ap", node: <p className="hint">Use AP only for College Board-authorized courses. Otherwise choose Honors.</p> });
  if (c.credits > 100) sub.push({ key: "credits", node: <p className="hint">Most courses are 1.0 or less.</p> });
  if (nameErr || gradeErr)
    sub.push({
      key: "err",
      node: (
        <p id={`f-course-${c.id}-err`} className="error">
          {[nameErr, gradeErr].filter(Boolean).join(" ")}
        </p>
      ),
    });
  const errId = nameErr || gradeErr ? `f-course-${c.id}-err` : undefined;
  const cols = early ? 6 : 5;

  return (
    <tbody className="course">
      <tr>
        <td className="c-name">
          <label className="sr-only" htmlFor={`f-course-name-${c.id}`}>
            Course title
          </label>
          <input
            maxLength={LIMITS.name}
            id={`f-course-name-${c.id}`}
            className="cell"
            placeholder="Course title"
            value={c.name}
            aria-invalid={nameErr ? true : undefined}
            aria-describedby={errId}
            onChange={(e) => update({ name: e.target.value })}
            onBlur={() => touch(`course-name-${c.id}`)}
          />
        </td>
        {early && (
          <td>
            <label className="cell-label" htmlFor={`f-course-taken-${c.id}`}>
              <span className="sr-only">{label}, </span>Taken in
            </label>
            <select
              id={`f-course-taken-${c.id}`}
              className="cell"
              value={c.takenIn}
              onChange={(e) => update({ takenIn: e.target.value as TakenIn })}
            >
              <option value="">9th</option>
              <option value="8">8th</option>
              <option value="7">7th</option>
            </select>
          </td>
        )}
        <td>
          <label className="cell-label" htmlFor={`f-course-credits-${c.id}`}>
            <span className="sr-only">{label}, </span>Credits
          </label>
          <select
            id={`f-course-credits-${c.id}`}
            className="cell"
            value={c.credits}
            onChange={(e) => update({ credits: Number(e.target.value) })}
          >
            {CREDIT_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {fmtCredits(v)}
              </option>
            ))}
          </select>
        </td>
        <td>
          <label className="cell-label" htmlFor={`f-course-grade-${c.id}`}>
            <span className="sr-only">{label}, </span>Grade
          </label>
          <select
            id={`f-course-grade-${c.id}`}
            className={c.grade ? "cell" : "cell cell-empty"}
            value={c.grade}
            aria-invalid={gradeErr ? true : undefined}
            aria-describedby={errId}
            onChange={(e) => update({ grade: e.target.value })}
            onBlur={() => touch(`course-grade-${c.id}`)}
          >
            <option value="">–</option>
            {gradeOptions(grading, c.type).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </td>
        <td>
          <label className="cell-label" htmlFor={`f-course-type-${c.id}`}>
            <span className="sr-only">{label}, </span>Type
          </label>
          <select
            id={`f-course-type-${c.id}`}
            className="cell"
            value={c.type}
            onChange={(e) => update({ type: e.target.value as CourseType })}
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </td>
        <td className="c-remove">
          <button type="button" onClick={remove} aria-label={`Remove ${label}`} className="icon-button">
            <Icon name="delete" size={20} />
          </button>
        </td>
      </tr>
      {sub.map((s) => (
        <tr key={s.key} className="sub">
          <td colSpan={cols}>{s.node}</td>
        </tr>
      ))}
    </tbody>
  );
}
