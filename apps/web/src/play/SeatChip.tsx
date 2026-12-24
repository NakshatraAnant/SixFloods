import { HOUSES, type HouseId } from '@game/data';
import { HouseMark, onHouse } from '@game/ui';

/** A House's colour with its mark on it, so colour never speaks alone. */
export function SeatChip({ house, size = 22, spoken = false }: { house: HouseId; size?: number; spoken?: boolean }) {
  return (
    <span className="seat-chip" style={{ background: HOUSES[house].colour, width: size, height: size }}>
      <HouseMark house={house} size={size * 0.82} colour={onHouse(house)} weight={1.35} spoken={spoken} />
    </span>
  );
}
