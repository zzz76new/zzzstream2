import { Settings2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';

export const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export type MediaOptions = {
  options: string[];
  selected: number;
  onSelect: (index: number) => void;
};

export default function PlaybackSettings({ open, onToggle, rate, onRate, quality, audio, subtitles, sourceControls, autoSkipSponsor, onToggleAutoSkipSponsor }: {
  open: boolean;
  onToggle: () => void;
  rate: number;
  onRate: (rate: number) => void;
  quality: MediaOptions;
  audio: MediaOptions;
  subtitles: MediaOptions;
  sourceControls?: ReactNode;
  autoSkipSponsor?: boolean;
  onToggleAutoSkipSponsor?: (enabled: boolean) => void;
}) {
  const id = useId();
  const groups = [
    { label: 'Phụ đề', ...subtitles, defaultLabel: 'Tắt', minChoices: 1 },
    { label: 'Âm thanh', ...audio, defaultLabel: null, minChoices: 2 },
    { label: 'Chất lượng', ...quality, defaultLabel: 'Tự động', minChoices: 2 },
  ];

  return (
    <div className="streamx-settings">
      <button type="button" aria-label="Cài đặt phát" aria-expanded={open} aria-controls={open ? id : undefined} onClick={onToggle}>
        <Settings2 aria-hidden="true" />
      </button>
      {open && <div id={id} className="streamx-settings-panel" role="group" aria-label="Cài đặt phát">
        <label>Tốc độ phát
          <select value={rate} onChange={(event) => onRate(Number(event.currentTarget.value))}>
            {rates.map((value) => <option key={value} value={value}>{value}×</option>)}
          </select>
        </label>
        {groups.filter(({ options, minChoices }) => options.length >= minChoices).map((group) => (
          <label key={group.label}>{group.label}
            <select value={group.defaultLabel ? group.selected : Math.max(group.selected, 0)}
              onChange={(event) => group.onSelect(Number(event.currentTarget.value))}>
              {group.defaultLabel && <option value={-1}>{group.defaultLabel}</option>}
              {group.options.map((label, index) => <option key={index} value={index}>{label}</option>)}
            </select>
          </label>
        ))}
        {onToggleAutoSkipSponsor && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <span>Tự tua nhà tài trợ</span>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(autoSkipSponsor)}
              onClick={() => onToggleAutoSkipSponsor(!autoSkipSponsor)}
              className={`min-h-9 min-w-[54px] rounded-full border px-2.5 text-xs font-semibold transition-colors ${
                autoSkipSponsor
                  ? 'border-[var(--accent-soft-border)] bg-[var(--accent-solid)] text-white'
                  : 'border-white/25 bg-white/10 text-zinc-300'
              }`}
            >
              {autoSkipSponsor ? 'Bật' : 'Tắt'}
            </button>
          </div>
        )}
        {sourceControls}
      </div>}
    </div>
  );
}
