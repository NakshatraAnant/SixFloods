import { ACTION_TEXT, count, DISTRICT_COUNT, uncapital, type WorksActionId } from '@game/data';
import type { Action } from '@game/engine';
import { type ReactNode, useRef } from 'react';
import { Button } from '../parts/Button.tsx';
import { GuildFace } from './cards.tsx';
import type { Mode } from './choice.ts';
import { useCompact, usePlay } from './context.tsx';
import { DistrictSheet } from './DistrictSheet.tsx';
import { Foot } from './Foot.tsx';
import { useKeepInPanel } from './sight.ts';

const NONE_LEFT: Record<Exclude<Mode, 'gather'>, string> = {
  settle: 'There is no free slot for you.',
  raise: 'You have no steading to raise.',
  embank: 'You need a steading in a district without a levee.',
  commission: 'There are no guild cards to take.',
};

/** Choosing one of the six actions. */
export function WorksPanel() {
  const { session, shown, choice, extras } = usePlay();
  const compact = useCompact();
  const { view, seat } = shown;
  if (seat === null) return null;
  const offered = (id: WorksActionId) => !extras.actions || extras.actions.includes(id);

  /** Null if some district or card allows it. Otherwise the reason most worth reading. */
  const whyNone = (mode: Exclude<Mode, 'gather'>): string | null => {
    const actions: Action[] =
      mode === 'commission'
        ? view.guildRow.flatMap((card, slot) => (card ? [{ type: 'commission' as const, seat, slot, card }] : []))
        : Array.from({ length: DISTRICT_COUNT }, (_, district) => ({ type: mode, seat, district }));
    const reasons = actions.map((action) => session.why(action));
    if (reasons.includes(null)) return null;
    return (
      reasons.find((reason) => reason?.startsWith('You need') && reason.includes('grain')) ??
      reasons.find((r) => r?.includes('supply') || r?.includes('already hold')) ??
      NONE_LEFT[mode]
    );
  };

  const modeButton = (mode: Exclude<Mode, 'gather'>) => (
    <ActionButton
      key={mode}
      id={mode}
      on={choice.mode === mode}
      why={whyNone(mode)}
      onClick={() => choice.chooseMode(choice.mode === mode ? null : mode)}
    />
  );
  const tithe: Action = { type: 'tithe', seat };
  const { mode, district, draft } = choice;
  const districtMode = mode === 'settle' || mode === 'raise' || mode === 'embank';
  // A phone has room for the actions or for what follows from one, not both.
  const actions = !compact || (mode === null && !draft);
  const sheet = district !== null && <DistrictSheet district={district} actions={!districtMode && !draft} />;
  // Beside the board the button just pressed still says what it does. On a phone it has made way.
  const does = (id: WorksActionId) =>
    compact ? `${ACTION_TEXT[id].name}: ${uncapital(ACTION_TEXT[id].short(view.rules))}.` : `${ACTION_TEXT[id].name}.`;

  return (
    <Foot>
      {compact && sheet}
      {actions && (
        // biome-ignore lint/a11y/useSemanticElements: these are buttons that act, not fields to fill in
        <div className="actions" role="group" aria-label="Actions">
          {offered('settle') && modeButton('settle')}
          {offered('raise') && modeButton('raise')}
          {offered('embank') && modeButton('embank')}
          {offered('commission') && view.config.guildCards && modeButton('commission')}
          {offered('tithe') && (
            <ActionButton id="tithe" why={session.why(tithe)} on={same(draft, tithe)} onClick={() => choice.propose(tithe)} />
          )}
          {offered('gather') && (
            <ActionButton
              id="gather"
              why={null}
              on={mode === 'gather'}
              onClick={() => choice.chooseMode(mode === 'gather' ? null : 'gather')}
            />
          )}
        </div>
      )}
      {mode === 'gather' && (
        <NextStep prompt="Take which?" compact={compact}>
          <Button tone="main" onClick={() => session.act({ type: 'gather', seat, take: 'grain' })}>
            {view.rules.gatherGrain} grain
          </Button>
          <Button tone="main" onClick={() => session.act({ type: 'gather', seat, take: 'cards' })}>
            {count(view.rules.gatherCards, 'card')}
          </Button>
        </NextStep>
      )}
      {mode === 'commission' && !draft && <NextStep prompt="Choose a guild card." compact={compact} />}
      {mode === 'commission' && !(compact && draft) && <GuildRow />}
      {districtMode && district === null && <NextStep prompt={`${does(mode)} Choose a glowing district.`} compact={compact} />}
      {!compact && sheet}
    </Foot>
  );
}

/** What to do after picking an action, with the way back on small screens. */
function NextStep({ prompt, compact, children }: { prompt: string; compact: boolean; children?: ReactNode }) {
  const { choice } = usePlay();
  const step = useRef<HTMLDivElement>(null);
  useKeepInPanel(step, prompt);
  return (
    <div className="next-step" ref={step}>
      <p className="prompt" role="status">
        {prompt}
      </p>
      <div className="button-row">
        {compact && (
          <Button tone="quiet" onClick={() => choice.chooseMode(null)}>
            Back
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

const same = (a: Action | null, b: Action) => a !== null && JSON.stringify(a) === JSON.stringify(b);

function ActionButton({ id, why, on, onClick }: { id: WorksActionId; why: string | null; on: boolean; onClick: () => void }) {
  const { rules } = usePlay().shown.view;
  const compact = useCompact();
  const text = ACTION_TEXT[id];
  return (
    <button
      type="button"
      className={`action${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-disabled={why ? true : undefined}
      onClick={() => !why && onClick()}
    >
      {compact ? (
        <>
          <strong>{text.name}</strong>
          {why ? <span className="why">{why}</span> : <span className="cost">{text.tiny(rules)}</span>}
        </>
      ) : (
        <>
          <span className="action-name">
            <strong>{text.name}</strong> <span className="cost">{text.price(rules)}</span>
          </span>{' '}
          <span className="does">{text.short(rules)}</span> {why && <span className="why">{why}</span>}
        </>
      )}
    </button>
  );
}

/** The four face-up guild cards. */
export function GuildRow() {
  const { session, shown, choice } = usePlay();
  const { view, seat } = shown;
  const row = useRef<HTMLUListElement>(null);
  useKeepInPanel(row, 'offer');
  return (
    <ul className="guild-row" ref={row} aria-label="Guild cards on offer">
      {view.guildRow.map((card, slot) => {
        const place = `${slot}-${card}`;
        if (!card) {
          return (
            <li key={place} className="guild-gap">
              No card left
            </li>
          );
        }
        const action: Action | null = seat === null ? null : { type: 'commission', seat, slot, card };
        const why = action ? session.why(action) : null;
        const on = action !== null && same(choice.draft, action);
        return (
          <li key={place}>
            {action ? (
              <button
                type="button"
                className={`guild-card${on ? ' on' : ''}`}
                aria-pressed={on}
                aria-disabled={why ? true : undefined}
                onClick={() => !why && choice.propose(action)}
              >
                <GuildFace id={card} rules={view.rules}>
                  {why && <span className="why">{why}</span>}
                </GuildFace>
              </button>
            ) : (
              <div className="guild-card">
                <GuildFace id={card} rules={view.rules} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Tiska's slide and Varrun's free levee: chosen on the board, or passed over. */
export function PowerPanel() {
  const { session, shown, choice } = usePlay();
  const { view, seat } = shown;
  if (seat === null) return null;
  const sliding = view.phase === 'slide';
  return (
    <Foot>
      <p className="prompt">
        {sliding
          ? choice.from === null
            ? 'Choose the steading to move.'
            : 'Now choose where it goes: one district west or east.'
          : 'Choose the district for the levee.'}
      </p>
      {choice.district !== null && <DistrictSheet district={choice.district} />}
      {!choice.draft && (
        <Button onClick={() => session.act({ type: 'skip', seat })}>{sliding ? 'Leave them where they are' : 'No levee this flood'}</Button>
      )}
    </Foot>
  );
}

export function SetupPanel() {
  const { shown, choice } = usePlay();
  if (choice.district !== null) {
    return (
      <Foot>
        <DistrictSheet district={choice.district} />
      </Foot>
    );
  }
  if (shown.seat === null) return null;
  return (
    <p className="prompt">
      Land beside the river pays grain. Land under it is lost, unless you build on stilts. Nobody knows yet where the river will run.
    </p>
  );
}
