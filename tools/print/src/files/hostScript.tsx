import { hostScript, PRODUCT_NAME, type Rules } from '@game/data';
import { HowToTurn } from '@game/ui';
import type { ReactNode } from 'react';
import { CropMarks, Overlay, Ruler, Sheet } from '../sheet.tsx';

/** One page: how to teach the learning game. */
export function hostScriptFile(rules: Rules): ReactNode {
  const script = hostScript(rules);
  return (
    <Sheet className="page-text host-script">
      <h1>Teach the game in {script.minutes} minutes</h1>
      <p className="lead">
        For the person who runs the table. This teaches First Flood, the learning game of {PRODUCT_NAME}. Read the words aloud, or say them
        your own way.
      </p>
      <div className="host-top">
        <div>
          <h2>Before people sit down</h2>
          <ul>
            {script.before.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <HowToTurn />
      </div>
      <table className="host-steps">
        <thead>
          <tr>
            <th scope="col">Minute</th>
            <th scope="col">Say</th>
            <th scope="col">Do</th>
          </tr>
        </thead>
        <tbody>
          {script.steps.map((step) => (
            <tr key={step.title}>
              <td className="host-minute">
                {step.from} to {step.to}
              </td>
              <td>
                <h3>{step.title}</h3>
                <p>{step.say}</p>
              </td>
              <td>{step.show}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="host-end">
        <div>
          <h2>While they play</h2>
          <ul>
            {script.during.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Afterwards</h2>
          <ul>
            {script.after.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>
      <Overlay>
        <CropMarks xs={[10, 200]} ys={[10, 287]} />
        <Ruler x={15} y={277} />
      </Overlay>
    </Sheet>
  );
}
