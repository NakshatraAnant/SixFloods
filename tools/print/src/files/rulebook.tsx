import { allSections, capital, number, ONE_SENTENCE, PRODUCT_NAME, type RuleSection, type Rules, rulebook } from '@game/data';
import { Board, RuleBlocks, type RuleLink } from '@game/ui';
import type { ReactNode } from 'react';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';

/** The page each section starts on, once the book has been laid out. */
export type PageNumbers = Map<string, number>;

const link: RuleLink = (id, words) => <a href={`#${id}`}>{words}</a>;

/** Six courses for the cover, drawn by hand so that they cross and part. They are a picture, not a record of a game. */
const COURSES = [
  [0, 0, 1, 1, 2],
  [0, 1, 1, 2, 2],
  [1, 1, 2, 3, 4],
  [1, 2, 3, 3, 4],
  [1, 2, 2, 2, 3],
  [1, 1, 2, 3, 3],
];

function Cover({ rules }: { rules: Rules }) {
  return (
    <Sheet className="cover">
      <h1>{PRODUCT_NAME}</h1>
      <p className="cover-kind">
        Rulebook for {rules.minPlayers} to {rules.maxPlayers} players
      </p>
      <div className="cover-map">
        <Board
          width={860}
          height={640}
          districts={Array.from({ length: 20 }, () => ({ silt: 0, levee: null, pieces: [] }))}
          houses={[]}
          slots={rules.slots}
          course={[]}
          oldBed={null}
          earlier={COURSES}
          history
          label={`${capital(number(COURSES.length))} floods, one over another.`}
        />
      </div>
      <p className="cover-line">{ONE_SENTENCE}</p>
      <p className="cover-version">
        Rules version {rules.version}. A playtest edition: the game is still being tested, and the rules may change.
      </p>
      <Overlay>
        <CropMarks xs={[10, 200]} ys={[10, 287]} />
        <Ruler x={18} y={272} />
      </Overlay>
    </Sheet>
  );
}

function Contents({ sections, pages }: { sections: RuleSection[]; pages: PageNumbers }) {
  return (
    <nav className="contents">
      <h2>Contents</h2>
      <ol>
        {allSections(sections)
          .filter(({ depth }) => depth < 3)
          .map(({ section, depth }) => (
            <li key={section.id} className={`depth-${depth}`}>
              <a href={`#${section.id}`}>
                <span>{section.title}</span>
                <span className="page-number">{pages.get(section.id) ?? 0}</span>
              </a>
            </li>
          ))}
      </ol>
    </nav>
  );
}

function Passage({ section, depth, rules }: { section: RuleSection; depth: number; rules: Rules }) {
  const Title = (['h2', 'h3', 'h4'] as const)[Math.min(depth, 2)]!;
  return (
    <>
      <section className={`passage depth-${depth} of-${section.id}${section.blocks.length === 0 ? ' bare' : ''}`}>
        <Title id={section.id}>{section.title}</Title>
        <div className="passage-text rules">
          <RuleBlocks blocks={section.blocks} rules={rules} link={link} />
        </div>
      </section>
      {section.parts.map((part) => (
        <Passage key={part.id} section={part} depth={depth + 1} rules={rules} />
      ))}
    </>
  );
}

/** The whole rulebook. It reads the same text as the page on the web site. */
export function rulebookFile(rules: Rules, pages: PageNumbers): ReactNode {
  const sections = rulebook(rules);
  return (
    <>
      <Cover rules={rules} />
      <div className="book">
        <Contents sections={sections} pages={pages} />
        {sections.map((section) => (
          <Passage key={section.id} section={section} depth={0} rules={rules} />
        ))}
      </div>
    </>
  );
}
