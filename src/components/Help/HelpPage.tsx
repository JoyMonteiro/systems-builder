import type { ReactNode } from 'react';

interface Props {
  onClose: () => void;
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-slate-100 px-1 font-mono text-[0.9em]">{children}</code>
);

const Msg = ({ children }: { children: ReactNode }) => (
  <span className="rounded border border-amber-300 bg-amber-50 px-1 text-amber-900">{children}</span>
);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Table({ rows }: { rows: [string, string, string, string][] }) {
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b text-slate-500">
          <th className="py-1 pr-3 font-normal">Item</th>
          <th className="py-1 pr-3 font-normal">Kind</th>
          <th className="py-1 pr-3 font-normal">Equation</th>
          <th className="py-1 font-normal">Units</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, kind, eqn, units]) => (
          <tr key={name} className="border-b border-slate-100 align-top">
            <td className="py-1 pr-3">
              <Code>{name}</Code>
            </td>
            <td className="py-1 pr-3">{kind}</td>
            <td className="py-1 pr-3">
              <Code>{eqn}</Code>
            </td>
            <td className="py-1">
              <Code>{units}</Code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function HelpPage({ onClose }: Props) {
  return (
    <div className="h-full overflow-y-auto">
      <article className="mx-auto max-w-3xl space-y-8 px-6 py-6 text-sm leading-relaxed text-slate-800">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Help</h1>
          <button type="button" className="rounded border px-2 py-1 hover:bg-slate-100" onClick={onClose}>
            Back to the model
          </button>
        </div>

        <Section title="Stocks, flows, parameters, links">
          <p>
            A <strong>stock</strong> is something that accumulates, such as the heat content <Code>H</Code> of the
            surface. You give it units and an initial value. You never write its equation: it changes by its inflows
            minus its outflows, and the app writes that for you.
          </p>
          <p>
            A <strong>flow</strong> fills or drains a stock. Every flow has a rate equation and units. Anything you
            compute along the way lives inside the rate equation. Temperature is not a node: write it inside the
            equation, e.g. <Code>sigma*(H/C)^4</Code>.
          </p>
          <p>
            A <strong>parameter</strong> is either <em>fixed</em> (its equation is a single number, such as{' '}
            <Code>5.67e-8</Code>) or a <em>relationship</em> (its equation uses stocks and other parameters).
          </p>
          <p>
            A <strong>link</strong> runs from a stock or parameter to a flow or a relationship parameter. It says the
            equation at its end uses the item at its start. Mark its polarity as <em>same</em> (more of one gives more
            of the other) or <em>opposite</em>. The sign names feedback loops, so a link from a fixed parameter,
            which can't be part of a loop, has none.
          </p>
        </Section>

        <Section title="Writing equations">
          <p>
            Use names as they appear on the diagram, with <Code>_</Code> for spaces. Case doesn't matter:{' '}
            <Code>H</Code> and <Code>h</Code> are the same name, so the examples here write <Code>H</Code> and{' '}
            <Code>C</Code>. Spaces and
            hyphens become <Code>_</Code>, any other character that isn't a letter or a digit becomes <Code>_</Code>,
            and a name that starts with a digit gets <Code>_</Code> in front. Greek and Latin letters are kept; other
            scripts may not work in equations yet. For example, “Heat content” is <Code>heat_content</Code>, “2nd box” is <Code>_2nd_box</Code>, and “σ” stays{' '}
            <Code>σ</Code>.
          </p>
          <p>
            Operators: <Code>+ - * / ^</Code>. Functions: <Code>MIN MAX IF THEN ELSE SIN COS EXP LN SQRT ABS</Code>.
          </p>
          <p>Every name you use in an equation needs a link drawn from it to the item whose equation it is.</p>
        </Section>

        <Section title="Writing units">
          <p>
            Examples: <Code>W/m^2</Code>, <Code>K^4</Code>, <Code>W*Year/m^2</Code>, <Code>m^3/Day</Code>,{' '}
            <Code>dimensionless</Code>. Write powers with <Code>^</Code>. <Code>J</Code> is <Code>W*s</Code>.
          </p>
          <p>
            A flow's units are its stock's units per time unit. With a time unit of Year, a flow into{' '}
            <Code>H</Code> (in <Code>W*Year/m^2</Code>) comes out in <Code>W/m^2</Code>.
          </p>
          <p>
            The time unit belongs to the model. Click empty canvas to see the model's settings in the side panel:
            time units (Year, Day, <Code>s</Code>, …), start, stop and time step. A flow's panel shows what its units
            should be and has a link to change the time units.
          </p>
          <p>
            A number that has units (200 K, 280 K) is a fixed parameter with those units, not a bare number in an
            equation.
          </p>
        </Section>

        <Section title="The messages">
          <p>
            <Msg>This must come out in W/m². It doesn't. Which term is off?</Msg> (for a flow:{' '}
            <Msg>This flow must come out in W/m². It doesn't. Which term is off?</Msg>) means the units of the
            equation don't match the units you gave the item. It never names the wrong term: work out the units of
            each term yourself and find the one that doesn't fit.
          </p>
          <p>
            If you are stuck, click <Msg>What did it come to?</Msg>. It shows the units the equation actually
            produced, e.g. <Msg>It came to W·Year/m².</Msg> Compare that with what it should be.
          </p>
          <p>
            Other unit messages: <Msg>This must have units. Give it some.</Msg>,{' '}
            <Msg>This flow fills or drains H, so it must come out in W·Year/m² per Year. Change the units you gave it, or the model's time units.</Msg>{' '}
            and <Msg>Two things added or subtracted here have different units. Which ones?</Msg> Unit messages don't
            stop a run.
          </p>
          <p>
            Messages about names and links: <Msg>Another item already has this name.</Msg>,{' '}
            <Msg>This needs a name.</Msg>,{' '}
            <Msg>This equation uses albedo, but nothing in the model has that name.</Msg>,{' '}
            <Msg>This equation uses albedo, but you drew no link from it.</Msg>,{' '}
            <Msg>absorbed is a flow. Equations use stocks and parameters, not flows.</Msg>,{' '}
            <Msg>You drew a link from albedo, but the equation doesn't use it.</Msg> and{' '}
            <Msg>A fixed parameter is a single number.</Msg>{' '}
            Under a missing link, <strong>Add the link</strong> draws it for you.
          </p>
          <p>
            Messages about equations: <Msg>This equation can't be read. Check for a missing bracket or operator.</Msg>{' '}
            and <Msg>The engine couldn't check this. Check the equation and units.</Msg>
          </p>
          <p>
            Before a run, the run panel lists what is missing, e.g. <Msg>Add at least one stock.</Msg>,{' '}
            <Msg>An item has no name.</Msg>, <Msg>Two items are both called albedo.</Msg>,{' '}
            <Msg>emitted has no equation yet.</Msg>, <Msg>emitted doesn't fill or drain any stock.</Msg>,{' '}
            <Msg>albedo is a fixed parameter but isn't a number.</Msg>,{' '}
            <Msg>The time step must be more than zero.</Msg>, <Msg>Stop must be after start.</Msg> or{' '}
            <Msg>Give the time a unit (e.g. Year).</Msg>
          </p>
          <p>
            If a run fails anyway, the run panel says{' '}
            <Msg>The model can't run yet. Fix the items marked in amber first.</Msg>
          </p>
          <p>
            In the loop list, <Msg>Sign unknown</Msg> means at least one link in the loop has no polarity yet. Mark
            every link in the loop as same or opposite and the loop shows as Reinforcing or Balancing.
          </p>
        </Section>

        <Section title="Ice two ways">
          <p>
            Start from the energy-balance model: stock <Code>H</Code> in <Code>W*Year/m^2</Code>, heat capacity{' '}
            <Code>C</Code> in <Code>W*Year/(m^2*K)</Code>, <Code>sigma</Code> in <Code>W/(m^2*K^4)</Code>, time unit
            Year, and <Code>absorbed = S/4*(1-albedo)</Code> in <Code>W/m^2</Code>. Temperature is <Code>H/C</Code>,
            in K. Now let ice set the albedo, in two ways.
          </p>

          <h3 className="font-semibold">(a) Ice as a stock</h3>
          <p>
            Ice cover is a stock (a fraction, <Code>dimensionless</Code>) with its own inflow and outflow, each in{' '}
            <Code>1/Year</Code>. Ice grows when it is colder than <Code>t_ice</Code> and melts when it is warmer.
          </p>
          <Table
            rows={[
              ['ice', 'stock', 'initial value 0.1', 'dimensionless'],
              ['freezing', 'flow into ice', 'k*MAX(0, t_ice - H/C)*(1 - ice)', '1/Year'],
              ['melting', 'flow out of ice', 'k*MAX(0, H/C - t_ice)*ice', '1/Year'],
              ['k', 'fixed parameter', '0.1', '1/(K*Year)'],
              ['t_ice', 'fixed parameter', '263', 'K'],
              ['albedo', 'relationship parameter', 'albedo_open + (albedo_ice - albedo_open)*ice', 'dimensionless'],
              ['albedo_open', 'fixed parameter', '0.25', 'dimensionless'],
              ['albedo_ice', 'fixed parameter', '0.6', 'dimensionless'],
            ]}
          />
          <p>
            Units: <Code>H/C</Code> is K, so <Code>k</Code> times a temperature difference is{' '}
            <Code>1/(K*Year)*K = 1/Year</Code>, the stock's units per Year. Links: from <Code>k</Code>, <Code>t_ice</Code>,{' '}
            <Code>H</Code>, <Code>C</Code> and <Code>ice</Code> to both flows (<Code>H</Code> → <Code>melting</Code>{' '}
            same, <Code>H</Code> → <Code>freezing</Code> opposite); from <Code>ice</Code>, <Code>albedo_open</Code>{' '}
            and <Code>albedo_ice</Code> to <Code>albedo</Code>; and from <Code>albedo</Code> to <Code>absorbed</Code>.{' '}
            <Code>S</Code> and the other links of the energy-balance model stay as they are.
          </p>
          <p>
            The loop: <Code>H</Code> → <Code>melting</Code> (same) → <Code>ice</Code> (a flow out of it: opposite) →{' '}
            <Code>albedo</Code> (same) → <Code>absorbed</Code> (opposite) → <Code>H</Code> (a flow into it: same). Two
            opposites make it <strong>reinforcing</strong>: warmer, less ice, darker surface, warmer still. It runs
            through two stocks, <Code>H</Code> and <Code>ice</Code>, so the ice lags the temperature. Other loops appear in the loop list too, e.g. the balancing
            loop <Code>ice</Code> → <Code>melting</Code> (same) → <Code>ice</Code> (opposite): more ice, more melting.
          </p>

          <h3 className="font-semibold">(b) Ice as a relationship</h3>
          <p>
            Ice cover is a relationship parameter computed from <Code>H</Code>: full ice below <Code>t_ice</Code>, none
            above <Code>t_ice + delta_t</Code>, a straight line in between.
          </p>
          <Table
            rows={[
              ['ice', 'relationship parameter', 'MIN(1, MAX(0, (t_ice + delta_t - H/C)/delta_t))', 'dimensionless'],
              ['t_ice', 'fixed parameter', '263', 'K'],
              ['delta_t', 'fixed parameter', '20', 'K'],
              ['albedo', 'relationship parameter', 'albedo_open + (albedo_ice - albedo_open)*ice', 'dimensionless'],
              ['albedo_open', 'fixed parameter', '0.25', 'dimensionless'],
              ['albedo_ice', 'fixed parameter', '0.6', 'dimensionless'],
            ]}
          />
          <p>
            Units: <Code>t_ice + delta_t - H/C</Code> is K, divided by <Code>delta_t</Code> in K gives{' '}
            <Code>dimensionless</Code>. Links run from <Code>H</Code>, <Code>C</Code>, <Code>t_ice</Code> and{' '}
            <Code>delta_t</Code> to <Code>ice</Code>; from <Code>ice</Code>, <Code>albedo_open</Code> and{' '}
            <Code>albedo_ice</Code> to <Code>albedo</Code>; and from <Code>albedo</Code> to <Code>absorbed</Code>.{' '}
            <Code>S</Code> and the other links of the energy-balance model stay as they are.
          </p>
          <p>
            The loop: <Code>H</Code> → <Code>ice</Code> (opposite) → <Code>albedo</Code> (same) → <Code>absorbed</Code>{' '}
            (opposite) → <Code>H</Code> (same). Again two opposites: <strong>reinforcing</strong>. It runs through one
            stock, so the ice follows the temperature at once.
          </p>
          <p>
            In both, the albedo is no longer a fixed parameter but a relationship: link <Code>albedo</Code> to{' '}
            <Code>absorbed</Code> with polarity opposite.
          </p>
        </Section>
      </article>
    </div>
  );
}
