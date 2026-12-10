import { Volume2, VolumeX } from 'lucide-react';

export default function VolumeControl({ volume, muted, onMute, onVolume }: {
  volume: number;
  muted: boolean;
  onMute: () => void;
  onVolume: (volume: number) => void;
}) {
  return (
    <div className="streamx-volume">
      <button type="button" aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} onClick={onMute}>
        {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
      </button>
      <div className="streamx-volume-panel">
        <input type="range" min={0} max={100} step={1} value={Math.round(volume * 100)}
          aria-label="Âm lượng" aria-valuetext={`${Math.round(volume * 100)}%`} onChange={(event) => onVolume(event.currentTarget.valueAsNumber / 100)} />
      </div>
    </div>
  );
}
