import { useState } from 'react';

interface Props {
  text: string;
  /** A second line (what a unit check came to), shown only after the student deliberately clicks for it. */
  detail?: string;
  /** A one-click fix, such as drawing a missing link. */
  action?: { label: string; onClick(): void };
}

export function IssueNote({ text, detail, action }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-sm text-amber-900">
      <p>{text}</p>
      {action && (
        <button
          type="button"
          className="mt-1 rounded border border-amber-400 bg-white px-1.5 py-0.5 text-xs hover:bg-amber-100"
          onClick={action.onClick}
        >
          {action.label}
        </button>
      )}
      {detail &&
        (open ? (
          <p className="mt-1 text-amber-800">{detail}</p>
        ) : (
          <button type="button" className="mt-1 text-xs underline" onClick={() => setOpen(true)}>
            What did it come to?
          </button>
        ))}
    </div>
  );
}
