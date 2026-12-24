import { capital, SIDE_NAMES, TIER_COUNT, TIER_NUMERALS, tierName, type Side } from '@game/data';
import { describeBundle, type Action, type Bundle, type Offer, type PledgeTerms, type Seat } from '@game/engine';
import { SealIcon } from '@game/ui';
import { useRef, useState } from 'react';
import { Button } from '../parts/Button.tsx';
import { Dialog } from '../parts/Dialog.tsx';
import { Choices, Stepper, Tick } from '../parts/fields.tsx';
import { useCompact, useNaming, usePlay } from './context.tsx';
import { Foot } from './Foot.tsx';
import { SeatChip } from './SeatChip.tsx';

const EMPTY: Bundle = { grain: 0, pledge: null };
const isEmpty = (bundle: Bundle) => bundle.grain === 0 && !bundle.pledge;

/** Gifts, trades and pledges. Used with one player at the screen, or by a whole table. */
export function ParleyPanel() {
  const { shown, session, you } = usePlay();
  const compact = useCompact();
  const deal = useRef<HTMLDivElement>(null);
  const { view, people } = shown;
  const mine = view.offers.filter((offer) => people.includes(offer.from));
  const toUs = view.offers.filter((offer) => people.includes(offer.to));
  const ready = you !== null && view.ready[you]!;
  const turnReady: Action | null = you === null ? null : { type: 'ready', seat: you, ready: !ready };
  return (
    <>
      <Foot>
        {toUs.map((offer) => (
          <OfferToAnswer key={offer.id} offer={offer} />
        ))}
      </Foot>
      <Pledges />
      <div ref={deal} className="deal-place">
        <DealMaker />
      </div>
      {mine.length > 0 && (
        <ul className="open-offers" aria-label="Offers waiting for an answer">
          {mine.map((offer) => (
            <OpenOffer key={offer.id} offer={offer} />
          ))}
        </ul>
      )}
      <Foot>
        <div className="button-row end">
          {compact && !ready && <Button onClick={() => deal.current?.scrollIntoView({ block: 'center' })}>Make a deal</Button>}
          {turnReady === null ? (
            <Button tone="main" onClick={() => session.act({ type: 'endParley' })}>
              Everyone is done
            </Button>
          ) : (
            <Button tone="main" why={session.why(turnReady)} onClick={() => session.act(turnReady)}>
              {ready ? 'Keep talking' : 'Done talking'}
            </Button>
          )}
        </div>
      </Foot>
    </>
  );
}

function OfferToAnswer({ offer }: { offer: Offer }) {
  const { session, shown, you } = usePlay();
  const { who } = useNaming();
  const [sealing, setSealing] = useState(false);
  const accept: Action = { type: 'answer', seat: offer.to, offer: offer.id, accept: true };
  const take = () => {
    setSealing(false);
    session.act(accept);
  };
  return (
    <section className="offer" aria-label={`Offer from ${who(offer.from)}`}>
      <SeatChip house={shown.view.players[offer.from]!.house} />
      <p>
        <strong>{who(offer.from)}</strong> offers {offer.to === you ? 'you' : who(offer.to)} {describeBundle(offer.give)}. In return,{' '}
        {who(offer.from)} asks for {describeBundle(offer.ask)}.
      </p>
      <div className="button-row">
        <Button onClick={() => session.act({ ...accept, accept: false })}>Decline</Button>
        <Button tone="main" why={session.why(accept)} onClick={() => (offer.ask.pledge ? setSealing(true) : take())}>
          Accept
        </Button>
      </div>
      {sealing && offer.ask.pledge && (
        <ConfirmPledge from={offer.to} to={offer.from} terms={offer.ask.pledge} onConfirm={take} onClose={() => setSealing(false)} />
      )}
    </section>
  );
}

function OpenOffer({ offer }: { offer: Offer }) {
  const { session, you } = usePlay();
  const { who, does } = useNaming();
  return (
    <li>
      <span>
        {does(offer.from, 'offer', 'offers')} {offer.to === you ? 'you' : who(offer.to)} {describeBundle(offer.give)} for{' '}
        {describeBundle(offer.ask)}.
      </span>
      <Button tone="quiet" onClick={() => session.act({ type: 'withdraw', seat: offer.from, offer: offer.id })}>
        Withdraw
      </Button>
    </li>
  );
}

/** Promises made this flood, with the seals that back them. */
export function Pledges() {
  const { shown, you } = usePlay();
  const { view } = shown;
  const { who, does } = useNaming();
  if (view.pledges.length === 0) return null;
  const state = { open: '', kept: 'Kept.', broken: 'Broken.' };
  return (
    <ul className="pledges" aria-label="Pledges this flood">
      {view.pledges.map((pledge) => (
        <li key={pledge.id} className={pledge.status}>
          <SealIcon house={view.players[pledge.from]!.house} size={24} />
          <span>
            {does(pledge.from, 'have', 'has')} pledged to {pledge.to === you ? 'you' : who(pledge.to)}: {tierName(pledge.tier)},{' '}
            {SIDE_NAMES[pledge.side]}. <strong>{state[pledge.status]}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One form for a gift, a pledge or a two-sided offer. Its button always says which. */
function DealMaker() {
  const { session, shown, you } = usePlay();
  const { view, people } = shown;
  const [chosenFrom, setFrom] = useState<Seat>(you ?? people[0]!);
  const from = you ?? chosenFrom;
  const [chosenTo, setTo] = useState<Seat | null>(null);
  const to = chosenTo === from ? null : chosenTo;
  const [give, setGive] = useState<Bundle>(EMPTY);
  const [ask, setAsk] = useState<Bundle>(EMPTY);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [sealing, setSealing] = useState(false);
  const names = view.players.map((p) => p.name);

  const actions: Action[] = [];
  if (to !== null) {
    if (!isEmpty(ask)) actions.push({ type: 'offer', seat: from, to, give, ask });
    else {
      if (give.grain > 0) actions.push({ type: 'give', seat: from, to, grain: give.grain });
      if (give.pledge) actions.push({ type: 'pledge', seat: from, to, ...give.pledge });
    }
  }
  const why = actions.map((action) => session.why(action)).find(Boolean) ?? null;
  const partner = to === null ? '' : names[to]!;
  const label = !isEmpty(ask)
    ? `Offer this to ${partner}`
    : give.grain > 0 && give.pledge
      ? `Give ${partner} ${give.grain} grain and a pledge`
      : give.pledge
        ? `Pledge to ${partner}`
        : `Give ${partner} ${give.grain} grain`;

  const send = () => {
    setSealing(false);
    for (const action of actions) {
      const refused = session.act(action);
      if (refused) {
        setRefusal(refused);
        return;
      }
    }
    setRefusal(null);
    setGive(EMPTY);
    setAsk(EMPTY);
  };

  return (
    <section className="deal" aria-label="Make a deal">
      {you === null && <SeatPicker label="From" seats={people} value={from} onChange={setFrom} />}
      <SeatPicker
        label={you === null ? 'To' : 'Deal with'}
        seats={names.flatMap((_, seat) => (seat === from ? [] : [seat]))}
        value={to}
        onChange={setTo}
      />
      {to !== null && (
        <>
          <div className="deal-sides">
            <BundleForm title={you === null ? `${names[from]} gives` : 'You give'} seat={from} bundle={give} onChange={setGive} />
            <BundleForm title={you === null ? `${names[from]} asks for` : 'You ask for'} seat={to} bundle={ask} onChange={setAsk} />
          </div>
          {actions.length > 0 ? (
            <Button tone="main" className="send-deal" why={why} onClick={() => (give.pledge ? setSealing(true) : send())}>
              {label}
            </Button>
          ) : (
            <p className="note">Set some grain{view.config.pledges ? ' or a pledge' : ''} on either side.</p>
          )}
          {refusal && <p className="why">{refusal}</p>}
        </>
      )}
      {sealing && to !== null && give.pledge && (
        <ConfirmPledge from={from} to={to} terms={give.pledge} offered={!isEmpty(ask)} onConfirm={send} onClose={() => setSealing(false)} />
      )}
    </section>
  );
}

function SeatPicker({
  label,
  seats,
  value,
  onChange,
}: {
  label: string;
  seats: Seat[];
  value: Seat | null;
  onChange: (seat: Seat) => void;
}) {
  const { shown } = usePlay();
  return (
    <fieldset className="seat-picker">
      <legend>{label}</legend>
      {seats.map((seat) => {
        const player = shown.view.players[seat]!;
        return (
          <button
            key={seat}
            type="button"
            className={seat === value ? 'seat on' : 'seat'}
            aria-pressed={seat === value}
            onClick={() => onChange(seat)}
          >
            <SeatChip house={player.house} size={20} />
            {player.name}
          </button>
        );
      })}
    </fieldset>
  );
}

function BundleForm({ title, seat, bundle, onChange }: { title: string; seat: Seat; bundle: Bundle; onChange: (bundle: Bundle) => void }) {
  const { shown } = usePlay();
  const { view } = shown;
  const player = view.players[seat]!;
  const terms: PledgeTerms = bundle.pledge ?? { tier: 1, side: 'W' };
  return (
    <fieldset className="bundle">
      <legend>{title}</legend>
      <Stepper
        label={`grain, ${title}`}
        unit="grain"
        value={Math.min(bundle.grain, player.grain)}
        max={player.grain}
        onChange={(grain) => onChange({ ...bundle, grain })}
      />
      {view.config.pledges &&
        (player.seals > 0 ? (
          <Tick label="A pledge" checked={bundle.pledge !== null} onChange={(on) => onChange({ ...bundle, pledge: on ? terms : null })} />
        ) : (
          <p className="note">No seal left to pledge.</p>
        ))}
      {bundle.pledge && (
        <>
          <Choices
            label={`Tier, ${title}`}
            hideLabel
            value={terms.tier}
            options={Array.from({ length: TIER_COUNT }, (_, i) => ({ value: i + 1, name: TIER_NUMERALS[i]! }))}
            onChange={(tier) => onChange({ ...bundle, pledge: { ...terms, tier } })}
          />
          <Choices<Side>
            label={`Side, ${title}`}
            hideLabel
            value={terms.side}
            options={(['W', 'E'] as const).map((side) => ({ value: side, name: capital(SIDE_NAMES[side]) }))}
            onChange={(side) => onChange({ ...bundle, pledge: { ...terms, side } })}
          />
        </>
      )}
    </fieldset>
  );
}

function ConfirmPledge({
  from,
  to,
  terms,
  offered = false,
  onConfirm,
  onClose,
}: {
  from: Seat;
  to: Seat;
  terms: PledgeTerms;
  offered?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { shown, you } = usePlay();
  const { view } = shown;
  const name = view.players[to]!.name;
  const own = from === you;
  const holder = own ? 'your' : `${view.players[from]!.name}'s`;
  return (
    <Dialog title={`Pledge a seal to ${name}?`} onClose={onClose}>
      <p className="reading">
        {offered
          ? `If ${name} accepts, ${own ? 'you promise' : `${view.players[from]!.name} promises`}`
          : own
            ? 'You promise'
            : `${view.players[from]!.name} promises`}{' '}
        that {holder} card in {tierName(terms.tier)} will point {SIDE_NAMES[terms.side]}.
      </p>
      <ul className="reading">
        <li>If it does, the seal comes back.</li>
        <li>
          If it points the other way, or there is no card, {name} keeps the seal. It is worth {view.rules.sealPoints} points to {name} at
          the end.
        </li>
      </ul>
      <div className="button-row end">
        <Button tone="quiet" onClick={onClose}>
          Go back
        </Button>
        <Button tone="main" onClick={onConfirm}>
          {offered ? 'Make the offer' : 'Give the seal'}
        </Button>
      </div>
    </Dialog>
  );
}
