import { useState } from 'react';

interface Props {
  text: string;
  /** A second line, shown only after the student deliberately clicks "show more". */
  detail?: string;
}

export function IssueNote({ text, detail }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-sm text-amber-900">
      <p>{text}</p>
      {detail &&
        (open ? (
          <p className="mt-1 text-amber-800">{detail}</p>
        ) : (
          <button type="button" className="mt-1 text-xs underline" onClick={() => setOpen(true)}>
            show more
          </button>
        ))}
    </div>
  );
}
