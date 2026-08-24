const fs = require("fs");
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");

const rawJpeg = fs.readFileSync("assets/icons/logo_signup_signin.jpeg");
const jpegData = jpeg.decode(rawJpeg, { useTArray: true });
const { width, height, data } = jpegData;

const png = new PNG({ width, height });

// Identify background using flood fill from edges
// Checkerboard pattern pixels are neutral grey: R ~ G ~ B, and generally saturation is low (< 25)
const isBg = (idx) => {
  const r = data[idx];
  const g = data[idx + 1];
  const b = data[idx + 2];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  // Neutral grey background checkerboard: max - min <= 20 and lightness is in grey range (25..145)
  return (max - min <= 20) && (r >= 25 && r <= 145);
};

const visited = new Uint8Array(width * height);
const queue = [];

// Seed from borders
for (let x = 0; x < width; x++) {
  queue.push([x, 0]);
  queue.push([x, height - 1]);
}
for (let y = 0; y < height; y++) {
  queue.push([0, y]);
  queue.push([width - 1, y]);
}

while (queue.length > 0) {
  const [x, y] = queue.pop();
  if (x < 0 || x >= width || y < 0 || y >= height) continue;
  const pIdx = y * width + x;
  if (visited[pIdx]) continue;
  visited[pIdx] = 1;

  const idx = pIdx * 4;
  if (isBg(idx)) {
    // Background pixel!
    queue.push([x + 1, y]);
    queue.push([x - 1, y]);
    queue.push([x, y + 1]);
    queue.push([x, y - 1]);
  }
}

let minX = width, minY = height, maxX = 0, maxY = 0;

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const pIdx = y * width + x;
    const idx = pIdx * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    if (visited[pIdx] && isBg(idx)) {
      png.data[idx] = 0;
      png.data[idx + 1] = 0;
      png.data[idx + 2] = 0;
      png.data[idx + 3] = 0;
    } else {
      png.data[idx] = r;
      png.data[idx + 1] = g;
      png.data[idx + 2] = b;
      png.data[idx + 3] = 255;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
}

// Crop to bounding box
const cropW = maxX - minX + 1;
const cropH = maxY - minY + 1;
const cropped = new PNG({ width: cropW, height: cropH });

for (let cy = 0; cy < cropH; cy++) {
  for (let cx = 0; cx < cropW; cx++) {
    const srcIdx = ((minY + cy) * width + (minX + cx)) * 4;
    const dstIdx = (cy * cropW + cx) * 4;
    cropped.data[dstIdx] = png.data[srcIdx];
    cropped.data[dstIdx + 1] = png.data[srcIdx + 1];
    cropped.data[dstIdx + 2] = png.data[srcIdx + 2];
    cropped.data[dstIdx + 3] = png.data[srcIdx + 3];
  }
}

const buffer = PNG.sync.write(cropped);
fs.writeFileSync("assets/icons/logo_signup_signin.png", buffer);
console.log("SUCCESS cropped size:", cropW, cropH);
