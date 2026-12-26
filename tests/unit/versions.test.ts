import { PRESETS, type PresetId, RULES_1_0, USUAL_VERSION, versionAt, versionsFor } from '@game/data';
import { describe, expect, it } from 'vitest';

describe('versions of the rules', () => {
  it('keeps version 1.0 as the brief wrote it. A change belongs in a version of its own', () => {
    expect(RULES_1_0).toEqual({
      version: '1.0',
      minPlayers: 4,
      maxPlayers: 8,
      largeTableFrom: 7,
      floods: 6,
      firstFloodFloods: 4,
      steadingSupply: 8,
      stilthouseSupply: 5,
      sealSupply: 2,
      currentDeck: [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5],
      startingGrain: { varrun: 5, ishel: 3, ombrel: 2, tiska: 4, kesh: 5, maroun: 5, suvan: 5, yalde: 5 },
      startingGrainWithoutPowers: 5,
      startingHand: 3,
      openingSteadings: 2,
      slots: 3,
      slotsLargeTable: 4,
      maxSilt: 3,
      incomeGrain: 1,
      earlyRainsGrain: 1,
      reliefFromFlood: 2,
      reliefShare: 0.5,
      reliefGrain: 2,
      drawPerFlood: 3,
      worksRounds: 2,
      shortWorksRounds: 1,
      settleBaseCost: 1,
      raiseCost: 3,
      embankCost: 2,
      titheCost: 3,
      tithePoints: 2,
      tithesPerFlood: 1,
      gatherGrain: 2,
      gatherCards: 2,
      guildRow: 4,
      guildLimit: 4,
      guildCopies: 4,
      guildCost: {
        granaryLease: 3,
        drumTower: 3,
        scribesSeat: 2,
        springTide: 2,
        tenantsUnion: 2,
        fanCharter: 3,
        causeway: 3,
        siltRights: 3,
      },
      guildRefill: 'deck',
      granaryLeaseGrain: 1,
      drumTowerPoints: 1,
      scribesSeatCards: 1,
      springTideStrength: 4,
      tenantsUnionDiscount: 1,
      fanCharterPoints: 1,
      causewayPoints: 1,
      siltRightsGrain: 1,
      parleySeconds: 180,
      sealPoints: 3,
      oldBedStrength: 2,
      dryBedStrength: 0,
      deepBedStrength: 4,
      leveeStrength: 2,
      besideGrain: 1,
      stilthousePoints: 3,
      highStiltsPoints: 1,
      lostSteadingPoints: 1,
      siltByTier: [1, 1, 1, 2, 2],
      heavyWaterFactor: 2,
      handLimit: 8,
      varrunLeveeStrength: 3,
      varrunLeveePoints: 2,
      varrunLeveePointsLargeTable: 2,
      varrunFreeLevees: 1,
      ishelDiscount: 1,
      ombrelGrain: 1,
      tiskaSlides: 1,
      tiskaSlidesLargeTable: 1,
      keshSluice: 2,
      suvanLostSteadingPoints: 3,
      yaldeCards: 1,
      yaldeTurnsAfterTier: 2,
      propheciesDealt: 2,
      marounProphecies: 3,
      prophecyCopies: 3,
      prophecyMouthPoints: 6,
      prophecyCoastPoints: 4,
      endPointsPerSiltSteading: 1,
      endPointsPerSiltStilthouse: 2,
      grainPerPoint: 4,
    });
  });

  it('gives every version one name, used everywhere, and says what is different', () => {
    const all = Object.entries(PRESETS);
    for (const [id, { rules, note }] of all) {
      expect(rules.version).toBe(id);
      expect(note).toMatch(/\.$/);
    }
    expect(new Set(all.map(([, { label }]) => label)).size).toBe(all.length);
  });

  it('offers a version only at tables where it plays differently', () => {
    expect(versionsFor(6, '1.0')).not.toContain('1.1-candidate');
    expect(versionsFor(7, '1.0')).toContain('1.1-candidate');
    for (const players of [4, 5, 6, 7, 8]) expect(versionsFor(players)).toContain(USUAL_VERSION);
  });

  it('plays the usual version when the one chosen means nothing at this table, or is gone', () => {
    expect(versionAt('1.1-candidate', 8, '1.0')).toBe('1.1-candidate');
    expect(versionAt('1.1-candidate', 4, '1.0')).toBe('1.0');
    expect(versionAt('thrown-away' as PresetId, 8)).toBe(USUAL_VERSION);
  });
});
