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

type Powers = Map<string, number>;

/**
 * Parses unit text such as `W*Year/m^2` or `J/(m^2*s)` into names and powers; null if it isn't that
 * simple form. `1` and `dimensionless` have no names.
 */
function parseUnits(text: string): Powers | null {
  const tokens = text.match(/[A-Za-z_À-￿][\wÀ-￿]*|-?\d+(?:\.\d+)?|[*/^()]|\S/g) ?? [];
  let i = 0;
  const out = (): Powers | null => {
    let acc = factor();
    if (!acc) return null;
    while (tokens[i] === '*' || tokens[i] === '/') {
      const op = tokens[i++];
      const rhs = factor();
      if (!rhs) return null;
      acc = combine(acc, rhs, op === '*' ? 1 : -1);
    }
    return acc;
  };
  const factor = (): Powers | null => {
    let base: Powers | null;
    const t = tokens[i++];
    if (t === undefined) return null;
    if (t === '(') {
      base = out();
      if (tokens[i++] !== ')') return null;
    } else if (t === '1' || t.toLowerCase() === 'dimensionless') base = new Map();
    else if (/^[A-Za-z_À-￿]/.test(t)) base = new Map([[t, 1]]);
    else return null;
    if (base && tokens[i] === '^') {
      i++;
      const p = Number(tokens[i++]);
      if (!Number.isInteger(p)) return null;
      base = new Map([...base].map(([k, v]) => [k, v * p]));
    }
    return base;
  };
  const result = out();
  return result && i === tokens.length ? result : null;
}

function combine(a: Powers, b: Powers, sign: 1 | -1): Powers {
  const out = new Map(a);
  for (const [k, v] of b) out.set(k, (out.get(k) ?? 0) + sign * v);
  return out;
}

function writeUnits(p: Powers): string {
  const term = (k: string, v: number) => (v === 1 ? k : `${k}^${v}`);
  const num = [...p].filter(([, v]) => v > 0).map(([k, v]) => term(k, v));
  const den = [...p].filter(([, v]) => v < 0).map(([k, v]) => term(k, -v));
  if (num.length === 0 && den.length === 0) return 'dimensionless';
  const top = num.length ? num.join('*') : '1';
  if (den.length === 0) return top;
  return `${top}/${den.length === 1 ? den[0] : `(${den.join('*')})`}`;
}

/**
 * A stock's units per the time unit, with the time unit cancelled where it appears by the same name:
 * `W*Year/m^2` per `Year` is `W/m^2`, `J` per `s` is `J/s`. Unit text this can't read gives `{units} per {time}`.
 * Display form (`formatUnits`) applied.
 */
export function unitsPerTime(units: string, time: string): string {
  const u = parseUnits(units);
  const t = parseUnits(time);
  if (!u || !t) return `${formatUnits(units)} per ${formatUnits(time)}`;
  return formatUnits(writeUnits(combine(u, t, -1)));
}
