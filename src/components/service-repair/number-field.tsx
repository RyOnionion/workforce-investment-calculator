import { useEffect, useId, useState } from "react";

type NumberFieldProps = {
  label: string;
  value: number | null;
  onValue: (value: number | null) => void;
  hint?: string;
  suffix?: string;
  prefix?: string;
  placeholder?: string;
  nullable?: boolean;
  /** Show an empty field when the value is zero, so a blank worksheet stays quiet. */
  blankZero?: boolean;
  min?: number;
  testId?: string;
  /** Keep the label for assistive tech, but don't repeat a heading already on screen. */
  hideLabel?: boolean;
};

function isPartial(value: string): boolean {
  return value === "" || /^\d*\.?\d*$/.test(value);
}

function toText(value: number | null, blankZero: boolean): string {
  if (value == null) return "";
  if (blankZero && value === 0) return "";
  return String(value);
}

export function NumberField({
  label,
  value,
  onValue,
  hint,
  suffix,
  prefix,
  placeholder = "0",
  nullable = false,
  blankZero = false,
  min = 0,
  testId,
  hideLabel = false,
}: NumberFieldProps) {
  const id = useId();
  const [text, setText] = useState(() => toText(value, blankZero));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (focused) return;
    setText(toText(value, blankZero));
  }, [value, blankZero, focused]);

  function commit(next: string) {
    if (next.trim() === "" || next === ".") {
      onValue(nullable ? null : 0);
      return;
    }
    const parsed = Number(next);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(min, parsed);
    if (clamped !== value) onValue(nullable ? clamped : clamped);
  }

  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className={hideLabel ? "sr-only" : "mb-1 block text-sm font-medium text-ink"}>{label}</span>
      {hint ? <span className="mb-1.5 block text-xs leading-5 text-muted">{hint}</span> : null}
      <span className="relative block">
        {prefix ? (
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">
            {prefix}
          </span>
        ) : null}
        <input
          id={id}
          data-testid={testId}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (text.trim() === "" || text === ".") {
              onValue(nullable ? null : 0);
              setText(nullable ? "" : blankZero ? "" : "0");
              return;
            }
            const parsed = Number(text);
            if (!Number.isFinite(parsed)) {
              setText(toText(value, blankZero));
              return;
            }
            const clamped = Math.max(min, parsed);
            if (clamped !== value) onValue(clamped);
            setText(blankZero && clamped === 0 ? "" : String(clamped));
          }}
          onChange={(event) => {
            const next = event.target.value;
            if (!isPartial(next)) return;
            setText(next);
            commit(next);
          }}
          className={
            "h-11 w-full rounded-sm border border-line bg-sheet text-base text-ink tabular-nums " +
            "placeholder:text-faint " +
            (prefix ? "pl-7 " : "pl-3 ") +
            (suffix ? "pr-10" : "pr-3")
          }
        />
        {suffix ? (
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted">
            {suffix}
          </span>
        ) : null}
      </span>
    </label>
  );
}

type TextFieldProps = {
  label: string;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
  hint?: string;
};

export function TextField({ label, value, onValue, placeholder, hint }: TextFieldProps) {
  const id = useId();
  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {hint ? <span className="mb-1.5 block text-xs leading-5 text-muted">{hint}</span> : null}
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(event) => onValue(event.target.value)}
        className="h-11 w-full rounded-sm border border-line bg-sheet px-3 text-base text-ink placeholder:text-faint"
      />
    </label>
  );
}
