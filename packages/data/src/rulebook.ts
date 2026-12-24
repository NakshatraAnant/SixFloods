import { ACTION_LIST, ACTION_TEXT } from './actions.ts';
import { DISTRICT_COUNT, DISTRICT_NAMES, SIDE_NAMES, TIER_COUNT, TIER_NUMERALS } from './board.ts';
import { GUILD, GUILD_LIST, OMEN_LIST, PROPHECY_LIST } from './cards.ts';
import { HOUSE_LIST } from './houses.ts';
import { cardCounts, SCORE_TRACK } from './parts.ts';
import { ONE_SENTENCE, PRODUCT_NAME } from './product.ts';
import { type Rules, reliefThreshold } from './rules.ts';
import { capital, count, listOf, number, plural } from './words.ts';

/** Drawings the rulebook asks for. Each is drawn once, in packages/ui, for the screen and for print. */
export type FigureId = 'delta' | 'pieces' | 'turning' | 'junction' | 'harvest' | 'example';

/** Text may hold **strong words** and [links](section-id) to another rule. */
export type RuleBlock =
  | { kind: 'text'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'steps'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'question'; ask: string; answer: string }
  | { kind: 'figure'; figure: FigureId; caption: string }
  | { kind: 'houses' };

export interface RuleSection {
  /** Used in links and addresses, so it should not change. */
  id: string;
  title: string;
  blocks: RuleBlock[];
  parts: RuleSection[];
}

const text = (t: string): RuleBlock => ({ kind: 'text', text: t });
const note = (t: string): RuleBlock => ({ kind: 'note', text: t });
const list = (...items: string[]): RuleBlock => ({ kind: 'list', items });
const steps = (...items: string[]): RuleBlock => ({ kind: 'steps', items });
const table = (head: string[], rows: string[][]): RuleBlock => ({ kind: 'table', head, rows });
const ask = (question: string, answer: string): RuleBlock => ({ kind: 'question', ask: question, answer });
const figure = (id: FigureId, caption: string): RuleBlock => ({ kind: 'figure', figure: id, caption });

function section(id: string, title: string, blocks: RuleBlock[], parts: RuleSection[] = []): RuleSection {
  return { id, title, blocks, parts };
}

const points = (n: number) => count(n, 'point');
const steadings = (n: number) => `${number(n)} ${plural(n, 'steading')}`;

/** "tiers I to III", "tier V". */
function tiers(list_: number[]): string {
  const [first, last] = [list_[0]!, list_[list_.length - 1]!];
  const numeral = (t: number) => TIER_NUMERALS[t - 1]!;
  return list_.length === 1 ? `tier ${numeral(first)}` : `tiers ${numeral(first)} ${list_.length === 2 ? 'and' : 'to'} ${numeral(last)}`;
}

/** "1 to the flooded district in tiers I to III, and 2 in tiers IV and V" */
export function siltSentence(rules: Rules): string {
  const groups: { silt: number; tiers: number[] }[] = [];
  rules.siltByTier.forEach((silt, i) => {
    const last = groups[groups.length - 1];
    if (last && last.silt === silt) last.tiers.push(i + 1);
    else groups.push({ silt, tiers: [i + 1] });
  });
  return listOf(
    groups.map((g, i) => (i === 0 ? `${g.silt} to the flooded district in ${tiers(g.tiers)}` : `${g.silt} in ${tiers(g.tiers)}`)),
  );
}

function deckSentence(rules: Rules): string {
  const kinds = [...new Set(rules.currentDeck)].sort((a, b) => a - b);
  return listOf(
    kinds.map((strength) => {
      const copies = rules.currentDeck.filter((s) => s === strength).length;
      return `${number(copies)} of strength ${strength}`;
    }),
  );
}

/** The six steps of a flood, each in one line. Also used on reference cards and mats. First Flood has nothing to buy and no pledges. */
export function floodSteps(rules: Rules, full = true): { id: string; name: string; line: string }[] {
  return [
    { id: 'omen', name: 'Omen', line: `Turn over the next omen. Take ${rules.incomeGrain} grain and draw ${rules.drawPerFlood} cards.` },
    { id: 'works', name: 'Works', line: full ? 'Take turns to build, buy or gather.' : 'Take turns to build or gather.' },
    { id: 'parley', name: 'Parley', line: full ? 'Talk, trade grain and make pledges.' : 'Talk and trade grain.' },
    { id: 'commit', name: 'Commit', line: 'In secret, place cards that push west or east.' },
    { id: 'river', name: 'The river runs', line: 'Reveal one tier at a time. The stronger side turns the river.' },
    { id: 'harvest', name: 'Harvest', line: 'Land beside the river pays. Land under it is flooded.' },
  ];
}

/** What is scored at the end: what, and how much. `brief` says the same on a small card. */
export interface FinalScore {
  what: string;
  points: string;
  brief: [string, string];
  /** Only in the full game, not in First Flood. */
  full: boolean;
}

export function finalScoring(rules: Rules): FinalScore[] {
  const [s, t] = [rules.endPointsPerSiltSteading, rules.endPointsPerSiltStilthouse];
  const ending = GUILD_LIST.filter((c) => c.when === 'At the end').map((c) => c.name);
  return [
    {
      what: 'Each steading',
      points: s === 1 ? 'the silt in its district' : `${s} for each silt in its district`,
      brief: ['Each steading', s === 1 ? 'its silt' : `${s} per silt`],
      full: false,
    },
    {
      what: 'Each stilthouse',
      points: t === 2 ? 'twice the silt in its district' : `${t} for each silt in its district`,
      brief: ['Each stilthouse', t === 2 ? 'twice its silt' : `${t} per silt`],
      full: false,
    },
    { what: 'Each prophecy that came true', points: 'the number on the card', brief: ['Each true prophecy', 'its number'], full: true },
    { what: listOf(ending), points: 'as printed on the card', brief: [ending.join(', '), 'as printed'], full: true },
    {
      what: 'Each rival seal you hold',
      points: String(rules.sealPoints),
      brief: ['Each rival seal', String(rules.sealPoints)],
      full: true,
    },
    { what: `Every ${rules.grainPerPoint} grain`, points: '1', brief: [`Every ${rules.grainPerPoint} grain`, '1'], full: false },
  ];
}

/** The whole rulebook, built from the constants. The PDF and the web page both read it. */
export function rulebook(r: Rules): RuleSection[] {
  const large = `${r.largeTableFrom} or ${r.maxPlayers}`;
  const small = `${r.minPlayers} to ${r.largeTableFrom - 1}`;
  const counts = cardCounts(r);
  const last = DISTRICT_NAMES[TIER_COUNT - 1]!;
  const sizes = Array.from({ length: r.maxPlayers - r.minPlayers + 1 }, (_, i) => r.minPlayers + i);
  const varrunLargeDiffers = r.varrunLeveePoints !== r.varrunLeveePointsLargeTable;
  const tiskaLargeDiffers = r.tiskaSlides !== r.tiskaSlidesLargeTable;
  const yaldeTier = TIER_NUMERALS[r.yaldeTurnsAfterTier - 1];

  return [
    section('idea', 'The idea', [
      text('Eight Houses live on a delta. One river runs through it, and every flood it changes course.'),
      text(ONE_SENTENCE),
      text(
        `The game lasts ${number(r.floods)} floods. In each one you build, talk, push the river and take what it leaves behind. The player with the most points at the end wins.`,
      ),
      text(`${PRODUCT_NAME} is for ${r.minPlayers} to ${r.maxPlayers} players. New to it? Play [First Flood](first-flood) first.`),
      note('This is a playtest version. No playing time is printed here, because not enough games have been timed yet.'),
    ]),

    section('parts', 'What you need', [
      table(
        ['Part', 'How many'],
        [
          ['Board, with a score track around its edge', '1'],
          ['House boards', String(HOUSE_LIST.length)],
          [`Current cards, ${r.currentDeck.length} for each House`, String(counts.current)],
          ['Spring Tide cards', String(counts.springTide)],
          ['Guild cards', String(counts.guild)],
          ['Omen cards', String(counts.omen)],
          ['Prophecy cards', String(counts.prophecy)],
          ['Reference cards', String(counts.reference)],
          [`Steadings, ${r.steadingSupply} for each House`, String(r.steadingSupply * HOUSE_LIST.length)],
          [`Stilthouses, ${r.stilthouseSupply} for each House`, String(r.stilthouseSupply * HOUSE_LIST.length)],
          [`Seals, ${r.sealSupply} for each House`, String(r.sealSupply * HOUSE_LIST.length)],
          ['Score markers', String(HOUSE_LIST.length)],
          ['River strips and old bed strips', `${TIER_COUNT} of each`],
          ['First Voice marker, Sluice marker and flood marker', '1 of each'],
          ['Levees, grain and silt', 'plenty'],
        ],
      ),
      text(`Each deck of ${r.currentDeck.length} Current cards holds ${deckSentence(r)}.`),
      text(
        'Steadings, stilthouses, seals and the cards in each deck are limited. Grain and levees are not. If the tokens run out, use anything small.',
      ),
      figure('pieces', 'A steading stands on the ground. A stilthouse stands on three legs. A levee is a bank along the channel.'),
    ]),

    section(
      'delta',
      'The delta',
      [
        figure('delta', 'The board. The river starts at the Head and runs down to the sea.'),
        text(
          `The board has ${number(TIER_COUNT)} **tiers**, numbered I to V from the Head down to the sea. Tier I has two districts, tier II has three, and so on down to ${number(last.length)} in tier V. That makes ${DISTRICT_COUNT} districts.`,
        ),
        text(
          'The river starts at **the Head**. From wherever it stands, it can go to one of two districts in the next tier: the one to the west or the one to the east. So in every flood it runs through exactly one district in each tier.',
        ),
      ],
      [
        section('districts', 'What a district holds', [
          list(
            `**Pieces.** Up to ${r.slots} with ${small} players, or ${r.slotsLargeTable} with ${large}. You may have only one piece in a district.`,
            `**Silt.** From 0 to ${r.maxSilt}. Silt makes a district dearer to settle, and worth more ever after.`,
            '**One levee** at most.',
          ),
        ]),
        section('score-track', 'The score track', [
          text(
            `The numbers around the edge of the board run from 0 to ${SCORE_TRACK - 1}. Move your score marker as soon as you score. Points matter during the game, because they decide [relief](relief) and [First Voice](first-voice). If you pass ${SCORE_TRACK - 1}, go round again and remember the ${SCORE_TRACK}.`,
          ),
        ]),
      ],
    ),

    section('setup', 'Setting up', [
      steps(
        `Give each player a House at random, or let everyone choose. Take its House board, ${r.steadingSupply} steadings, ${r.stilthouseSupply} stilthouses, ${r.sealSupply} seals, score marker and ${r.currentDeck.length} Current cards.`,
        'Take the starting grain printed on your House board. Put your score marker on 0.',
        `Shuffle your Current cards and draw ${r.startingHand}.`,
        `Deal ${r.propheciesDealt} [prophecies](prophecies) to each player, and ${r.marounProphecies} to Maroun. Keep them secret.`,
        `Shuffle the [guild cards](guild). Turn ${r.guildRow} face up in a row beside the board, and put the deck next to them.`,
        `Shuffle the [omens](omens). Count ${r.floods} face down onto the board without looking at them. Put the rest back in the box.`,
        'Choose a first player at random. They take the First Voice marker.',
        `In turn order, each player places one steading for free. Then, in reverse order, each places ${r.openingSteadings === 2 ? 'a second' : 'another'}. The limits on [what a district holds](districts) apply.`,
      ),
      note('The river has no course yet, so there is no old bed in the first flood.'),
      table(
        ['House', 'Starting grain'],
        HOUSE_LIST.map((h) => [h.name, String(r.startingGrain[h.id])]),
      ),
    ]),

    section(
      'flood',
      'A flood, step by step',
      [
        text(`Play ${number(r.floods)} floods. Each has the same six steps, in the same order.`),
        steps(...floodSteps(r).map((s) => `**[${s.name}](${s.id}).** ${s.line}`)),
      ],
      [
        section(
          'omen',
          '1. Omen',
          [
            text(
              'Turn over the next omen and read it aloud. It names a wind, west or east, and may change this flood. Then do these in order:',
            ),
            steps(
              `Every player takes ${r.incomeGrain} grain.`,
              `From flood ${r.reliefFromFlood}, players who are far behind take [relief](relief).`,
              `Every player [draws ${r.drawPerFlood} Current cards](draw).`,
              'The player with the fewest points takes [First Voice](first-voice).',
            ),
          ],
          [
            section('wind', 'The wind', [
              text('The wind settles a tie when the river runs, unless the old bed settles it first. See [Ties](ties).'),
            ]),
            section('relief', 'Relief', [
              text(
                `From flood ${r.reliefFromFlood}, count the players who have more points than you. Players level with you do not count. If there are enough of them, take ${r.reliefGrain} extra grain.`,
              ),
              table(
                ['Players in the game', 'Relief if this many are ahead of you'],
                sizes.map((n) => [String(n), `${reliefThreshold(r, n)} or more`]),
              ),
            ]),
            section('draw', 'Drawing cards', [
              text(
                `Draw ${r.drawPerFlood} cards. Yalde draws ${r.yaldeCards} more. Draw ${r.scribesSeatCards} more for each Scribe's Seat you own. If your deck runs out, shuffle your discards into a new deck and carry on. If both are empty, stop drawing.`,
              ),
            ]),
            section('first-voice', 'First Voice', [
              text(
                'The player with the fewest points takes First Voice and acts first in Works. If several are tied, start with the player to the left of whoever held it last and go clockwise. The first tied player you reach takes it. In the first flood the random first player keeps it.',
              ),
            ]),
          ],
        ),
        section(
          'works',
          '2. Works',
          [
            text(
              `Start with First Voice and go clockwise. Each player takes one action. ${r.worksRounds === 2 ? 'Then go round once more, so that everyone acts twice.' : `Go round ${number(r.worksRounds)} times.`} With ${large} players, play [Short Works](large-table) instead.`,
            ),
            table(
              ['Action', 'Cost', 'What you do'],
              ACTION_LIST.map((a) => [`[${a.name}](${a.id})`, a.cost(r), a.text(r)]),
            ),
          ],
          [
            section('settle', 'Settle', [
              text(
                `Pay ${r.settleBaseCost} grain, plus 1 for each silt in the district. Place a steading from your supply in a free slot. You cannot settle where you already have a piece, or where every slot is taken.`,
              ),
              text(`A district with silt 2 costs ${r.settleBaseCost + 2} grain.`),
            ]),
            section('raise', 'Raise', [
              text(
                `Pay ${r.raiseCost} grain. Replace one of your steadings on the board with a stilthouse. The steading goes back to your supply. This is the only way to build a stilthouse.`,
              ),
            ]),
            section('embank', 'Embank', [
              text(
                `Pay ${r.embankCost} grain. Place a levee in a district where you have a steading and there is no levee yet. It pushes the river away, and it saves every steading in the district once. See [Levees](levees).`,
              ),
            ]),
            section('commission', 'Commission', [
              text(
                `Pay the cost printed on a face-up [guild card](guild) and take it. Turn up the next card from the deck to fill the gap. If the deck has run out, leave the gap. You may own ${r.guildLimit} guild cards at most. Spring Tide does not count, because you hand it back.`,
              ),
            ]),
            section('tithe', 'Tithe', [
              text(
                `Pay ${r.titheCost} grain and score ${points(r.tithePoints)}. ${r.tithesPerFlood === 1 ? 'Once per flood only.' : `Up to ${r.tithesPerFlood} times per flood.`}`,
              ),
            ]),
            section('gather', 'Gather', [text(ACTION_TEXT.gather.text(r))]),
            section('after-works', 'After Works', [
              text('When the last action is done, and in this order:'),
              steps(
                `**Tiska** may slide ${steadings(r.tiskaSlides)} to the next district west or east in the same tier, if it has a free slot and Tiska has no piece there.${tiskaLargeDiffers ? ` With ${large} players, Tiska may slide ${steadings(r.tiskaSlidesLargeTable)}.` : ''}`,
                `**Varrun** may place ${number(r.varrunFreeLevees)} free ${plural(r.varrunFreeLevees, 'levee')} in a district where it has any piece and there is no levee.`,
              ),
            ]),
          ],
        ),
        section(
          'parley',
          '3. Parley',
          [
            text(
              `Talk for up to ${number(r.parleySeconds / 60)} minutes. Say anything you like, true or not. You may give grain or trade it, and it changes hands at once. You may not show or trade cards of any kind.`,
            ),
            text('Words bind nobody. The one promise that can cost you is a pledge.'),
          ],
          [
            section('pledges', 'Pledges', [
              text(
                `Give a rival one of your seals, and name one tier and one side: “tier III, ${SIDE_NAMES.E}”. You are promising that your card in that tier will point that way. When the tier resolves, look at your card:`,
              ),
              list(
                '**It points the way you promised.** Take your seal back.',
                `**It points the other way, or there is no card.** Your rival keeps the seal. It is worth ${points(r.sealPoints)} to them at the end of the game.`,
              ),
              text(
                'Judge the card as it finally lies, after Yalde has had the chance to turn one. Only the direction matters, not whether the card won. Judge each pledge on its own.',
              ),
              text(`You have ${number(r.sealSupply)} seals. While both are out of your hands, you cannot pledge.`),
            ]),
          ],
        ),
        section('commit', '4. Commit', [
          text('Everyone does this at the same time, in secret.'),
          text(
            `Place up to one Current card face down on each of the ${number(TIER_COUNT)} tier spaces of your House board. Lay each card sideways, with its marked end to the west or to the east. The card pushes the way its marked end points. You may leave spaces empty.`,
          ),
          text(
            `Kesh then puts the Sluice marker on one of the cards it has placed. That card pushes ${r.keshSluice} harder. When everyone is ready, the cards are locked. You may still look at your own cards, but not move them.`,
          ),
          figure(
            'turning',
            'Turn a card over like the page of a wall calendar: lift the top edge and bring it down towards you. West stays west.',
          ),
          note(
            'Never turn a card sideways, like the page of a book. That swaps west and east. The backs look the same both ways round, so nobody can tell which way a card points until it is turned.',
          ),
        ]),
        section(
          'river',
          '5. The river runs',
          [
            text('Start at tier I and work down to tier V. Finish each tier before you start the next. In each tier:'),
            steps(
              'Everyone turns over their card for this tier, and leaves it pointing the same way.',
              `Add up the strengths pointing west. Add up the strengths pointing east. The Sluice marker adds ${r.keshSluice} to its card.`,
              'Add the pull of the [old bed](old-bed), if there is one here.',
              'Add the push of any [levee](levees) in the two districts the river could reach.',
              'The higher total wins, and the river goes that way. If the totals are level, see [Ties](ties).',
              '[Winners pay, losers keep.](winners-pay)',
              'Settle any [pledges](pledges) made on this tier.',
              `After tier ${yaldeTier}, Yalde may turn round one of its cards that is still face down. Yalde does not show it.`,
            ),
            figure(
              'junction',
              'One turn of the river. The old bed pulls west. The levee in the western district pushes east. Each side has a card as well.',
            ),
          ],
          [
            section('old-bed', 'The old bed', [
              text(
                `Water likes to run where it ran before. If the river now stands in the same place it stood last flood, one tier up, add ${r.oldBedStrength} to the side it went to from there last flood.`,
              ),
              text(
                'The Head never moves, so from the second flood on tier I always has an old bed. Once the river leaves last flood’s course there is no old bed, until it comes back to a district it ran through last flood.',
              ),
            ]),
            section('levees', 'Levees', [
              text(
                `A levee pushes the river away from its own district. If the western district of the two has a levee, add ${r.leveeStrength} to east. If the eastern one has a levee, add ${r.leveeStrength} to west. A levee built by Varrun adds ${r.varrunLeveeStrength} instead.`,
              ),
              text(
                'Only the two districts the river could go to next matter. Levees elsewhere in the tier do nothing this time. A levee stays on the board until its district is flooded.',
              ),
            ]),
            section('ties', 'Ties', [
              text(
                'If there is an old bed here, the river follows it. That is true even under the Dry Bed omen, when the old bed adds nothing. If there is no old bed here, the river goes the way the wind blows.',
              ),
            ]),
            section('winners-pay', 'Winners pay, losers keep', [
              text(
                'Every card that pointed the way the river went is discarded. Every other card goes back to its owner’s hand. So the side that wins uses up its strength, and the side that loses keeps it for later.',
              ),
            ]),
          ],
        ),
        section(
          'harvest',
          '6. Harvest',
          [
            figure('harvest', 'The river ran through Marl Cross. Lantern Bar and Heron Stair are beside it. Old Ropewalk is dry.'),
            text(
              'The district the river ran through in each tier is **under** water. The districts next to it, west and east in the same tier, are **beside** it. All the others are dry. Work through these in order.',
            ),
          ],
          [
            section('beside', 'Beside the river', [
              text(
                `For each of your pieces beside the river, take ${r.besideGrain} grain, plus 1 for each silt in its district. Steadings and stilthouses pay the same.`,
              ),
              text("Then take any extra grain from Granary Lease, Silt Rights and Ombrel's power."),
            ]),
            section('under', 'Under the river', [
              list(
                `**Stilthouses** score. Each is worth ${points(r.stilthousePoints)}, plus 1 for each silt in the district. Add ${r.highStiltsPoints} under the High Stilts omen, and ${r.drumTowerPoints} for each Drum Tower you own. The stilthouse stays.`,
                `**Steadings with no levee** are lost. Each goes back to its owner's supply, and the owner scores ${r.lostSteadingPoints}. Suvan scores ${r.suvanLostSteadingPoints}.`,
                `**Steadings behind a levee** are safe, whoever built it. Take the levee off the board. If it was Varrun's, Varrun scores ${varrunLargeDiffers ? `${r.varrunLeveePoints}, or ${r.varrunLeveePointsLargeTable} with ${large} players` : r.varrunLeveePoints}.`,
              ),
            ]),
            section('silt', 'Silt', [
              text(
                `Now the river leaves silt. Add ${siltSentence(r)}. ${r.heavyWaterFactor === 2 ? 'Double this' : `Multiply this by ${r.heavyWaterFactor}`} under the Heavy Water omen. A district never holds more than ${r.maxSilt}.`,
              ),
              text('All grain and points in this Harvest use the silt that was there before.'),
            ]),
            section('hand-limit', 'Tidying up', [
              list(
                `Discard down to ${r.handLimit} Current cards. You choose which.`,
                'The course the river took is now the old bed. Lay the old bed strips where the river strips are, and take the river strips back.',
              ),
              text('After the last flood, skip this and go to [the end of the game](end).'),
            ]),
          ],
        ),
      ],
    ),

    section('example', 'A full reveal, worked through', [
      text('Here is one whole reveal, tier by tier. Four people are playing, and it is the third flood.'),
      figure('example', 'Flood 3, from the Head to the sea.'),
    ]),

    section('houses', 'The eight Houses', [text('Each House bends one rule.'), { kind: 'houses' }]),

    section(
      'cards',
      'The cards',
      [],
      [
        section('omens', 'Omens', [
          text(
            `There are ${counts.omen} omens. Each names a wind. Of every special omen there is one with a west wind and one with an east wind.`,
          ),
          table(
            ['Omen', 'Cards', 'What it does'],
            OMEN_LIST.filter((o) => o.kind === 'wind' || o.wind === 'W').map((o) => [
              o.name,
              String(o.kind === 'wind' ? o.copies : o.copies * 2),
              o.text(r),
            ]),
          ),
        ]),
        section('guild', 'Guild cards', [
          text(
            `There are ${counts.guild} guild cards, ${number(r.guildCopies)} of each. If you own more than one of the same card, each of them works.`,
          ),
          table(
            ['Card', 'Cost', 'What it does'],
            GUILD_LIST.map((c) => [c.name, String(c.cost(r)), c.text(r)]),
          ),
        ]),
        section('spring-tide', 'Spring Tide', [
          text(
            `When you commission ${GUILD.springTide.name}, put the guild card back in the box. Take one of the ${counts.springTide} Spring Tide cards into your hand. It is a Current card of strength ${r.springTideStrength}, and it is yours for the rest of the game. Its back looks like every other Current card.`,
          ),
        ]),
        section('prophecies', 'Prophecies', [
          text(
            `A prophecy scores at the end of the game if the river reached the sea in the right place in the final flood. There are ${counts.prophecy}, ${number(r.prophecyCopies)} of each.`,
          ),
          table(
            ['Prophecy', 'Points', 'Where the river must end'],
            PROPHECY_LIST.map((p) => [p.name, String(p.points(r)), listOf(p.mouths.map((m) => last[m]!)).replace(' and ', ' or ')]),
          ),
        ]),
      ],
    ),

    section(
      'end',
      'The end of the game',
      [
        text(`After the Harvest of flood ${r.floods}, turn over your prophecies and add up:`),
        table(
          ['What you have', 'Points'],
          finalScoring(r).map((row) => [row.what, capital(row.points)]),
        ),
        text('The most points wins.'),
      ],
      [
        section('tie-breaks', 'If players are level', [
          text(
            'Whoever has the most grain left wins. Count all of it: scoring grain does not spend it. If that is level too, the player with the most pieces on the board wins. If they are still level, they share the victory.',
          ),
        ]),
      ],
    ),

    section('first-flood', 'First Flood, the learning game', [
      text(
        `Play this the first time. It lasts ${number(r.firstFloodFloods)} floods and leaves out three things: guild cards, prophecies and pledges.`,
      ),
      list(
        `Count only ${r.firstFloodFloods} omens onto the board.`,
        `Play without House powers, and give everyone ${r.startingGrainWithoutPowers} grain to start. If people already know games like this, use the powers, and the starting grain on the House boards.`,
        'In Works there is no Commission. The other five actions are the same.',
        'In Parley you can still talk, and give or trade grain.',
        'At the end, score silt and grain only.',
      ),
    ]),

    section('large-table', `${capital(number(r.largeTableFrom))} or ${number(r.maxPlayers)} players`, [
      text('Two things change, so that the game still moves:'),
      list(
        `**Four slots.** Each district holds up to ${r.slotsLargeTable} pieces.`.replace('Four', capital(number(r.slotsLargeTable))),
        `**Short Works.** Go round ${r.shortWorksRounds === 1 ? 'once' : `${number(r.shortWorksRounds)} times`}, not ${r.worksRounds === 2 ? 'twice' : `${number(r.worksRounds)} times`}: each player takes ${count(r.shortWorksRounds, 'action')} per flood.`,
      ),
      text('The host may choose the usual Works instead, if everyone has time. Agree on it before you start.'),
      ...(varrunLargeDiffers || tiskaLargeDiffers
        ? [
            text(
              `In this version, with ${large} players, Varrun scores ${r.varrunLeveePointsLargeTable} when its levee takes a flood, and Tiska may slide ${steadings(r.tiskaSlidesLargeTable)}.`,
            ),
          ]
        : []),
    ]),

    section(
      'questions',
      'Questions that come up',
      [],
      [
        section('questions-building', 'Building', [
          ask('Can I settle where I already have a stilthouse?', 'No. You may have only one piece in a district, of either kind.'),
          ask(
            'What if I have no steadings left in my supply?',
            'You cannot Settle until one comes back. Raising a steading returns it, and so does losing one to a flood.',
          ),
          ask(
            'Can I build a levee where I only have a stilthouse?',
            "No. Embank needs a steading of yours. Varrun's free levee is different: any piece will do.",
          ),
          ask(
            'Whose steadings does a levee protect?',
            'Everyone’s. It does not matter who built it, except that a levee built by Varrun pushes harder and scores for Varrun.',
          ),
          ask('Can my grain go below zero?', 'No. If you cannot pay in full, you cannot do it.'),
          ask("Do two Tenants' Unions work together?", 'Yes. Every copy counts, but a Settle never costs less than 0.'),
        ]),
        section('questions-parley', 'Parley and pledges', [
          ask('Can I show someone my card to prove I mean it?', 'No. You may say what is on it, and they may choose not to believe you.'),
          ask(
            'Can I pledge the same tier to two rivals?',
            'Yes, if you have two seals. Each pledge is judged on its own. If you promised both sides, you will break one.',
          ),
          ask('Does my card have to win for the pledge to be kept?', 'No. It only has to point the way you promised.'),
          ask('Can I give away a seal I won from a rival?', 'No. Only grain and new pledges change hands.'),
          ask('Can we agree to trade later in the game?', 'You can say so, but nothing holds you to it.'),
        ]),
        section('questions-river', 'The river', [
          ask('Do I have to place any cards?', 'No. You may leave some or all tiers empty.'),
          ask(
            'Both districts ahead have a levee. What happens?',
            `Each pushes towards the other side, so two ordinary levees cancel out. If one is Varrun's, it wins by ${r.varrunLeveeStrength - r.leveeStrength}.`,
          ),
          ask(
            'The totals are level under Dry Bed. Does the river follow the wind?',
            'Only if there is no old bed here. If there is one, the river follows it, even though it added nothing.',
          ),
          ask(
            'Nobody pushed at all. Where does the river go?',
            'It follows the old bed or a levee if there is one. Otherwise the totals are level at 0, and the wind decides.',
          ),
          ask('Can Yalde turn a card that carries a pledge?', 'Yes. The pledge is judged on where the card points in the end.'),
          ask('Does the Sluice marker change which way a card points?', 'No. It only adds strength.'),
        ]),
        section('questions-harvest', 'Harvest and scoring', [
          ask(
            'My stilthouse is beside the river, not under it. Does it score?',
            'It pays grain, like a steading. Stilthouses score points only when the river runs under them.',
          ),
          ask(
            'A flooded district has a levee, a steading and a stilthouse. What happens?',
            'The stilthouse scores, the steading is safe, and the levee is removed.',
          ),
          ask('Does the silt left by this flood count for this Harvest?', 'No. Use the silt that was there before.'),
          ask('What happens to a levee beside the river?', 'Nothing. It stays until its own district is flooded.'),
          ask(
            'I have 7 grain at the end. What is it worth?',
            `${points(Math.floor(7 / r.grainPerPoint))}, and all 7 still count if there is a tie.`,
          ),
        ]),
      ],
    ),
  ];
}

/** Every section in reading order, with how deep it sits. */
export function allSections(sections: RuleSection[], depth = 0): { section: RuleSection; depth: number }[] {
  return sections.flatMap((s) => [{ section: s, depth }, ...allSections(s.parts, depth + 1)]);
}

/** Text without its markup, for searching. */
export function plainText(marked: string): string {
  return marked.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[(.+?)\]\([\w-]+\)/g, '$1');
}

/** What is written in a block: its passages, and the words or cells each is made of. */
function writtenIn(block: RuleBlock, rules: Rules): string[][] {
  switch (block.kind) {
    case 'text':
    case 'note':
      return [[block.text]];
    case 'list':
    case 'steps':
      return block.items.map((item) => [item]);
    case 'table':
      return [block.head, ...block.rows];
    case 'question':
      return [[block.ask, block.answer]];
    case 'figure':
      return [[block.caption]];
    case 'houses':
      return HOUSE_LIST.map((h) => [h.name, h.title, h.power(rules), h.advice]);
  }
}

/** Everything written in a section itself, not in its parts, as plain text. */
export function sectionText(s: RuleSection, rules: Rules): string {
  return plainText([s.title, ...s.blocks.flatMap((block) => writtenIn(block, rules).flat())].join(' '));
}

/** The same, one passage at a time and each readable by itself. Table headings are left out. */
export function sectionPassages(s: RuleSection, rules: Rules): string[] {
  return s.blocks.flatMap((block) => {
    const written = writtenIn(block, rules);
    if (block.kind === 'table') return written.slice(1).map((cells) => plainText(cells.filter(Boolean).join(', ')));
    if (block.kind === 'houses') return written.map(([name, title, ...rest]) => plainText(`${name}, ${title}. ${rest.join(' ')}`));
    return written.map((words) => plainText(words.join(' ')));
  });
}
