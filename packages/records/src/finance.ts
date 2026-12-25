/** One lakh is 100,000. Every amount in the plan's results is in lakh of rupees. */
export const LAKH = 100_000;
export const PLAN_YEARS = 5;
const MONTHS = 12;
export const PLAN_MONTHS = PLAN_YEARS * MONTHS;

/** Always shown beside the figures. */
export const PLAN_LABEL = 'Planning assumptions, not a forecast.';

export interface Plan {
  /** Copies sold in each year when sales begin on time. */
  copies: readonly number[];
  /** What a buyer pays for one copy, in rupees. */
  price: number;
  /** The part of that price which reaches the company, after shops, tax and delivery. */
  kept: number;
  /** What one copy costs to make and bring to the warehouse, in rupees. */
  copyCost: number;
  /** Marketing, as a share of revenue. */
  marketing: number;
  /** Everything else it takes to run the company, by year, in lakh. */
  overheads: readonly number[];
  /** Sales begin this many months late. Overheads do not wait. */
  delay: number;
  /** Spent on moulds, tools and artwork, in lakh, over the months before the first sale. */
  tooling: number;
  toolingMonths: number;
  /** Tools are written off evenly over this many months, once they are all paid for. */
  toolingLife: number;
  /** Copies are paid for this many months before they are sold. */
  stockMonths: number;
  /** Shops pay this many months after the sale. */
  creditMonths: number;
  /** Tax on profit, once earlier losses are used up. It is paid in the month after the year ends. */
  tax: number;
  /** What money is expected to earn in a year when it is tied up in something this uncertain. */
  discount: number;
  /** What the business is worth after the last year, as a multiple of that year's EBITDA. */
  endMultiple: number;
}

/**
 * The base case. `financial_model.py` was not in the project folder, so these inputs are worked back from the
 * results the brief gives for it. Other inputs could give the same results: put the real ones here when they turn up.
 */
export const BASE_PLAN: Plan = {
  copies: [0, 5984, 10142, 14357, 19244],
  price: 3999,
  kept: 0.7,
  copyCost: 1250,
  marketing: 0.18,
  overheads: [55, 63, 81, 106.5, 123.4],
  delay: 0,
  tooling: 18.5,
  toolingMonths: 12,
  toolingLife: 48,
  stockMonths: 4,
  creditMonths: 1,
  tax: 0.25,
  discount: 0.3,
  endMultiple: 5,
};

/** What the brief says the Python model gives, in lakh of rupees. */
export const PYTHON_BASE_CASE = {
  revenue: [0, 167.5, 283.9, 401.9, 538.7],
  ebitda: [-55, -0.4, 25, 43.6, 77.8],
  peakNeed: 138.6,
  npv: 23.9,
} as const;

export interface BalanceSheet {
  cash: number;
  owedByShops: number;
  stock: number;
  tools: number;
  taxOwed: number;
  /** Everything put into the company so far. */
  moneyIn: number;
  /** Profits and losses added up. */
  profits: number;
}

export interface PlanYear {
  copies: number;
  revenue: number;
  copyCosts: number;
  marketing: number;
  overheads: number;
  /** What is left before tools are written off and tax is paid. */
  ebitda: number;
  writtenOff: number;
  tax: number;
  profit: number;
  /** Money in less money out, before anything is put into the company. */
  cashFlow: number;
  balance: BalanceSheet;
}

export interface PlanResult {
  years: PlanYear[];
  /** Money in less money out since the start, at the end of each month, before anything is put in. */
  cash: number[];
  /** The deepest point of that curve: what has to be found before the plan pays for itself. */
  peakNeed: number;
  /** The month it is reached, counted from 1. Zero if the plan never needs money. */
  peakMonth: number;
  /** What the plan is worth today: every month's cash and the end value, discounted. */
  npv: number;
  /** The largest difference between the two sides of any month's balance sheet. It must be nothing but rounding. */
  gap: number;
}

export const assets = (sheet: BalanceSheet) => sheet.cash + sheet.owedByShops + sheet.stock + sheet.tools;
export const claims = (sheet: BalanceSheet) => sheet.taxOwed + sheet.moneyIn + sheet.profits;

/**
 * The plan, month by month. Money, stock, debts and profit are each added up from their own flows,
 * so that the balance sheet is a real check and not true by construction.
 */
export function runPlan(plan: Plan): PlanResult {
  /** Copies sold in a month, counted from 0. Sales after the last year go on at its rate. */
  const sold = (month: number) => {
    const planned = month - plan.delay;
    if (planned < 0) return 0;
    return (plan.copies[Math.min(PLAN_YEARS - 1, Math.floor(planned / MONTHS))] ?? 0) / MONTHS;
  };
  const revenueIn = (month: number) => (month < 0 ? 0 : (sold(month) * plan.price * plan.kept) / LAKH);
  const costOf = (copies: number) => (copies * plan.copyCost) / LAKH;

  const sheet: BalanceSheet = { cash: 0, owedByShops: 0, stock: 0, tools: 0, taxOwed: 0, moneyIn: 0, profits: 0 };
  const years: PlanYear[] = [];
  const cash: number[] = [];
  let running = 0;
  let losses = 0;
  let npv = 0;
  let gap = 0;

  for (let y = 0; y < PLAN_YEARS; y++) {
    const year = { copies: 0, revenue: 0, copyCosts: 0, marketing: 0, overheads: 0, writtenOff: 0, cashFlow: 0 };
    let tax = 0;
    for (let m = 0; m < MONTHS; m++) {
      const month = y * MONTHS + m;

      // What was earned and used up this month, whether or not it has been paid.
      const copies = sold(month);
      const revenue = revenueIn(month);
      const copyCosts = costOf(copies);
      const marketing = revenue * plan.marketing;
      const overheads = (plan.overheads[y] ?? 0) / MONTHS;
      const writtenOff = month >= plan.toolingMonths && month < plan.toolingMonths + plan.toolingLife ? plan.tooling / plan.toolingLife : 0;

      // What was paid this month. The first copies are paid for as soon as the plan begins, if they are needed that early.
      const received = revenueIn(month - plan.creditMonths);
      let ordered = sold(month + plan.stockMonths);
      if (month === 0) for (let early = 0; early < plan.stockMonths; early++) ordered += sold(early);
      const printing = costOf(ordered);
      const tooling = month < plan.toolingMonths ? plan.tooling / plan.toolingMonths : 0;
      const taxPaid = m === 0 ? sheet.taxOwed : 0;

      if (m === MONTHS - 1) {
        // Tax is worked out on the whole year, after earlier losses.
        const result =
          year.revenue +
          revenue -
          (year.copyCosts + copyCosts) -
          (year.marketing + marketing) -
          (year.overheads + overheads) -
          (year.writtenOff + writtenOff);
        tax = Math.max(0, result - losses) * plan.tax;
        losses = Math.max(0, losses - result);
      }
      const taxDue = m === MONTHS - 1 ? tax : 0;

      const flow = received - printing - marketing - overheads - tooling - taxPaid;
      running += flow;
      cash.push(running);
      npv += flow / (1 + plan.discount) ** ((month + 1) / MONTHS);

      // Whatever is missing is put in, so that the company never owes its bank.
      const putIn = Math.max(0, -(sheet.cash + flow));
      sheet.cash += flow + putIn;
      sheet.moneyIn += putIn;
      sheet.owedByShops += revenue - received;
      sheet.stock += printing - copyCosts;
      sheet.tools += tooling - writtenOff;
      sheet.taxOwed += taxDue - taxPaid;
      sheet.profits += revenue - copyCosts - marketing - overheads - writtenOff - taxDue;
      gap = Math.max(gap, Math.abs(assets(sheet) - claims(sheet)));

      year.copies += copies;
      year.revenue += revenue;
      year.copyCosts += copyCosts;
      year.marketing += marketing;
      year.overheads += overheads;
      year.writtenOff += writtenOff;
      year.cashFlow += flow;
    }
    const ebitda = year.revenue - year.copyCosts - year.marketing - year.overheads;
    years.push({ ...year, ebitda, tax, profit: ebitda - year.writtenOff - tax, balance: { ...sheet } });
  }

  const last = years[PLAN_YEARS - 1]!;
  npv += (Math.max(0, last.ebitda) * plan.endMultiple) / (1 + plan.discount) ** PLAN_YEARS;
  const deepest = Math.min(0, ...cash);
  return { years, cash, peakNeed: -deepest, peakMonth: deepest < 0 ? cash.indexOf(deepest) + 1 : 0, npv, gap };
}

/** What the sliders of the studio change, each on its own. */
export interface PlanDials {
  /** Copies sold, as a share of the plan. */
  volume: number;
  price: number;
  copyCost: number;
  marketing: number;
  /** Overheads, as a share of the plan. */
  overhead: number;
  delay: number;
}

export const BASE_DIALS: PlanDials = {
  volume: 1,
  price: BASE_PLAN.price,
  copyCost: BASE_PLAN.copyCost,
  marketing: BASE_PLAN.marketing,
  overhead: 1,
  delay: BASE_PLAN.delay,
};

export function planWith(dials: PlanDials): Plan {
  return {
    ...BASE_PLAN,
    copies: BASE_PLAN.copies.map((copies) => copies * dials.volume),
    price: dials.price,
    copyCost: dials.copyCost,
    marketing: dials.marketing,
    overheads: BASE_PLAN.overheads.map((amount) => amount * dials.overhead),
    delay: dials.delay,
  };
}
