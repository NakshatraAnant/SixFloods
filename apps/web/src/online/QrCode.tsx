import { useMemo } from 'react';
import { encode } from 'uqr';

/** A code to point a phone camera at. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = encode(text, { ecc: 'M', border: 3 });
    const squares = code.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x},${y}h1v1h-1z` : '')));
    return { size: code.size, path: squares.join('') };
  }, [text]);
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={`M0,0h${size}v${size}h-${size}z`} fill="#fff" />
      <path d={path} fill="#17212B" />
    </svg>
  );
}
