/** Colour of the mark on an item with something to check (the notes are amber too). */
export const MARK_COLOUR = '#f59e0b';

/** A small amber dot on the top-right corner of a stock or parameter that has something to check. */
export function IssueMark() {
  return (
    <span
      role="img"
      aria-label="Something to check"
      className="pointer-events-none absolute -right-1.5 -top-1.5 block h-3 w-3 rounded-full ring-2 ring-white"
      style={{ background: MARK_COLOUR }}
    />
  );
}
