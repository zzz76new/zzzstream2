import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import asset from '../lib/hls-asset.json' with { type: 'json' };

const destination = fileURLToPath(new URL(`../public${asset.path}`, import.meta.url));

function matches(bytes) {
  return `sha256-${createHash('sha256').update(bytes).digest('base64')}` === asset.integrity;
}

async function install() {
  const existing = await readFile(destination).catch(() => null);
  if (existing && matches(existing)) return;

  for (const url of asset.mirrors) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) continue;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!matches(bytes)) continue;
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, bytes);
      console.log('Da cai trinh phat HLS cuc bo va kiem tra ma toan ven.');
      return;
    } catch {
      // Try the other distribution endpoint.
    }
  }
  console.warn('Chua tai duoc bo phat cuc bo. StreamX se thu dung CDN khi mo video.');
}

await install();
