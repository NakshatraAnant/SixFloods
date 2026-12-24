import { DISTRICT_NAMES, HOUSES, MARK_BOX, MARK_STROKE, TIER_COUNT, type HouseId, type Side } from '@game/data';
import type { ReactNode } from 'react';
import { onHouse } from './pieces.tsx';

/** Small line drawings in the same pen as the House marks. They always sit beside words, so they are hidden from screen readers. */
function Icon({ children, size = 20, label }: { children: ReactNode; size?: number; label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="icon"
      role={label ? 'img' : 'presentation'}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  );
}

type IconProps = { size?: number; label?: string };

export const GrainIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 22V9" />
    <path d="M12 9c-2.6-1-2.6-4.5 0-7c2.6 2.5 2.6 6 0 7Z" fill="#e2bb58" />
    <path d="M12 15c-3.8.4-5.6-1.9-5.7-5c3.3 0 5.5 1.6 5.7 5Z" fill="#e2bb58" />
    <path d="M12 15c3.8.4 5.6-1.9 5.7-5c-3.3 0-5.5 1.6-5.7 5Z" fill="#e2bb58" />
  </Icon>
);

export const CardsIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="2.5" y="8" width="15" height="11" rx="1.5" fill="#fbf8f1" />
    <path d="M6.5 5h14.500v10.5" />
    <path d="M6 13.500q1.9-2.2 3.8 0t3.8 0" />
  </Icon>
);

export const SealIcon = ({ house, size = 20, label }: IconProps & { house: HouseId }) => (
  <svg
    viewBox="0 0 40 40"
    width={size}
    height={size}
    className="icon"
    role={label ? 'img' : 'presentation'}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    <path
      d="M20 1.500l4.3 3.2 5.3-.6 2.1 4.9 4.9 2.1-.6 5.300L39 20l-3 4.3.6 5.3-4.9 2.1-2.1 4.9-5.3-.6L20 38.500l-4.3-3.2-5.3.6-2.1-4.9-4.9-2.1.6-5.300L1 20l3-4.3-.6-5.3 4.9-2.1 2.1-4.9 5.3.6Z"
      fill={HOUSES[house].colour}
      stroke="#17212b"
      strokeWidth="1.4"
    />
    <path
      d={HOUSES[house].mark}
      transform={`translate(8 8) scale(${24 / MARK_BOX})`}
      fill="none"
      stroke={onHouse(house)}
      strokeWidth={MARK_STROKE * 1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const WindIcon = ({ wind, size = 20, label }: IconProps & { wind: Side }) => (
  <Icon size={size} label={label}>
    <g transform={wind === 'W' ? 'rotate(180 12 12)' : undefined}>
      <path d="M2 12h19M15 5.500l6.5 6.500l-6.5 6.500M5 7.500h9M7 16.500h7" />
    </g>
  </Icon>
);

export const SoundIcon = ({ on, ...props }: IconProps & { on: boolean }) => (
  <Icon {...props}>
    <path d="M3 9.500v5h4l5 4.500v-14l-5 4.500Z" fill="currentColor" />
    {on ? <path d="M15.5 9q2 3 0 6M18.5 6.500q3.8 5.5 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}
  </Icon>
);

export const PauseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M8 5v14M16 5v14" strokeWidth="3" />
  </Icon>
);
export const PlayIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 4.500l12 7.500l-12 7.500Z" fill="currentColor" />
  </Icon>
);
export const StepIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 4.500l9.5 7.500l-9.5 7.500Z" fill="currentColor" />
    <path d="M18.5 5v14" strokeWidth="2.6" />
  </Icon>
);
export const SkipIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 5l8 7l-8 7ZM12 5l8 7l-8 7Z" fill="currentColor" />
  </Icon>
);
export const CloseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5.5 5.500l13 13M18.5 5.500l-13 13" strokeWidth="2.2" />
  </Icon>
);
export const CheckIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4.5 12.500l5 5.500l10-12" strokeWidth="2.6" />
  </Icon>
);
export const MenuIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3.5 6.500h17M3.5 12h17M3.5 17.500h17" strokeWidth="2" />
  </Icon>
);
export const SluiceIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M5 3v18M19 3v18M5 10h14M12 10V3" strokeWidth="2.2" />
  </Icon>
);

/** The six mouths of the delta, with the ones a prophecy names filled in. */
export function MouthMap({ mouths, size = 132 }: { mouths: number[]; size?: number | string }) {
  const count = DISTRICT_NAMES[TIER_COUNT - 1]!.length;
  return (
    <svg viewBox="0 0 132 34" width={size} className="mouth-map" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const named = mouths.includes(i);
        return (
          <g key={DISTRICT_NAMES[TIER_COUNT - 1]![i]} transform={`translate(${i * 22} 0)`}>
            <rect
              x={1.5}
              y={6}
              width={19}
              height={14}
              rx={2}
              fill={named ? '#1f6aa5' : '#fbf8f1'}
              stroke="#17212b"
              strokeWidth={named ? 1.6 : 1}
            />
            {named && <path d="M5 13q3-3 6 0t6 0" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />}
          </g>
        );
      })}
      <path d="M0 27q5.5-4 11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0t11 0" fill="none" stroke="#1f6aa5" strokeWidth={1.2} />
    </svg>
  );
}
