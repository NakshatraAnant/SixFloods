import { count, PRESETS, PRODUCT_NAME, RULES, rulebook, type Rules, type RuleSection } from '@game/data';
import { RuleBlocks, type RuleLink } from '@game/ui';
import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../parts/Button.tsx';
import { useMedia, useTitle } from '../parts/hooks.ts';
import { SiteHeader } from '../site/SiteHeader.tsx';
import { versionAsked } from './address.ts';
import { type Found, searchRules } from './search.ts';

/** One letter would find half the book. */
const SHORTEST = 2;

/** The whole rulebook on one page, from the same source as the printed one. */
export function RulesPage() {
  useTitle(`Rulebook | ${PRODUCT_NAME}`);
  const wide = useMedia('(min-width: 1000px)');
  const [{ rules, note }] = useState(() => PRESETS[versionAsked(window.location.search)]);
  const book = useMemo(() => rulebook(rules), [rules]);
  const [query, setQuery] = useState('');
  /** The results give way to the book once one is chosen, and come back when the search is used again. */
  const [searching, setSearching] = useState(false);
  const [contents, setContents] = useState(false);
  const found = useMemo(() => searchRules(book, rules, query), [book, rules, query]);
  const results = searching && query.trim().length >= SHORTEST;

  useEffect(() => {
    // The page is drawn after the browser looked for the address, so it is sent there again.
    if (window.location.hash) window.location.replace(window.location.hash);
    // "Back", or an address typed by hand, while the results cover the book.
    const show = () => {
      flushSync(() => setSearching(false));
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    };
    window.addEventListener('hashchange', show);
    return () => window.removeEventListener('hashchange', show);
  }, []);

  /** The book must be on the page again before the browser follows the link into it. */
  const pick = () =>
    flushSync(() => {
      setSearching(false);
      setContents(false);
    });

  return (
    <>
      <SiteHeader />
      <main className="rules-page">
        <header className="rules-head">
          <h1>Rulebook</h1>
          <p>
            Rules version {rules.version}.{' '}
            {rules === RULES
              ? 'The printed rulebook has the same words.'
              : `This is not the usual version, which is ${RULES.version}. ${note}`}
          </p>
        </header>
        <div className="rules-tools">
          <search>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const best = found.hits[0];
                if (!best) return;
                pick();
                window.location.hash = best.id;
              }}
            >
              <input
                type="search"
                aria-label="Search the rules"
                placeholder="Search the rules"
                value={query}
                onFocus={() => setSearching(true)}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearching(true);
                  setContents(false);
                }}
              />
              {!wide && (
                <Button aria-expanded={contents} onClick={() => setContents(!contents)}>
                  Contents
                </Button>
              )}
            </form>
          </search>
          {(wide || contents) && (
            <nav className="rules-contents" aria-label="Contents">
              <Contents sections={book} onPick={pick} />
            </nav>
          )}
        </div>
        {results && <Results found={found} query={query.trim()} onPick={pick} />}
        <article className="rules" hidden={results}>
          {book.map((section) => (
            <Passage key={section.id} section={section} rules={rules} />
          ))}
        </article>
      </main>
    </>
  );
}

function Contents({ sections, onPick }: { sections: RuleSection[]; onPick: () => void }) {
  return (
    <ol>
      {sections.map((section) => (
        <li key={section.id}>
          <a href={`#${section.id}`} onClick={onPick}>
            {section.title}
          </a>
          {section.parts.length > 0 && <Contents sections={section.parts} onPick={onPick} />}
        </li>
      ))}
    </ol>
  );
}

function Results({ found, query, onPick }: { found: Found; query: string; onPick: (event: MouseEvent) => void }) {
  const { hits, exact } = found;
  const top = useRef<HTMLElement>(null);
  // Each new search is read from its best result. The braces matter: newer browsers return a promise from scrolling.
  useEffect(() => {
    if (query) top.current?.scrollIntoView();
  }, [query]);
  const said =
    hits.length === 0
      ? `Nothing in the rules mentions “${query}”. Try another word.`
      : exact
        ? `${count(hits.length, 'rule')} ${hits.length === 1 ? 'mentions' : 'mention'} “${query}”.`
        : 'No rule has all of these words. These come closest.';
  return (
    <section className="rules-results" aria-label="Search results" ref={top}>
      <p role="status">{said}</p>
      <ol>
        {hits.map(({ id, title, within, snippet }) => (
          <li key={id}>
            <a href={`#${id}`} onClick={onPick}>
              {title}
            </a>
            {within && <span className="within"> in {within}</span>}
            <p>
              {snippet.map(({ text, hit }, i) => {
                const key = `${i}-${text}`;
                return hit ? <mark key={key}>{text}</mark> : <span key={key}>{text}</span>;
              })}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const link: RuleLink = (id, words) => <a href={`#${id}`}>{words}</a>;
const HEADINGS = ['h2', 'h3', 'h4'] as const;

function Passage({ section, rules, depth = 0 }: { section: RuleSection; rules: Rules; depth?: number }) {
  const Heading = HEADINGS[Math.min(depth, HEADINGS.length - 1)]!;
  return (
    <section id={section.id} className={`passage depth-${depth}`} aria-labelledby={`${section.id}-title`}>
      <Heading id={`${section.id}-title`}>{section.title}</Heading>
      <RuleBlocks blocks={section.blocks} rules={rules} link={link} />
      {section.parts.map((part) => (
        <Passage key={part.id} section={part} rules={rules} depth={depth + 1} />
      ))}
    </section>
  );
}
