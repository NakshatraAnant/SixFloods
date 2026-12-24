import { HOUSE_LIST, type RuleBlock, type Rules } from '@game/data';
import { Fragment, type ReactNode } from 'react';
import { HouseMark } from '../HouseMark.tsx';
import { RuleFigure } from './figures.tsx';

/** How a link to another rule is drawn: an address on the web, a page link in print. */
export type RuleLink = (id: string, words: ReactNode) => ReactNode;

const MARKS = /\*\*(.+?)\*\*|\[(.+?)\]\(([\w-]+)\)/g;

/** Rule text with its **strong words** and [links](id) turned into elements. */
export function Marked({ text, link }: { text: string; link: RuleLink }): ReactNode {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(MARKS)) {
    if (match.index > from) parts.push(text.slice(from, match.index));
    const [whole, strong, words, id] = match;
    if (strong !== undefined) {
      parts.push(
        <strong key={match.index}>
          <Marked text={strong} link={link} />
        </strong>,
      );
    } else parts.push(<Fragment key={match.index}>{link(id!, words)}</Fragment>);
    from = match.index + whole.length;
  }
  parts.push(text.slice(from));
  return parts;
}

function Houses({ rules }: { rules: Rules }) {
  return (
    <div className="rule-houses">
      {HOUSE_LIST.map((house) => (
        <div key={house.id} className="rule-house">
          <span className="house-tile" style={{ background: house.colour }}>
            <HouseMark house={house.id} size="100%" colour={house.id === 'ombrel' ? '#17212B' : '#ffffff'} />
          </span>
          <div>
            <h4>
              {house.name} <span>{house.title}</span>
            </h4>
            <p>{house.power(rules)}</p>
            <p className="advice">{house.advice}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

interface BlockProps {
  block: RuleBlock;
  rules: Rules;
  link: RuleLink;
}

function Block({ block, rules, link }: BlockProps) {
  const say = (text: string) => <Marked text={text} link={link} />;
  switch (block.kind) {
    case 'text':
      return <p>{say(block.text)}</p>;
    case 'note':
      return <p className="rule-note">{say(block.text)}</p>;
    case 'list':
      return (
        <ul>
          {block.items.map((item) => (
            <li key={item}>{say(item)}</li>
          ))}
        </ul>
      );
    case 'steps':
      return (
        <ol>
          {block.items.map((item) => (
            <li key={item}>{say(item)}</li>
          ))}
        </ol>
      );
    case 'table':
      return (
        <table className="rule-table">
          <thead>
            <tr>
              {block.head.map((cell) => (
                <th key={cell} scope="col">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, column) =>
                  column === 0 ? (
                    <th key="name" scope="row">
                      {say(cell)}
                    </th>
                  ) : (
                    <td key={block.head[column]}>{say(cell)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'question':
      return (
        <div className="rule-question">
          <p>
            <strong>{block.ask}</strong>
          </p>
          <p>{say(block.answer)}</p>
        </div>
      );
    case 'figure':
      return (
        <figure className={`rule-figure of-${block.figure}`}>
          <RuleFigure figure={block.figure} rules={rules} />
          <figcaption>{block.caption}</figcaption>
        </figure>
      );
    case 'houses':
      return <Houses rules={rules} />;
  }
}

/** Draws the passages of one section. They never change while on screen, so their order is a safe key. */
export function RuleBlocks({ blocks, ...rest }: Omit<BlockProps, 'block'> & { blocks: RuleBlock[] }) {
  return blocks.map((block, i) => <Block key={`${block.kind}-${i + 1}`} block={block} {...rest} />);
}
