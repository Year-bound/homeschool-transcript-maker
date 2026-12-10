import type { ReactNode } from "react";

type IconName = "tick" | "plus" | "delete" | "info" | "download" | "pencil" | "eye" | "close";

const PATHS: Record<IconName, string> = {
  tick: "M4 10.5l4 4 8-9",
  plus: "M10 4v12M4 10h12",
  delete: "M5 6h10M8 6V4.5h4V6M6.5 6l.7 9.5h5.6l.7-9.5",
  info: "M10 9v5M10 6.2v.1M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z",
  download: "M10 3.5v9M6 9l4 4 4-4M4 16.5h12",
  pencil: "M12.5 4.5l3 3L8 15H5v-3z",
  eye: "M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  close: "M5 5l10 10M15 5L5 15",
};

/** Decorative icon (hidden from screen readers). */
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false" className="icon">
      <path d={PATHS[name]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function NoteLine({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className="note">
      <span aria-hidden="true" className="note-mark">
        !
      </span>
      <span>{children}</span>
    </p>
  );
}

type FieldProps = {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string | null;
  note?: string | null;
  children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
  className?: string;
};

/** Label + control + hint/error, with the messages tied to the control. */
export function Field({ id, label, optional, hint, error, note, children, className = "" }: FieldProps) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`, note && `${id}-note`].filter(Boolean).join(" ");
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id} className="label">
        {label}
        {optional && <span className="optional"> · Optional</span>}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined })}
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="error">
          {error}
        </p>
      )}
      {note && <NoteLine id={`${id}-note`}>{note}</NoteLine>}
    </div>
  );
}

type SegmentedProps<T extends string> = {
  name: string;
  legend: string;
  hideLegend?: boolean;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
};

/** A row of radio buttons styled as a segmented control (arrow keys move between options). */
export function Segmented<T extends string>({ name, legend, hideLegend, value, options, onChange, className = "" }: SegmentedProps<T>) {
  return (
    <fieldset className={`segmented-wrap ${className}`}>
      <legend className={hideLegend ? "sr-only" : "label"}>{legend}</legend>
      <div className="segmented">
        {options.map((o) => (
          <label key={o.value} className={o.value === value ? "seg seg-on" : "seg"}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
