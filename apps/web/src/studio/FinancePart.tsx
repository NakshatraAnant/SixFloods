import {
  assets,
  BASE_DIALS,
  BASE_PLAN,
  claims,
  PLAN_LABEL,
  PLAN_MONTHS,
  type PlanDials,
  type PlanYear,
  planWith,
  runPlan,
} from '@game/records';
import { useMemo, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { CashCurve, lakh, YearBars } from './charts.tsx';
import { ScrollTable } from './fields.tsx';
import { rupees } from './words.ts';

interface Dial {
  id: keyof PlanDials;
  name: string;
  from: number;
  to: number;
  step: number;
  /** Shares are moved in whole percents. */
  scale: number;
  words: (value: number) => string;
}

const wholePercent = (value: number) => `${Math.round(value * 100)}%`;
const DIALS: Dial[] = [
  { id: 'volume', name: 'Copies sold', from: 40, to: 160, step: 5, scale: 100, words: (value) => `${wholePercent(value)} of the plan` },
  { id: 'price', name: 'Price of one copy', from: 1999, to: 6999, step: 100, scale: 1, words: rupees },
  { id: 'copyCost', name: 'Cost to make one copy', from: 600, to: 2400, step: 50, scale: 1, words: rupees },
  { id: 'marketing', name: 'Marketing', from: 0, to: 40, step: 1, scale: 100, words: (value) => `${wholePercent(value)} of revenue` },
  { id: 'overhead', name: 'Overheads', from: 50, to: 200, step: 5, scale: 100, words: (value) => `${wholePercent(value)} of the plan` },
  {
    id: 'delay',
    name: 'Sales begin late by',
    from: 0,
    to: 24,
    step: 1,
    scale: 1,
    words: (value) => (value === 1 ? '1 month' : `${value} months`),
  },
];

const BASE = runPlan(BASE_PLAN);

const ROWS: { name: string; of: (year: PlanYear) => number; total?: boolean }[] = [
  { name: 'Revenue', of: (year) => year.revenue },
  { name: 'Making the copies', of: (year) => -year.copyCosts },
  { name: 'Marketing', of: (year) => -year.marketing },
  { name: 'Overheads', of: (year) => -year.overheads },
  { name: 'EBITDA', of: (year) => year.ebitda, total: true },
  { name: 'Tools written off', of: (year) => -year.writtenOff },
  { name: 'Tax', of: (year) => -year.tax },
  { name: 'Profit', of: (year) => year.profit, total: true },
  { name: 'Money in minus money out', of: (year) => year.cashFlow },
];

const SHEET: { name: string; of: (year: PlanYear) => number; total?: boolean }[] = [
  { name: 'Money in the bank', of: ({ balance }) => balance.cash },
  { name: 'Owed by shops', of: ({ balance }) => balance.owedByShops },
  { name: 'Copies in stock', of: ({ balance }) => balance.stock },
  { name: 'Tools', of: ({ balance }) => balance.tools },
  { name: 'What the company has', of: ({ balance }) => assets(balance), total: true },
  { name: 'Tax still to pay', of: ({ balance }) => balance.taxOwed },
  { name: 'Money put in', of: ({ balance }) => balance.moneyIn },
  { name: 'Profits and losses so far', of: ({ balance }) => balance.profits },
  { name: 'Where it came from', of: ({ balance }) => claims(balance), total: true },
];

/** Five years of the business, for playing with the assumptions. */
export function FinancePart() {
  const [dials, setDials] = useState<PlanDials>(BASE_DIALS);
  const plan = useMemo(() => runPlan(planWith(dials)), [dials]);
  const changed = DIALS.some(({ id }) => dials[id] !== BASE_DIALS[id]);
  const { years, cash, peakNeed, peakMonth, npv, gap } = plan;
  const falling = peakMonth === PLAN_MONTHS;
  return (
    <>
      <div className="part-head">
        <h1>Finance</h1>
      </div>
      <p className="plan-label">{PLAN_LABEL}</p>
      <p>
        Every amount is in lakh of rupees: 1.0 is ₹1,00,000. The base case gives the results in your brief. The file{' '}
        <code>financial_model.py</code> was missing, so the figures behind it are worked back from those results. Others could give the same
        results, so check them before you rely on this.
      </p>

      <div className="plan">
        <form className="dials" aria-label="Assumptions">
          {DIALS.map(({ id, name, from, to, step, scale, words }) => (
            <div key={id} className="dial">
              <label htmlFor={`dial-${id}`}>{name}</label>
              <output htmlFor={`dial-${id}`}>{words(dials[id])}</output>
              <input
                id={`dial-${id}`}
                type="range"
                min={from}
                max={to}
                step={step}
                value={Math.round(dials[id] * scale)}
                aria-valuetext={words(dials[id])}
                onChange={(event) => setDials({ ...dials, [id]: Number(event.target.value) / scale })}
              />
            </div>
          ))}
          <Button onClick={() => setDials(BASE_DIALS)} why={changed ? null : 'This is the base case.'}>
            Back to the base case
          </Button>
        </form>

        <div className="outcome" aria-live="polite">
          <p>
            The company needs <strong>₹{lakh(peakNeed)} lakh</strong>{' '}
            {falling ? 'by the end of year 5, and more after that.' : `before it pays its own way, in month ${peakMonth}.`}
          </p>
          <p>
            The plan is worth <strong>{npv < 0 ? `−₹${lakh(-npv)}` : `₹${lakh(npv)}`} lakh</strong> today
            {npv < 0 ? ', which is less than nothing.' : '.'}
          </p>
          {changed && (
            <p className="note">
              In the base case it needs ₹{lakh(BASE.peakNeed)} lakh and is worth ₹{lakh(BASE.npv)} lakh.
            </p>
          )}
        </div>
      </div>

      <CashCurve cash={cash} base={changed ? BASE.cash : null} />
      <div className="side-by-side">
        <YearBars
          caption="Revenue, in ₹ lakh"
          values={years.map((year) => year.revenue)}
          base={changed ? BASE.years.map((year) => year.revenue) : null}
        />
        <YearBars
          caption="EBITDA, in ₹ lakh"
          values={years.map((year) => year.ebitda)}
          base={changed ? BASE.years.map((year) => year.ebitda) : null}
        />
      </div>
      {changed && <p className="note">The line across each bar is the base case.</p>}

      <YearTable caption="Five years, in ₹ lakh" rows={ROWS} years={years} copies />
      <p className="note">EBITDA is what is left of the revenue before tools are written off and tax is paid.</p>
      <YearTable caption="Balance sheet at the end of each year, in ₹ lakh" rows={SHEET} years={years} />
      <p className={gap < 0.001 ? 'ties' : 'why'}>
        {gap < 0.001
          ? 'Both sides agree in every month, so the balance sheet ties.'
          : 'The two sides do not agree, so something in the model is wrong.'}
      </p>

      <details className="numbers">
        <summary>What the base case assumes</summary>
        <dl className="facts">
          <dt>Copies sold</dt>
          <dd>{BASE_PLAN.copies.map((copies) => copies.toLocaleString('en-IN')).join(', ')} in years 1 to 5</dd>
          <dt>Price</dt>
          <dd>
            {rupees(BASE_PLAN.price)}, of which {wholePercent(BASE_PLAN.kept)} reaches the company
          </dd>
          <dt>Making one copy</dt>
          <dd>
            {rupees(BASE_PLAN.copyCost)}, paid {BASE_PLAN.stockMonths} months before it is sold
          </dd>
          <dt>Shops pay</dt>
          <dd>{BASE_PLAN.creditMonths === 1 ? '1 month' : `${BASE_PLAN.creditMonths} months`} after the sale</dd>
          <dt>Marketing</dt>
          <dd>{wholePercent(BASE_PLAN.marketing)} of revenue</dd>
          <dt>Overheads</dt>
          <dd>{BASE_PLAN.overheads.map(lakh).join(', ')} lakh in years 1 to 5</dd>
          <dt>Moulds and artwork</dt>
          <dd>
            {lakh(BASE_PLAN.tooling)} lakh in year 1, written off over {BASE_PLAN.toolingLife / 12} years
          </dd>
          <dt>Tax</dt>
          <dd>{wholePercent(BASE_PLAN.tax)} of profit, once earlier losses are used up</dd>
          <dt>Value today</dt>
          <dd>
            Money counts for {wholePercent(BASE_PLAN.discount)} less each year it has to be waited for. After year 5 the business is worth{' '}
            {BASE_PLAN.endMultiple} times that year’s EBITDA.
          </dd>
        </dl>
      </details>
    </>
  );
}

function YearTable({ caption, rows, years, copies = false }: { caption: string; rows: typeof ROWS; years: PlanYear[]; copies?: boolean }) {
  return (
    <ScrollTable label={caption}>
      <table className="year-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="unseen">Line</span>
            </th>
            {years.map((_, y) => (
              <th key={y} scope="col">
                Year {y + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {copies && (
            <tr>
              <th scope="row">Copies sold</th>
              {years.map((year, y) => (
                <td key={y}>{Math.round(year.copies).toLocaleString('en-IN')}</td>
              ))}
            </tr>
          )}
          {rows.map(({ name, of, total }) => (
            <tr key={name} className={total ? 'sum' : undefined}>
              <th scope="row">{name}</th>
              {years.map((year, y) => (
                <td key={y}>{lakh(of(year))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollTable>
  );
}
