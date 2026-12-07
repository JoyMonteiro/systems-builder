import { useState } from 'react';

/** A number field that writes to the store only when its text is a finite number, so "", "-" or "0." mid-edit never writes NaN. */
export function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // Changed outside this field (undo, import): show it.
    setSeen(value);
    if (Number(text) !== value) setText(String(value));
  }
  return (
    <label className="flex items-center gap-1">
      {label}
      <input
        className="w-20 rounded border px-1"
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const t = e.target.value.trim();
          const v = Number(t);
          if (t !== '' && Number.isFinite(v)) {
            setSeen(v);
            onChange(v);
          }
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  );
}
