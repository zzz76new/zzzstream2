import { copyFile, mkdir } from 'node:fs/promises';
import { releaseVersion, setPackageVersion } from '../release-version.mjs';

const assets = new URL('./assets/', import.meta.url);
await mkdir(assets, { recursive: true });
await copyFile(new URL('../../app/icon.png', import.meta.url), new URL('icon.png', assets));
await setPackageVersion(new URL('./package.json', import.meta.url), releaseVersion().name);
