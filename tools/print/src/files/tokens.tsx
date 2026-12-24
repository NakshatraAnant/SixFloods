import { COLOURS, HOUSE_LIST, HOUSES, type House, LARGE_GRAIN_TOKEN, number, PRODUCT_NAME, type Rules, tokenCounts } from '@game/data';
import type { ReactNode } from 'react';
import { PIECE_SIZE } from '../PrintBoard.tsx';
import { FOLD, FoldUp, ScoreMarker, SealToken, stripLength } from '../pieces.tsx';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';
import { GrainToken, LeveeToken, RiverStrip } from './firstTable.tsx';

const LEFT = 12;
const W = FOLD.width;

/** One House's pieces: stilthouses on the left, steadings on the right, seals and the score marker below. */
function HouseBlock({ house, rules, y }: { house: House; rules: Rules; y: number }) {
  const stilts = Array.from({ length: rules.stilthouseSupply }, (_, i) => i);
  const steadings = Array.from({ length: rules.steadingSupply }, (_, i) => i);
  const right = LEFT + rules.stilthouseSupply * W + 8;
  const perRow = 5;
  const low = y + stripLength('stilthouse') + 5;
  return (
    <g>
      <text x={LEFT + 2} y={y - 2.6} className="token-title strong">
        {house.name}: {rules.stilthouseSupply} stilthouses, {rules.steadingSupply} steadings, {rules.sealSupply} seals, 1 score marker
      </text>
      {stilts.map((i) => (
        <FoldUp key={i} house={house.id} kind="stilthouse" x={LEFT + i * W} y={y} />
      ))}
      {steadings.map((i) => (
        <FoldUp
          key={i}
          house={house.id}
          kind="steading"
          x={right + (i % perRow) * W}
          y={y + Math.floor(i / perRow) * (stripLength('steading') + 4)}
        />
      ))}
      {Array.from({ length: rules.sealSupply }, (_, i) => (
        <SealToken key={i} house={house.id} x={LEFT + i * 26} y={low} size={22} />
      ))}
      <ScoreMarker house={house.id} x={LEFT + 2 * 26 + 2} y={low + 5} size={12} />
    </g>
  );
}

const BLOCK = 128;

function HousePieces({ houses, rules }: { houses: House[]; rules: Rules }) {
  return (
    <Sheet foot="Cut along solid lines. Fold along dashed lines.">
      <Overlay>
        {houses.map((house, i) => (
          <HouseBlock key={house.id} house={house} rules={rules} y={17 + i * BLOCK} />
        ))}
        <CropMarks xs={[LEFT, LEFT + 10 * W + 8]} ys={[17, 17 + BLOCK * 2 - 12]} />
      </Overlay>
    </Sheet>
  );
}

/** How a strip becomes a small house: the strip, the folds, and the finished piece from the side. */
function FoldingPicture() {
  const x = 126;
  const y = 64;
  return (
    <g>
      <FoldUp house="tiska" kind="steading" x={x} y={y} />
      <g className="note-text">
        <text x={x + W + 3} y={y + 3.8}>
          Fold back
        </text>
        <text x={x + W + 3} y={y + 26}>
          Fold back at the ridge
        </text>
        <text x={x + W + 3} y={y + 45}>
          Fold back
        </text>
      </g>
      <g transform={`translate(${x} ${y + 63})`}>
        <path d="M4,22L9.500,3.800L15,22Z" fill="#fff" stroke={COLOURS.ink} strokeWidth={0.6} strokeLinejoin="round" />
        <path d="M9.500,3.800L15,22" stroke={HOUSES.tiska.colour} strokeWidth={1.6} />
        <path d="M9.500,3.800L4,22" stroke={HOUSES.tiska.colour} strokeWidth={1.6} />
        <path d="M5.600,18.500L4.400,21.600" stroke={COLOURS.ink} strokeWidth={0.8} />
        <g className="note-text">
          <text x={W + 3} y={10}>
            From the side: the base folds
          </text>
          <text x={W + 3} y={14.5}>
            under, and the tab is glued
          </text>
          <text x={W + 3} y={19}>
            inside the back wall
          </text>
        </g>
      </g>
    </g>
  );
}

function SharedPieces({ rules }: { rules: Rules }) {
  const counts = tokenCounts(rules);
  const parts: ReactNode[] = [];
  let y = 17;
  const title = (words: string) => {
    parts.push(
      <text key={words} x={LEFT + 2} y={y} className="token-title strong">
        {words}
      </text>,
    );
    y += 2.5;
  };
  const river = PIECE_SIZE.river;
  title(`River strips: ${counts.river} dark for the river, ${counts.oldBed} pale for the old bed`);
  for (let i = 0; i < counts.river; i++) {
    parts.push(
      <RiverStrip key={`r${i}`} x={LEFT} y={y + i * (river.height + 1.5)} {...river} old={false} />,
      <RiverStrip key={`o${i}`} x={LEFT + river.width + 5} y={y + i * (river.height + 1.5)} {...river} old />,
    );
  }
  y += counts.river * (river.height + 1.5) + 6;
  title(
    `Levees: ${counts.levees} ordinary ones that push ${rules.leveeStrength}, and ${counts.varrunLevees} of Varrun’s that push ${rules.varrunLeveeStrength}`,
  );
  const levee = { width: 45, height: 9 };
  const total = counts.levees + counts.varrunLevees;
  for (let i = 0; i < total; i++) {
    parts.push(
      <LeveeToken
        key={`l${i}`}
        x={LEFT + (i % 4) * (levee.width + 1)}
        y={y + Math.floor(i / 4) * levee.height}
        {...levee}
        varrun={i >= counts.levees}
        rules={rules}
      />,
    );
  }
  y += Math.ceil(total / 4) * levee.height + 8;
  title(`Silt: ${counts.silt}`);
  const silt = 9;
  for (let i = 0; i < counts.silt; i++) {
    const [x, top] = [LEFT + (i % 20) * silt, y + Math.floor(i / 20) * silt];
    parts.push(
      <g key={`s${i}`}>
        <rect x={x} y={top} width={silt} height={silt} fill="#ecd18a" className="cut-line" />
        <circle cx={x + silt / 2} cy={top + silt / 2} r={2.7} fill={COLOURS.silt} stroke={COLOURS.ink} strokeWidth={0.35} />
      </g>,
    );
  }
  y += 3 * silt + 8;
  title('Markers');
  parts.push(
    <g key="markers" transform={`translate(${LEFT} ${y})`}>
      <rect width={60} height={26} fill={COLOURS.deep} className="cut-line" />
      <text x={30} y={13.2} fontSize={8} className="serif" textAnchor="middle" dominantBaseline="central" fill="#fff">
        First Voice
      </text>
      <rect x={66} width={26} height={26} fill={HOUSES.kesh.colour} className="cut-line" />
      <path
        d={HOUSES.kesh.mark}
        transform="translate(71.500 2.500) scale(.375)"
        fill="none"
        stroke="#fff"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x={79} y={22} fontSize={4.4} fontWeight={600} textAnchor="middle" fill="#fff">
        Sluice +{rules.keshSluice}
      </text>
      <rect x={98} width={26} height={26} fill={COLOURS.river} className="cut-line" />
      <path d="M103,8.500q4,-3 8,0t8,0M103,13q4,-3 8,0t8,0" fill="none" stroke="#fff" strokeWidth={1} strokeLinecap="round" />
      <text x={111} y={22} fontSize={4.4} fontWeight={600} textAnchor="middle" fill="#fff">
        Flood
      </text>
    </g>,
  );
  return (
    <Sheet foot="Cut along the lines.">
      <Overlay>
        {parts}
        <CropMarks xs={[LEFT, LEFT + 20 * silt]} ys={[19.5, y + 26]} />
      </Overlay>
    </Sheet>
  );
}

function GrainSheet({ rules }: { rules: Rules }) {
  const counts = tokenCounts(rules);
  const small = 14;
  const large = 18;
  const top = 19.5;
  const rows = Math.ceil(counts.grainOnes / 13);
  const next = top + rows * small + 9;
  return (
    <Sheet foot="Cut along the lines. If the grain runs out, use anything small.">
      <Overlay>
        <text x={LEFT + 2} y={17} className="token-title strong">
          Grain: {counts.grainOnes} ones
        </text>
        {Array.from({ length: counts.grainOnes }, (_, i) => (
          <GrainToken key={`a${i}`} x={LEFT + (i % 13) * small} y={top + Math.floor(i / 13) * small} size={small} value={1} />
        ))}
        <text x={LEFT + 2} y={next - 2.5} className="token-title strong">
          Grain: {counts.grainFives} {number(LARGE_GRAIN_TOKEN)}s
        </text>
        {Array.from({ length: counts.grainFives }, (_, i) => (
          <GrainToken
            key={`b${i}`}
            x={LEFT + (i % 10) * large}
            y={next + Math.floor(i / 10) * large}
            size={large}
            value={LARGE_GRAIN_TOKEN}
          />
        ))}
        <CropMarks xs={[LEFT, LEFT + 13 * small]} ys={[top, next + 4 * large]} />
      </Overlay>
    </Sheet>
  );
}

export function tokensFile(rules: Rules): ReactNode {
  const pairs = Array.from({ length: HOUSE_LIST.length / 2 }, (_, i) => HOUSE_LIST.slice(i * 2, i * 2 + 2));
  return (
    <>
      <Sheet className="page-text">
        <h1>{PRODUCT_NAME}: tokens and pieces</h1>
        <p className="lead">Paper houses for every player, and all the small parts. They are the right size for the full board.</p>
        <div className="folding">
          <div>
            <h2>Print</h2>
            <p>
              Print on thick paper, on one side, at 100 percent. Pages 2 to {pairs.length + 1} hold two Houses each. Skip the Houses you do
              not need.
            </p>
            <h2>Fold the houses</h2>
            <ol>
              <li>Cut out a strip along its solid outline.</li>
              <li>Score the dashed lines with a blunt point, so that they fold cleanly.</li>
              <li>Fold each line back, away from the picture.</li>
              <li>Glue the tab to the inside of the other end. You now have a small tent that stands up.</li>
            </ol>
            <p>
              The short tents are <b>steadings</b>. The tall ones, with three legs in the water, are <b>stilthouses</b>.
            </p>
            <h2>Use the strips</h2>
            <p>
              When the river runs, lay a dark strip in the channel of each district it floods. After the Harvest, move the pale strips there
              to show the old bed, and take the dark ones back.
            </p>
            <h2>Short of tokens?</h2>
            <p>Coins, beans or buttons work just as well for grain and silt.</p>
          </div>
        </div>
        <Overlay>
          <FoldingPicture />
          <CropMarks xs={[10, 200]} ys={[10, 287]} />
          <Ruler x={16} y={270} />
        </Overlay>
      </Sheet>
      {pairs.map((houses) => (
        <HousePieces key={houses[0]!.id} houses={houses} rules={rules} />
      ))}
      <SharedPieces rules={rules} />
      <GrainSheet rules={rules} />
    </>
  );
}
