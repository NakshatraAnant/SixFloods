/** The founder's studio counts wins the same way. */
export { differs, type Rate, rateOf } from '@game/records';

/** Counts by value, such as "score 48: 12 players". */
export type Histogram = Record<number, number>;

export function entries(histogram: Histogram): [value: number, count: number][] {
  return Object.entries(histogram)
    .map(([value, count]): [number, number] => [Number(value), count])
    .sort((a, b) => a[0] - b[0]);
}

export function total(histogram: Histogram): number {
  return Object.values(histogram).reduce((sum, count) => sum + count, 0);
}

export function mean(histogram: Histogram): number {
  const n = total(histogram);
  return n === 0 ? 0 : entries(histogram).reduce((sum, [value, count]) => sum + value * count, 0) / n;
}

export function deviation(histogram: Histogram): number {
  const n = total(histogram);
  if (n === 0) return 0;
  const m = mean(histogram);
  return Math.sqrt(entries(histogram).reduce((sum, [value, count]) => sum + (value - m) ** 2 * count, 0) / n);
}

/** The value below which a given share of the counts lie. 0.5 is the median. */
export function quantile(histogram: Histogram, share: number): number {
  const target = total(histogram) * share;
  let seen = 0;
  let last = 0;
  for (const [value, count] of entries(histogram)) {
    seen += count;
    last = value;
    if (seen >= target) return value;
  }
  return last;
}
