import asset from './hls-asset.json';

export type HlsInstance = {
  attachMedia: (media: HTMLVideoElement) => void;
  loadSource: (url: string) => void;
  on: (event: string, callback: (event: string, data: { fatal: boolean }) => void) => void;
  destroy: () => void;
  levels: { height: number; bitrate: number; name?: string }[];
  audioTracks?: { name?: string; lang?: string }[];
  nextLevel: number;
  audioTrack: number;
};

type HlsConstructor = {
  new (options: { enableWorker: boolean; startPosition?: number }): HlsInstance;
  isSupported: () => boolean;
  Events: { ERROR: string; MANIFEST_PARSED: string; LEVELS_UPDATED: string; AUDIO_TRACKS_UPDATED: string; AUDIO_TRACK_SWITCHED: string };
};

let loader: Promise<HlsConstructor> | undefined;

async function loadScript(url: string) {
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.integrity = asset.integrity;
    script.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(fail, 8000);
    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('HLS player unavailable'));
    }
    script.onload = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
}

async function findPlayer() {
  const browser = window as Window & { Hls?: HlsConstructor };
  if (browser.Hls) return browser.Hls;
  for (const url of [asset.path, ...asset.mirrors]) {
    await loadScript(url).catch(() => undefined);
    if (browser.Hls) return browser.Hls;
  }
  throw new Error('HLS player unavailable');
}

export function loadHls(): Promise<HlsConstructor> {
  loader ??= findPlayer().catch((error: unknown) => {
    loader = undefined;
    throw error;
  });
  return loader;
}
