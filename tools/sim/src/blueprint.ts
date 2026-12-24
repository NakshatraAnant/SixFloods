import type { HouseId } from '@game/data';

/**
 * What the blueprint's own simulator (written in C) reported for version 1.0, with two actions a
 * flood at every table size and random guild refills. Win rates are in percent.
 */
export const BLUEPRINT: Record<number, { houses: Record<HouseId, number>; meanScore: number }> = {
  4: {
    houses: { varrun: 25.7, ishel: 27.5, ombrel: 24.0, tiska: 22.6, kesh: 24.9, maroun: 26.0, suvan: 24.6, yalde: 24.6 },
    meanScore: 43.2,
  },
  6: {
    houses: { varrun: 16.7, ishel: 17.2, ombrel: 15.7, tiska: 14.7, kesh: 17.3, maroun: 17.2, suvan: 17.1, yalde: 17.4 },
    meanScore: 48.7,
  },
  8: {
    houses: { varrun: 15.0, ishel: 12.8, ombrel: 11.4, tiska: 10.4, kesh: 12.7, maroun: 12.7, suvan: 12.6, yalde: 12.3 },
    meanScore: 49.4,
  },
};

/** How close is close enough: 10 percent of the mean score, 0.15 of a fair share for a House. */
export const SCORE_TOLERANCE = 0.1;
export const HOUSE_TOLERANCE = 0.15;
