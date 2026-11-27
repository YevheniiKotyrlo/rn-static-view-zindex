// Samples the screenshot reproduce.sh takes of two rows of a red View overlapping a blue one; exits 1 while the static row shows blue where they overlap, 0 once red, 2 when the run cannot tell.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

function fail(message) {
  console.log(`step failed: ${message}`);
  process.exit(2);
}

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toUpLeft = Math.abs(estimate - upLeft);
  if (toLeft <= toUp && toLeft <= toUpLeft) {
    return left;
  }
  return toUp <= toUpLeft ? up : upLeft;
}

function predictor(filter, left, up, upLeft) {
  switch (filter) {
    case 0:
      return 0;
    case 1:
      return left;
    case 2:
      return up;
    case 3:
      return (left + up) >> 1;
    case 4:
      return paeth(left, up, upLeft);
    default:
      throw new Error(`unknown PNG row filter ${filter}`);
  }
}

function decodePng(path) {
  const file = readFileSync(path);
  if (file.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`${path} is not a PNG`);
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const compressed = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const body = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      const [bitDepth, colorType] = [body[8], body[9]];
      const interlaced = body[12] !== 0;
      if (bitDepth !== 8 || interlaced || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`${path} is not an 8-bit, non-interlaced RGB or RGBA PNG`);
      }
      channels = colorType === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      compressed.push(body);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const filtered = inflateSync(Buffer.concat(compressed));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  const emptyRow = Buffer.alloc(stride);
  for (let row = 0; row < height; row += 1) {
    const filter = filtered[row * (stride + 1)];
    const line = filtered.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1));
    const current = pixels.subarray(row * stride, (row + 1) * stride);
    const previous = row > 0 ? pixels.subarray((row - 1) * stride, row * stride) : emptyRow;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= channels ? current[index - channels] : 0;
      const upLeft = index >= channels ? previous[index - channels] : 0;
      current[index] = (line[index] + predictor(filter, left, previous[index], upLeft)) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

function parseBounds(argument, what, image) {
  const match = /^(\d+),(\d+),(\d+),(\d+)$/.exec(argument ?? '');
  if (!match) {
    fail(`the bounds of the ${what} are "${argument}", not "<left>,<top>,<right>,<bottom>"`);
  }
  const [left, top, right, bottom] = match.slice(1).map(Number);
  if (left >= right || top >= bottom || right > image.width || bottom > image.height) {
    fail(`the bounds of the ${what}, ${argument}, are not inside the ${image.width}x${image.height} screenshot`);
  }
  return { left, top, right, bottom };
}

function colourAt(image, x, y) {
  const at = (Math.round(y) * image.width + Math.round(x)) * image.channels;
  return [image.pixels[at], image.pixels[at + 1], image.pixels[at + 2]];
}

function nameOf([r, g, b]) {
  if (r > 200 && g < 60 && b < 60) return 'red';
  if (b > 200 && r < 60 && g < 60) return 'blue';
  return `rgb(${r}, ${g}, ${b})`;
}

function sample(image, box, what) {
  const dp = (box.right - box.left) / 150;
  const middle = (box.top + box.bottom) / 2;
  const redAlone = nameOf(colourAt(image, box.left + 25 * dp, middle));
  const overlap = nameOf(colourAt(image, box.left + 75 * dp, middle));
  const blueAlone = nameOf(colourAt(image, box.left + 125 * dp, middle));
  console.log(`${what}: ${box.right - box.left}x${box.bottom - box.top} px; at 25 dp: ${redAlone}; at 75 dp, where the two overlap: ${overlap}; at 125 dp: ${blueAlone}`);
  return { redAlone, overlap, blueAlone };
}

const [screenshot, staticArgument, relativeArgument] = process.argv.slice(2);
let image;
try {
  image = decodePng(screenshot);
} catch (error) {
  fail(error.message);
}
const staticRow = sample(image, parseBounds(staticArgument, 'static row', image), "position: 'static', zIndex: 1");
const relativeRow = sample(image, parseBounds(relativeArgument, 'relative row', image), "position: 'relative', zIndex: 1");

if (relativeRow.redAlone !== 'red' || relativeRow.overlap !== 'red' || relativeRow.blueAlone !== 'blue') {
  console.log("SUMMARY: the 'relative' row does not show red over blue where the run looks for it, so the run cannot tell");
  process.exit(2);
}
if (staticRow.redAlone !== 'red' || staticRow.blueAlone !== 'blue') {
  console.log("SUMMARY: the 'static' row does not show red and blue where the run looks for them, so the run cannot tell");
  process.exit(2);
}
if (staticRow.overlap === 'red') {
  console.log("SUMMARY: the 'static' View with zIndex 1 stacks over its sibling, as the 'relative' one does; exit 0");
  process.exit(0);
}
if (staticRow.overlap === 'blue') {
  console.log("SUMMARY: the 'static' View's zIndex 1 stacks nothing: its later sibling covers it, where the 'relative' View with zIndex 1 stacks over it; exit 1");
  process.exit(1);
}
console.log(`SUMMARY: the 'static' row shows ${staticRow.overlap} where the two overlap, neither red nor blue`);
process.exit(2);
