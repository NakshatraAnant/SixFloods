import { HOUSES, MARK_BOX, MARK_STROKE, type HouseId } from '@game/data';

interface Props {
  house: HouseId;
  size?: number | string;
  /** Defaults to the House's own colour. */
  colour?: string;
  /** Thicker lines for very small sizes. */
  weight?: number;
  /** Read the House name aloud. Leave off when the name is written beside it. */
  spoken?: boolean;
}

/** A House's mark. Colour is never used without it. */
export function HouseMark({ house, size = 20, colour, weight = 1, spoken = false }: Props) {
  const { mark, colour: own, name } = HOUSES[house];
  return (
    <svg
      viewBox={`0 0 ${MARK_BOX} ${MARK_BOX}`}
      width={size}
      height={size}
      fill="none"
      stroke={colour ?? own}
      strokeWidth={MARK_STROKE * weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={spoken ? 'img' : 'presentation'}
      aria-label={spoken ? name : undefined}
      aria-hidden={spoken ? undefined : true}
      className="house-mark"
    >
      <path d={mark} />
    </svg>
  );
}
