import { useId, type ReactNode } from "react";
import { fmtCredits } from "../lib/grades";
import { uid } from "../lib/store";
import type { CreditMeaning, CustomGrade, Grading, ScaleKind } from "../lib/types";
import { Icon, Segmented } from "./ui";

type Props = {
  grading: Grading;
  set: (patch: Partial<Grading>) => void;
  errorFor: (field: string) => string | null;
};

function OptionCard({
  name,
  checked,
  onSelect,
  title,
  desc,
  badge,
}: {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: string;
  desc: string;
  badge?: ReactNode;
}) {
  return (
    <label className={checked ? "option option-on" : "option"}>
      <span className="option-head">
        <input type="radio" name={name} checked={checked} onChange={onSelect} className="radio" />
        <span className="strong grow">{title}</span>
        {badge}
      </span>
      <span className="small muted">{desc}</span>
    </label>
  );
}

const SCALES: [ScaleKind, string, string][] = [
  ["standard", "Standard", "A 90–100 · B 80–89 · C 70–79 · D 60–69"],
  ["plusminus", "Plus and minus", "Adds A−, B+ and the rest. A− counts as 3.7."],
  ["custom", "Custom", "Set your own cutoffs and grade points."],
];

export function GradingStep({ grading: g, set, errorFor }: Props) {
  const id = useId();
  const setCustom = (fn: (c: CustomGrade[]) => CustomGrade[]) => set({ custom: fn(g.custom) });
  const customErr = errorFor("custom-scale");

  return (
    <div className="step">
      <fieldset className="stack">
        <legend className="strong legend">Grade scale</legend>
        <div className="options">
          {SCALES.map(([value, title, desc]) => (
            <OptionCard
              key={value}
              name={`${id}-scale`}
              checked={g.scale === value}
              onSelect={() => set({ scale: value })}
              title={title}
              desc={desc}
            />
          ))}
        </div>

        {g.scale === "plusminus" && (
          <label className="check">
            <input type="checkbox" checked={Boolean(g.aPlus)} onChange={(e) => set({ aPlus: e.target.checked })} />
            <span>Add A+ (97–100, counts as 4.0)</span>
          </label>
        )}

        {g.scale === "custom" && (
          <div className="table-wrap custom-scale">
            <table className="scale">
              <caption className="sr-only">Custom grade scale</caption>
              <thead>
                <tr>
                  <th scope="col">Letter</th>
                  <th scope="col">Lowest %</th>
                  <th scope="col">Points</th>
                  <th scope="col" className="col-x">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.custom.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        aria-label="Letter"
                        placeholder="A"
                        className="cell"
                        maxLength={3}
                        value={row.letter}
                        onChange={(e) => setCustom((c) => c.map((x) => (x.id === row.id ? { ...x, letter: e.target.value } : x)))}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Lowest percentage for ${row.letter || "this grade"}`}
                        className="cell"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={row.cutoff}
                        onChange={(e) =>
                          setCustom((c) =>
                            c.map((x) =>
                              x.id === row.id ? { ...x, cutoff: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) } : x,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>
                      <PointsInput
                        label={`Grade points for ${row.letter || "this grade"}`}
                        value={row.points}
                        onChange={(points) => setCustom((c) => c.map((x) => (x.id === row.id ? { ...x, points } : x)))}
                      />
                    </td>
                    <td className="c-remove">
                      <button
                        type="button"
                        aria-label={`Remove ${row.letter || "grade"}`}
                        className="icon-button"
                        onClick={() => setCustom((c) => c.filter((x) => x.id !== row.id))}
                      >
                        <Icon name="delete" size={20} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="table-foot">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setCustom((c) => [...c, { id: uid("g"), letter: "", cutoff: 0, points: 0 }])}
              >
                <Icon name="plus" size={18} />
                Add grade
              </button>
            </div>
          </div>
        )}
        {customErr && (
          <p id="f-custom-scale" tabIndex={-1} className="error">
            {customErr}
          </p>
        )}
      </fieldset>

      <fieldset className="stack">
        <legend className="strong legend">GPA</legend>
        <div className="options">
          <OptionCard
            name={`${id}-gpa`}
            checked={!g.weighted}
            onSelect={() => set({ weighted: false })}
            title="Unweighted"
            desc="Grades as they are: A = 4.0, B = 3.0."
            badge={<span className="badge">Recommended</span>}
          />
          <OptionCard
            name={`${id}-gpa`}
            checked={g.weighted}
            onSelect={() => set({ weighted: true })}
            title="Weighted"
            desc="Honors +0.5, AP +1.0. The unweighted GPA still prints."
          />
        </div>
        {g.weighted && (
          <Segmented
            name="dualBonus"
            legend="Dual enrollment"
            value={String(g.dualBonus) as "0" | "50" | "100"}
            options={[
              { value: "0", label: "0" },
              { value: "50", label: `+${fmtCredits(50)}` },
              { value: "100", label: `+${fmtCredits(100)}` },
            ]}
            onChange={(v) => set({ dualBonus: Number(v) as 0 | 50 | 100 })}
          />
        )}
      </fieldset>

      <Segmented<CreditMeaning>
        name="creditMeaning"
        legend="One credit means"
        value={g.creditMeaning}
        options={[
          { value: "fullyear", label: "A full-year course" },
          { value: "120", label: "120 hours" },
          { value: "150", label: "150 hours" },
        ]}
        onChange={(v) => set({ creditMeaning: v })}
      />

      <p className="tip">
        <Icon name="info" size={16} />
        <span>The grading key prints on the transcript so anyone reading it knows your scale.</span>
      </p>
    </div>
  );
}

/** Points typed as a decimal (3.7), stored as hundredths (370). */
function PointsInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <input
      aria-label={label}
      className="cell"
      type="number"
      inputMode="decimal"
      step={0.1}
      min={0}
      max={5}
      placeholder="4.0"
      defaultValue={value % 10 === 0 ? (value / 100).toFixed(1) : (value / 100).toFixed(2)}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n)) onChange(Math.max(0, Math.min(500, Math.round(n * 100))));
      }}
    />
  );
}
