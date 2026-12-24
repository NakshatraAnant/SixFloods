import { ACTION_TEXT } from './actions.ts';
import { PRODUCT_NAME } from './product.ts';
import type { Rules } from './rules.ts';
import { count, number, plural } from './words.ts';

/** One part of the host's talk. Times are minutes from the start. */
export interface TeachingStep {
  from: number;
  to: number;
  title: string;
  say: string;
  show: string;
}

export interface HostScript {
  minutes: number;
  before: string[];
  steps: TeachingStep[];
  during: string[];
  after: string[];
}

/** How to teach First Flood in twelve minutes. The printed host script and the print kit both read it. */
export function hostScript(r: Rules): HostScript {
  const cost = (id: keyof typeof ACTION_TEXT) => ACTION_TEXT[id].cost(r);
  const plan: [number, string, string, string][] = [
    [
      1,
      'The idea',
      `We each run a House on this delta. The river changes course every flood, and we all push it in secret, at the same moment. Land beside the river pays. Land under it is lost, unless it is on stilts. Most points after ${number(r.firstFloodFloods)} floods wins.`,
      'Run a finger from the Head to the sea. Do it again, a different way.',
    ],
    [
      2,
      'Beside is good, under is bad',
      `From each district the river can go two ways: west or east. Say it ran here. A piece beside it takes ${r.besideGrain} grain, plus the silt. A steading under it is washed away for ${count(r.lostSteadingPoints, 'point')}. A stilthouse under it stays, and scores ${r.stilthousePoints} plus the silt.`,
      'Lay the river strips on any course. Hold a steading, then a stilthouse, beside it and under it.',
    ],
    [
      1,
      'First steadings',
      `Place one steading each, clockwise. Then ${r.openingSteadings === 2 ? 'a second' : 'the rest'}, in the opposite order. One piece each in a district.`,
      'Clear the practice pieces first. Give someone the First Voice marker.',
    ],
    [
      2,
      'Building',
      `Each flood you act ${r.worksRounds === 2 ? 'twice' : `${number(r.worksRounds)} times`}, one action at a time. Settle: ${cost('settle')}. Raise a steading onto stilts: ${cost('raise')}. Embank, to build a levee: ${cost('embank')}. Tithe: ${cost('tithe')} for ${count(r.tithePoints, 'point')}. Gather is free: ${r.gatherGrain} grain or ${count(r.gatherCards, 'card')}.`,
      `Point to the costs on the House board. Nobody has to remember them. With ${r.largeTableFrom} or more players, act ${r.shortWorksRounds === 1 ? 'once' : `${number(r.shortWorksRounds)} times`} each flood.`,
    ],
    [
      2,
      'Cards',
      'A card is a push. The marked end leads. Lay up to one card in each tier, face down, marked end west or east. When we reveal, turn it like a wall calendar: lift the top edge and bring it down towards you.',
      'Turn one card the right way. Turn one like a book page, and show how west became east. Now everyone turns one. Watch every hand.',
    ],
    [
      2,
      'The river runs',
      'One tier at a time: add up west, add up east, and the higher total wins. Cards on the winning side are spent. Cards on the losing side go back to your hand. If it is level, the wind decides.',
      'Lay two cards face up for tier I and work it out together.',
    ],
    [
      1,
      'Old bed and levees',
      `From the second flood, the river likes to run where it ran before: ${r.oldBedStrength} extra that way, and it settles ties. A levee adds ${r.leveeStrength} against its own district, and saves the steadings there once.`,
      'Put a levee down. Point to the side it pushes towards.',
    ],
    [
      1,
      'Talk, then begin',
      'Before we choose cards, we talk. Promise anything you like. You may trade grain. You may not show a card. Ready? Turn over the first omen.',
      'Start playing. The first flood is for learning.',
    ],
  ];
  let at = 0;
  const steps = plan.map(([length, title, say, show]) => {
    const step = { from: at, to: at + length, title, say, show };
    at += length;
    return step;
  });
  return {
    minutes: at,
    before: [
      `Lay out the board. Shuffle the omens and put ${r.firstFloodFloods} face down on it.`,
      `At each place put a House board, ${r.steadingSupply} steadings, ${r.stilthouseSupply} stilthouses, ${r.startingGrainWithoutPowers} grain, and a shuffled Current deck with ${r.startingHand} cards drawn.`,
      `Leave guild cards, prophecies and seals in the box. This is First Flood, the learning game of ${PRODUCT_NAME}.`,
    ],
    steps,
    during: [
      'Read each omen aloud, and say whose turn it is.',
      'Watch the first reveals closely. Mark every card turned the wrong way on the session sheet.',
      'Write down every rule people ask about, in their own words.',
      'Do not tell anyone how to win.',
    ],
    after: [
      'Add up the scores by source and write them down.',
      'Ask each person the questions on the session sheet, one at a time, before anyone leaves.',
      `Write down what they say exactly, even if it is only ${number(3)} ${plural(3, 'word')}.`,
    ],
  };
}
