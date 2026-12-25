import { readFile, writeFile } from 'node:fs/promises';

// Use the tag only as data, never as part of a shell command.
export function releaseVersion(tag = process.env.RELEASE_TAG || process.env.GITHUB_REF_NAME || 'v0.2.10') {
  const match = /^v(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})(?:-([0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*))?$/.exec(tag);
  if (!match) throw new Error('Release tag must look like v1.2.3 or v1.2.3-beta.1');
  const [, major, minor, patch] = match;
  return { name: tag.slice(1), code: Number(major) * 1_000_000 + Number(minor) * 1_000 + Number(patch) + 1 };
}

export async function setPackageVersion(file, version) {
  const pkg = JSON.parse(await readFile(file, 'utf8'));
  pkg.version = version;
  await writeFile(file, JSON.stringify(pkg, null, 2) + '\n');
}
