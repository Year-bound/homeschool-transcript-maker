import { LIMITS } from "../lib/limits";
import type { Student } from "../lib/types";
import { monthName } from "../lib/validate";
import { Field, NoteLine, Segmented } from "./ui";

type Props = {
  thisYear: number;
  student: Student;
  set: (patch: Partial<Student>) => void;
  errorFor: (field: string) => string | null;
  noteFor: (field: string) => string | null;
  touch: (field: string) => void;
};

export function StudentStep({ thisYear, student: s, set, errorFor, noteFor, touch }: Props) {
  const yearOptions = Array.from({ length: 16 }, (_, i) => thisYear - 6 + i);
  if (s.gradYear && !yearOptions.includes(s.gradYear)) yearOptions.push(s.gradYear);
  const gradError = errorFor("graduation");
  const statusError = errorFor("gradStatus");
  const gradNote = noteFor("graduation");
  const daysInMonth = s.gradMonth && s.gradYear ? new Date(s.gradYear, s.gradMonth, 0).getDate() : 31;

  return (
    <div className="step">
      <div className="grid-2">
        <Field id="f-legalName" label="Student’s legal name" hint="Exactly as on official records." error={errorFor("legalName")}>
          {(aria) => (
            <input
              {...aria}
              maxLength={LIMITS.name}
              className="input"
              autoComplete="off"
              placeholder="First, middle and last name"
              value={s.legalName}
              onChange={(e) => set({ legalName: e.target.value })}
              onBlur={() => touch("legalName")}
            />
          )}
        </Field>

        <Field id="f-dob" label="Date of birth" error={errorFor("dob")} note={noteFor("dob")}>
          {(aria) => (
            <input
              {...aria}
              type="date"
              className="input"
              value={s.dob}
              max={`${thisYear}-12-31`}
              onChange={(e) => set({ dob: e.target.value })}
              onBlur={() => touch("dob")}
            />
          )}
        </Field>

        <fieldset className="field span-2" aria-describedby={gradError ? "f-graduation-err" : undefined}>
          <legend className="label">Graduation</legend>
          <div className="grad-row">
            <div className="grad-selects">
              <label className="sr-only" htmlFor="f-graduation">
                Graduation month
              </label>
              <select
                id="f-graduation"
                className="input grow-2"
                aria-invalid={gradError && !s.gradMonth ? true : undefined}
                value={s.gradMonth || ""}
                onChange={(e) => set({ gradMonth: Number(e.target.value), gradDay: 0 })}
                onBlur={() => touch("graduation")}
              >
                <option value="">Month</option>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {monthName(i + 1)}
                  </option>
                ))}
              </select>
              {s.gradStatus === "graduated" && (
                <>
                  <label className="sr-only" htmlFor="f-gradDay">
                    Graduation day (optional)
                  </label>
                  <select
                    id="f-gradDay"
                    className="input"
                    value={s.gradDay || ""}
                    onChange={(e) => set({ gradDay: Number(e.target.value) })}
                  >
                    <option value="">Day</option>
                    {Array.from({ length: daysInMonth }, (_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <label className="sr-only" htmlFor="f-gradYear">
                Graduation year
              </label>
              <select
                id="f-gradYear"
                className="input"
                aria-invalid={gradError && !s.gradYear ? true : undefined}
                value={s.gradYear || ""}
                onChange={(e) => set({ gradYear: Number(e.target.value) })}
                onBlur={() => touch("graduation")}
              >
                <option value="">Year</option>
                {yearOptions
                  .sort((a, b) => a - b)
                  .map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
              </select>
            </div>
            <Segmented
              name="gradStatus"
              legend="Graduation status"
              hideLegend
              value={s.gradStatus}
              options={[
                { value: "projected", label: "Projected" },
                { value: "graduated", label: "Graduated" },
              ]}
              onChange={(v) => set({ gradStatus: v, gradDay: v === "projected" ? 0 : s.gradDay })}
            />
          </div>
          {gradError && (
            <p id="f-graduation-err" className="error">
              {gradError}
            </p>
          )}
          {statusError && (
            <p id="f-gradStatus" tabIndex={-1} className="error">
              {statusError}
            </p>
          )}
          {gradNote && <NoteLine>{gradNote}</NoteLine>}
        </fieldset>

        <Field
          id="f-parentName"
          label="Parent or administrator name"
          hint="Prints next to the signature line."
          error={errorFor("parentName")}
        >
          {(aria) => (
            <input
              {...aria}
              maxLength={LIMITS.name}
              className="input"
              autoComplete="name"
              value={s.parentName}
              onChange={(e) => set({ parentName: e.target.value })}
              onBlur={() => touch("parentName")}
            />
          )}
        </Field>

        <Field id="f-parentTitle" label="Title">
          {(aria) => (
            <input
              {...aria}
              maxLength={LIMITS.title}
              className="input"
              value={s.parentTitle}
              onChange={(e) => set({ parentTitle: e.target.value })}
            />
          )}
        </Field>

        <Field
          id="f-schoolName"
          className="span-2"
          label="School name"
          optional
          hint="Many families leave this blank or use a name that isn’t the family surname."
        >
          {(aria) => (
            <input
              {...aria}
              maxLength={LIMITS.school}
              className="input"
              value={s.schoolName}
              onChange={(e) => set({ schoolName: e.target.value })}
            />
          )}
        </Field>
      </div>

      <details className="more" open={Boolean(s.address || s.email || s.phone) || undefined}>
        <summary>
          <span className="strong">More details</span> <span className="muted">Address, email and phone · Optional</span>
        </summary>
        <div className="grid-2 more-body">
          <Field id="f-address" className="span-2" label="Address" optional>
            {(aria) => (
              <input
                {...aria}
                maxLength={LIMITS.address}
                className="input"
                autoComplete="street-address"
                value={s.address}
                onChange={(e) => set({ address: e.target.value })}
              />
            )}
          </Field>
          <Field id="f-email" label="Email" optional>
            {(aria) => (
              <input
                {...aria}
                maxLength={LIMITS.email}
                type="email"
                className="input"
                autoComplete="email"
                value={s.email}
                onChange={(e) => set({ email: e.target.value })}
              />
            )}
          </Field>
          <Field id="f-phone" label="Phone" optional>
            {(aria) => (
              <input
                {...aria}
                maxLength={LIMITS.phone}
                type="tel"
                className="input"
                autoComplete="tel"
                value={s.phone}
                onChange={(e) => set({ phone: e.target.value })}
              />
            )}
          </Field>
        </div>
      </details>
    </div>
  );
}
