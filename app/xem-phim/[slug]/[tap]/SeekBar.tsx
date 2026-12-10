import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { formatWatchTime } from '@/lib/watchHistory';

export type BufferedRange = { start: number; end: number };

export default function SeekBar({ time, duration, buffered, onSeek, onStep, onDragChange }: {
  time: number;
  duration: number;
  buffered: BufferedRange[];
  onSeek: (seconds: number) => void;
  onStep: (seconds: number) => void;
  onDragChange: (dragging: boolean) => void;
}) {
  const [position, setPosition] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const pointer = useRef<number | null>(null);
  const bounds = useRef<DOMRect | null>(null);
  const ratio = duration ? Math.min(1, time / duration) : 0;
  const shownRatio = dragging ? position ?? ratio : ratio;

  function getPosition(event: PointerEvent<HTMLInputElement>) {
    const rect = bounds.current ?? event.currentTarget.getBoundingClientRect();
    return rect.width ? Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) : 0;
  }

  function finish(event: PointerEvent<HTMLInputElement>, commit: boolean) {
    if (pointer.current !== event.pointerId) return;
    const nextPosition = commit ? getPosition(event) : null;
    if (nextPosition !== null) onSeek(nextPosition * duration);
    pointer.current = null;
    bounds.current = null;
    setDragging(false);
    onDragChange(false);
    setPosition(event.pointerType === 'mouse' ? nextPosition : null);
  }

  return (
    <div className="streamx-seek" data-dragging={dragging}
      style={{ '--played': `${shownRatio * 100}%`, '--preview': `${(position ?? 0) * 100}%` } as CSSProperties}>
      <input type="range" min={0} max={duration || 1} step="any" value={shownRatio * duration}
        aria-label="Tua phim" aria-valuemin={0} aria-valuemax={duration || 1} aria-valuenow={shownRatio * duration}
        aria-valuetext={`${formatWatchTime(shownRatio * duration)} / ${formatWatchTime(duration)}`}
        disabled={!duration}
        onChange={(event) => { if (pointer.current === null) onSeek(event.currentTarget.valueAsNumber); }}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const direction = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(event.key) ? -1 : 0;
          if (!direction) return;
          event.preventDefault();
          onStep(direction * 10);
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || pointer.current !== null) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          bounds.current = event.currentTarget.getBoundingClientRect();
          pointer.current = event.pointerId;
          setDragging(true);
          onDragChange(true);
          setPosition(getPosition(event));
        }}
        onPointerMove={(event) => {
          if (pointer.current === event.pointerId || (pointer.current === null && event.pointerType === 'mouse')) {
            setPosition(getPosition(event));
          }
        }}
        onPointerLeave={() => { if (pointer.current === null) setPosition(null); }}
        onPointerUp={(event) => finish(event, true)}
        onPointerCancel={(event) => finish(event, false)}
        onLostPointerCapture={(event) => finish(event, false)}
      />
      <div className="streamx-seek-rail" aria-hidden="true">
        {buffered.map(({ start, end }) => (
          <span className="streamx-seek-buffer" key={start} style={{ left: `${start * 100}%`, width: `${(end - start) * 100}%` }} />
        ))}
        <span className="streamx-seek-played" />
        <span className="streamx-seek-thumb" />
      </div>
      {position !== null && <span className="streamx-seek-tooltip" aria-hidden="true">{formatWatchTime(position * duration)}</span>}
    </div>
  );
}
