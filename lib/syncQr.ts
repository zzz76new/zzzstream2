
import { isSyncCode } from './syncProtocol';

const size = 21;
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

// Version 1-L fits the 24-character alphanumeric sync code in one block.
function codewords(code: string) {
  const bits: number[] = [];
  function append(value: number, length: number) {
    for (let index = length - 1; index >= 0; index--) bits.push((value >>> index) & 1);
  }
  append(2, 4);
  append(code.length, 9);
  for (let index = 0; index < code.length; index += 2) {
    append(alphabet.indexOf(code[index]) * 45 + alphabet.indexOf(code[index + 1]), 11);
  }
  append(0, Math.min(4, 152 - bits.length));
  append(0, (8 - bits.length % 8) % 8);
  const data: number[] = [];
  for (let index = 0; index < bits.length; index += 8) {
    data.push(bits.slice(index, index + 8).reduce((byte, bit) => (byte << 1) | bit, 0));
  }
  while (data.length < 19) data.push(data.length % 2 === 0 ? 0x11 : 0xec);

  const generator = [127, 122, 154, 164, 11, 68, 117];
  const remainder = Array<number>(7).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift()!;
    remainder.push(0);
    for (const [index, coefficient] of generator.entries()) remainder[index] ^= multiply(coefficient, factor);
  }
  return [...data, ...remainder];
}

function multiply(left: number, right: number) {
  let result = 0;
  for (let index = 0; index < 8; index++) {
    if (right & 1) result ^= left;
    right >>>= 1;
    left = (left << 1) ^ (left & 0x80 ? 0x11d : 0);
  }
  return result;
}

export function syncQrPath(code: string) {
  if (!isSyncCode(code)) return '';
  const grid = Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));
  function draw(x: number, y: number, dark: boolean) {
    if (x >= 0 && x < size && y >= 0 && y < size) grid[y][x] = dark;
  }
  for (const [left, top] of [[3, 3], [17, 3], [3, 17]]) {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const distance = Math.max(Math.abs(x), Math.abs(y));
      draw(left + x, top + y, distance !== 2 && distance !== 4);
    }
  }
  for (let index = 8; index < 13; index++) {
    draw(index, 6, index % 2 === 0);
    draw(6, index, index % 2 === 0);
  }
  const format = (index: number) => ((0x77c4 >>> index) & 1) === 1;
  for (let index = 0; index < 6; index++) draw(8, index, format(index));
  draw(8, 7, format(6));
  draw(8, 8, format(7));
  draw(7, 8, format(8));
  for (let index = 9; index < 15; index++) draw(14 - index, 8, format(index));
  for (let index = 0; index < 8; index++) draw(size - 1 - index, 8, format(index));
  for (let index = 8; index < 15; index++) draw(8, size - 15 + index, format(index));
  draw(8, size - 8, true);

  const bytes = codewords(code);
  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < size; step++) {
      const y = upward ? size - 1 - step : step;
      for (let x = right; x >= right - 1; x--) {
        if (grid[y][x] !== null) continue;
        const bit = (bytes[bitIndex >>> 3] >>> (7 - bitIndex % 8)) & 1;
        draw(x, y, Boolean(bit ^ ((x + y) % 2 === 0 ? 1 : 0)));
        bitIndex++;
      }
    }
    upward = !upward;
  }

  return grid.flatMap((row, y) => row.flatMap((dark, x) => dark ? ['M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'] : [])).join('');
}
