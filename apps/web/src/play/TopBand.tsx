import { MenuIcon, SoundIcon } from '@game/ui';
import { useState } from 'react';
import { changeSettings, SPEEDS, useSettings, type Speed } from '../settings.ts';
import { sounds } from '../game/sound.ts';
import { STEPS, stepOf } from './status.ts';
import { usePlay } from './context.tsx';
import { GameMenu } from './GameMenu.tsx';

/** Where we are in the year. Always in sight. */
export function TopBand({ onLeave }: { onLeave: () => void }) {
  const { shown } = usePlay();
  const { view } = shown;
  const { sound } = useSettings();
  const [menu, setMenu] = useState(false);
  const step = stepOf(shown);
  const flood =
    view.phase === 'finished' ? 'Final scores' : view.flood === 0 ? 'Setting up' : `Flood ${view.flood} of ${view.config.floods}`;
  return (
    <header className="top-band">
      <p className="flood-count">{flood}</p>
      <ol className="steps" aria-label="Steps of a flood">
        {STEPS.map((name, i) => (
          <li
            key={name}
            className={step === null ? '' : i < step ? 'past' : i === step ? 'now' : ''}
            aria-current={i === step ? 'step' : undefined}
          >
            {name}
          </li>
        ))}
      </ol>
      <div className="band-tools">
        <SpeedPicker />
        <button
          type="button"
          className="icon-button on-deep"
          aria-label="Sound"
          aria-pressed={sound}
          onClick={() => {
            changeSettings({ sound: !sound });
            if (!sound) sounds.wood();
          }}
        >
          <SoundIcon on={sound} />
        </button>
        <button type="button" className="icon-button on-deep" aria-label="Menu" onClick={() => setMenu(true)}>
          <MenuIcon />
        </button>
      </div>
      {menu && <GameMenu onClose={() => setMenu(false)} onLeave={onLeave} />}
    </header>
  );
}

export function SpeedPicker() {
  const { speed } = useSettings();
  return (
    <label className="speed">
      <span>Speed</span>
      <select value={speed} onChange={(event) => changeSettings({ speed: event.target.value as Speed })}>
        {(Object.keys(SPEEDS) as Speed[]).map((id) => (
          <option key={id} value={id}>
            {SPEEDS[id].name}
          </option>
        ))}
      </select>
    </label>
  );
}
