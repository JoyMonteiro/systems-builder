export const UNIT_TABLE_XML =
  '<model_units><unit name="Joule"><eqn>Watt*second</eqn><alias>J</alias></unit><unit name="Watt"><alias>W</alias></unit><unit name="second"><alias>s</alias></unit></model_units>';

const SUPER: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻',
};

/** Display form of unit text: `^2` → ², `^-1` → ⁻¹, `*` → ·. The stored text is never changed. */
export function formatUnits(u: string): string {
  return u
    .replace(/\^(-?\d+)/g, (_m, p: string) => [...p].map((c) => SUPER[c]).join(''))
    .replace(/\*/g, '·');
}
