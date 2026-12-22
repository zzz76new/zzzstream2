#!/usr/bin/env node
/**
 * Trích dấu vân tay hình ảnh (64-bit dHash) từ video nhà tài trợ mẫu
 * và lưu vào lib/sponsorFingerprints.json (KHÔNG dựa trên thời lượng).
 *
 * Cách dùng:
 *   node scripts/sponsor-fingerprint.mjs <video-path> [label] [--host=...] [--path=...] [--regex=...]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const positional = args.filter((arg) => !arg.startsWith('--'));
const videoPath = positional[0];
const label = positional[1] || 'nhà tài trợ';

if (!videoPath) {
  console.error('Cách dùng: node scripts/sponsor-fingerprint.mjs <video-path> [label] [--host=...] [--path=...] [--regex=...]');
  process.exit(1);
}

const resolvedVideo = path.resolve(videoPath);
if (!fs.existsSync(resolvedVideo)) {
  console.error(`Không tìm thấy file: ${resolvedVideo}`);
  process.exit(1);
}

const hostKeywords = args.filter((arg) => arg.startsWith('--host=')).map((arg) => arg.slice('--host='.length).trim()).filter(Boolean);
const pathKeywords = args.filter((arg) => arg.startsWith('--path=')).map((arg) => arg.slice('--path='.length).trim()).filter(Boolean);
const pathRegex = args.find((arg) => arg.startsWith('--regex='))?.slice('--regex='.length).trim() || '';

function probeDurationForSamplingOnly(file) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file],
      { encoding: 'utf8' },
    ).trim();
    const val = Number.parseFloat(out);
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function extractDHashHex(file, timestampSec) {
  try {
    const raw = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-ss', String(timestampSec), '-i', file, '-frames:v', '1', '-vf', 'scale=9:8,format=gray', '-f', 'rawvideo', 'pipe:1'],
      { maxBuffer: 1024 * 1024 },
    );
    if (raw.length < 72) return null;
    let bits = 0n;
    let idx = 0;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (raw[y * 9 + x] > raw[y * 9 + x + 1]) bits |= 1n << BigInt(63 - idx);
        idx++;
      }
    }
    return bits.toString(16).padStart(16, '0');
  } catch {
    return null;
  }
}

function hamming(a, b) {
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b);
  let count = 0;
  while (xor > 0n) {
    count += Number(xor & 1n);
    xor >>= 1n;
  }
  return count;
}

const sampleDuration = probeDurationForSamplingOnly(resolvedVideo);
const frameHashes = [];
if (sampleDuration > 0) {
  for (let t = 0.8; t < sampleDuration - 0.5; t += 1.5) {
    const hash = extractDHashHex(resolvedVideo, Number(t.toFixed(2)));
    if (hash && !frameHashes.some((prev) => hamming(prev, hash) <= 3)) {
      frameHashes.push(hash);
    }
  }
}

const dbPath = path.resolve(process.cwd(), 'lib', 'sponsorFingerprints.json');
const current = fs.existsSync(dbPath)
  ? JSON.parse(fs.readFileSync(dbPath, 'utf8'))
  : { version: 1, description: '', patterns: [] };

const id = `${path.basename(resolvedVideo, path.extname(resolvedVideo)).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;
const entry = {
  id,
  label,
  ...(hostKeywords.length ? { hostKeywords } : {}),
  ...(pathKeywords.length ? { pathKeywords } : {}),
  ...(pathRegex ? { pathRegex } : {}),
  ...(frameHashes.length ? { frameHashes } : {}),
};

current.patterns = Array.isArray(current.patterns) ? [...current.patterns, entry] : [entry];
fs.writeFileSync(dbPath, JSON.stringify(current, null, 2) + '\n', 'utf8');

console.log(`Đã thêm dấu vân tay hình ảnh (${frameHashes.length} frame dHash, không lưu thời lượng) vào ${dbPath}`);
