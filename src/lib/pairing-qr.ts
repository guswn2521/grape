// QR version 6-L, byte mode. The only inputs are short, printable ASCII pairing
// URLs. Keeping this local means the temporary invitation never leaves the PC.
const size = 41;
const blockLength = 68;
const parityLength = 18;
const formatWords = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];

function multiply(a: number, b: number) {
  let result = 0;
  while (b) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 256) a ^= 0x11d;
    b >>= 1;
  }
  return result;
}

// QR Reed–Solomon check bytes, computed separately for each data block.
function parity(block: number[]) {
  let generator = [1];
  let root = 1;
  for (let i = 0; i < parityLength; i++) {
    generator = [...generator, 0].map((n, j) => n ^ multiply(generator[j - 1] ?? 0, root));
    root = multiply(root, 2);
  }
  const work = block.concat(Array(parityLength).fill(0));
  for (let i = 0; i < block.length; i++) {
    const lead = work[i];
    for (let j = 0; j < generator.length; j++) work[i + j] ^= multiply(lead, generator[j]);
  }
  return work.slice(block.length);
}

const byte = (n: number) => n.toString(2).padStart(8, "0");

function payload(text: string) {
  const bits = "0100" + byte(text.length) + Array.from(text, c => byte(c.charCodeAt(0))).join("") + "0000";
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8), 2));
  for (let pad = 0; data.length < blockLength * 2; pad++) data.push(pad % 2 ? 0x11 : 0xec);
  const blocks = [data.slice(0, blockLength), data.slice(blockLength)].map(b => b.concat(parity(b)));
  return blocks[0].map((n, i) => byte(n) + byte(blocks[1][i])).join("") + "0000000";
}

const masks: ((x: number, y: number) => number)[] = [
  (x, y) => (x + y) % 2,
  (_, y) => y % 2,
  x => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2,
  (x, y) => x * y % 2 + x * y % 3,
  (x, y) => (x * y % 2 + x * y % 3) % 2,
  (x, y) => ((x + y) % 2 + x * y % 3) % 2,
];

function encode(bits: string, mask: number) {
  const rows = Array.from({ length: size }, () => new Array<boolean>(size));
  for (let i = 8; i < size - 8; i++) rows[6][i] = rows[i][6] = i % 2 === 0;
  // Finder marks with white separators, then the single alignment mark.
  for (const [cx, cy, radius] of [[3, 3, 4], [37, 3, 4], [3, 37, 4], [34, 34, 2]]) {
    for (let y = Math.max(0, cy - radius); y <= Math.min(size - 1, cy + radius); y++) {
      for (let x = Math.max(0, cx - radius); x <= Math.min(size - 1, cx + radius); x++) {
        const d = Math.max(Math.abs(cx - x), Math.abs(cy - y));
        rows[y][x] = radius === 2 ? d !== 1 : d !== 2 && d !== 4;
      }
    }
  }
  // Two copies of the format bits, skipping the timing marks in row/column 6.
  for (let i = 0; i < 15; i++) {
    const dark = Boolean(formatWords[mask] & (1 << i));
    if (i < 8) rows[i < 6 ? i : i + 1][8] = rows[8][size - 1 - i] = dark;
    else rows[8][i === 8 ? 7 : 14 - i] = rows[size - 15 + i][8] = dark;
  }
  rows[size - 8][8] = true;

  let offset = 0;
  let up = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let i = 0; i < size; i++) {
      const y = up ? size - 1 - i : i;
      for (let x = right; x >= right - 1; x--) {
        if (rows[y][x] !== undefined) continue;
        rows[y][x] = (bits[offset++] === "1") !== (masks[mask](x, y) === 0);
      }
    }
    up = !up;
  }
  return rows;
}

function penalty(rows: boolean[][]) {
  let dark = 0;
  let score = 0;
  const columns = rows.map((_, x) => rows.map(row => row[x]));
  for (const line of [...rows, ...columns]) {
    const bits = line.map(Number).join("");
    for (const run of bits.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    score += (bits.match(/(?=10111010000|00001011101)/g)?.length ?? 0) * 40;
  }
  rows.forEach((row, y) => row.forEach((value, x) => {
    if (value) dark++;
    if (x && y && value === row[x - 1] && value === rows[y - 1][x] && value === rows[y - 1][x - 1]) score += 3;
  }));
  return score + 10 * Math.floor(Math.abs(20 * dark / (size * size) - 10));
}

/** Row-major dark modules. Render with a white margin of at least four modules. */
export function qrMatrix(text: string): boolean[][] {
  if (!/^[ -~]{1,134}$/.test(text)) throw new RangeError("QR 연결 주소 형식을 확인해 주세요.");
  const bits = payload(text);
  let best: boolean[][] = [];
  let cost = Infinity;
  for (let i = 0; i < masks.length; i++) {
    const matrix = encode(bits, i);
    const score = penalty(matrix);
    if (score < cost) {
      cost = score;
      best = matrix;
    }
  }
  return best;
}
