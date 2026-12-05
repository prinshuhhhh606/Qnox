import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '..');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, pixelFn) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const offset = rowStart + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

const FONT_5X7 = {
  Q: [
    '01110',
    '10001',
    '10001',
    '10001',
    '10101',
    '10010',
    '01101',
  ],
  T: [
    '11111',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
  ],
  O: [
    '01110',
    '10001',
    '10001',
    '10001',
    '10001',
    '10001',
    '01110',
  ],
  A: [
    '01110',
    '10001',
    '10001',
    '11111',
    '10001',
    '10001',
    '10001',
  ],
  N: [
    '10001',
    '11001',
    '10101',
    '10011',
    '10001',
    '10001',
    '10001',
  ],
  X: [
    '10001',
    '10001',
    '01010',
    '00100',
    '01010',
    '10001',
    '10001',
  ],
  R: [
    '11110',
    '10001',
    '10001',
    '11110',
    '10100',
    '10010',
    '10001',
  ],
  I: [
    '11111',
    '00100',
    '00100',
    '00100',
    '00100',
    '00100',
    '11111',
  ],
  E: [
    '11111',
    '10000',
    '10000',
    '11110',
    '10000',
    '10000',
    '11111',
  ],
  W: [
    '10001',
    '10001',
    '10001',
    '10101',
    '10101',
    '11011',
    '10001',
  ],
  S: [
    '01111',
    '10000',
    '10000',
    '01110',
    '00001',
    '00001',
    '11110',
  ],
  U: [
    '10001',
    '10001',
    '10001',
    '10001',
    '10001',
    '10001',
    '01110',
  ],
  P: [
    '11110',
    '10001',
    '10001',
    '11110',
    '10000',
    '10000',
    '10000',
  ],
  D: [
    '11110',
    '10001',
    '10001',
    '10001',
    '10001',
    '10001',
    '11110',
  ],
  M: [
    '10001',
    '11011',
    '10101',
    '10101',
    '10001',
    '10001',
    '10001',
  ],
  ' ': [
    '00000',
    '00000',
    '00000',
    '00000',
    '00000',
    '00000',
    '00000',
  ],
};

function isInGlyph(text, nx, ny, box) {
  if (nx < box.x || nx >= box.x + box.w || ny < box.y || ny >= box.y + box.h) {
    return false;
  }
  const chars = text.split('');
  const totalCols = chars.length * 5 + (chars.length - 1) * 1.5;
  const relX = ((nx - box.x) / box.w) * totalCols;
  const relY = ((ny - box.y) / box.h) * 7;
  const charSlot = Math.floor(relX / 6.5);
  const inCharX = relX - charSlot * 6.5;
  if (charSlot < 0 || charSlot >= chars.length || inCharX >= 5) return false;
  const glyph = FONT_5X7[chars[charSlot]];
  if (!glyph) return false;
  const gx = Math.floor(inCharX);
  const gy = Math.floor(relY);
  if (gy < 0 || gy >= 7 || gx < 0 || gx >= 5) return false;
  return glyph[gy][gx] === '1';
}

function makeIconPixelFn({ monogram, accent, variant, roundMask = false, transparentBg = false }) {
  return (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;
    const dx = nx - 0.5;
    const dy = ny - 0.5;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (roundMask && dist > 0.49) {
      return [0, 0, 0, 0];
    }

    const bgColor = transparentBg ? [0, 0, 0, 0] : [5, 5, 5, 255];

    // Outer crest border / ring depending on app variant
    let inCrestFrame = false;
    if (variant === 'trainer') {
      // Double concentric athletic ring
      if ((dist > 0.36 && dist < 0.40) || (dist > 0.425 && dist < 0.445)) {
        inCrestFrame = true;
      }
    } else if (variant === 'owner') {
      // Architectural gold diamond-cornered square frame
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      const maxD = Math.max(ax, ay);
      if ((maxD > 0.36 && maxD < 0.405) || (Math.abs(dx) < 0.22 && ny > 0.21 && ny < 0.245)) {
        inCrestFrame = true;
      }
    } else if (variant === 'superadmin') {
      // Octagonal shield crest
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      const oct = Math.max(ax, ay, (ax + ay) * 0.72);
      if ((oct > 0.36 && oct < 0.41) || (oct > 0.315 && oct < 0.335)) {
        inCrestFrame = true;
      }
    }

    if (inCrestFrame) {
      return [...accent, 255];
    }

    // Crisp monogram centered in icon safe zone
    if (isInGlyph(monogram, nx, ny, { x: 0.25, y: 0.34, w: 0.50, h: 0.32 })) {
      return [255, 255, 255, 255];
    }

    if (!transparentBg && dist < 0.35) {
      // Subtle radial obsidian sheen
      const boost = Math.max(0, Math.round((0.35 - dist) * 45));
      return [12 + boost, 11 + boost, 10 + boost, 255];
    }

    return bgColor;
  };
}

function makeSplashPixelFn({ subtitle, accent }) {
  return (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;
    const dx = nx - 0.5;
    const dy = ny - 0.5;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Subtle luxury ambient glow
    const glow = Math.max(0, 1 - dist * 2.2);
    const r = Math.min(255, 5 + Math.round(glow * 28));
    const g = Math.min(255, 5 + Math.round(glow * 22));
    const b = Math.min(255, 5 + Math.round(glow * 14));

    // Centered "QNOX" title + role subtitle
    if (isInGlyph('QNOX', nx, ny, { x: 0.31, y: 0.41, w: 0.38, h: 0.085 })) {
      return [255, 255, 255, 255];
    }
    if (ny > 0.515 && ny < 0.522 && nx > 0.34 && nx < 0.66) {
      return [...accent, 255];
    }
    if (isInGlyph(subtitle, nx, ny, { x: 0.26, y: 0.545, w: 0.48, h: 0.042 })) {
      return [...accent, 255];
    }
    return [r, g, b, 255];
  };
}

const PANELS = [
  {
    dir: 'trainer-panel',
    monogram: 'QT',
    subtitle: 'TRAINER',
    variant: 'trainer',
    accent: [197, 168, 128], // Champagne Gold #c5a880
  },
  {
    dir: 'owner-panel',
    monogram: 'QO',
    subtitle: 'OWNER',
    variant: 'owner',
    accent: [212, 175, 115], // Rich Partner Gold #d4af73
  },
  {
    dir: 'admin-panel',
    monogram: 'QA',
    subtitle: 'SUPER ADMIN',
    variant: 'superadmin',
    accent: [223, 200, 167], // Platinum Champagne #dfc8a7
  },
];

const MIPMAPS = [
  { folder: 'mipmap-mdpi', size: 48, fgSize: 108 },
  { folder: 'mipmap-hdpi', size: 72, fgSize: 162 },
  { folder: 'mipmap-xhdpi', size: 96, fgSize: 216 },
  { folder: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
  { folder: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
];

const SPLASHES = [
  { folder: 'drawable', w: 480, h: 800 },
  { folder: 'drawable-port-mdpi', w: 320, h: 480 },
  { folder: 'drawable-port-hdpi', w: 480, h: 800 },
  { folder: 'drawable-port-xhdpi', w: 720, h: 1280 },
  { folder: 'drawable-port-xxhdpi', w: 960, h: 1600 },
  { folder: 'drawable-port-xxxhdpi', w: 1280, h: 1920 },
  { folder: 'drawable-land-mdpi', w: 480, h: 320 },
  { folder: 'drawable-land-hdpi', w: 800, h: 480 },
  { folder: 'drawable-land-xhdpi', w: 1280, h: 720 },
  { folder: 'drawable-land-xxhdpi', w: 1600, h: 960 },
  { folder: 'drawable-land-xxxhdpi', w: 1920, h: 1280 },
];

for (const panel of PANELS) {
  const resDir = path.join(frontendDir, panel.dir, 'android', 'app', 'src', 'main', 'res');
  for (const m of MIPMAPS) {
    const dir = path.join(resDir, m.folder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'ic_launcher.png'),
      encodePngRgba(m.size, m.size, makeIconPixelFn({ ...panel, roundMask: false, transparentBg: false }))
    );
    fs.writeFileSync(
      path.join(dir, 'ic_launcher_round.png'),
      encodePngRgba(m.size, m.size, makeIconPixelFn({ ...panel, roundMask: true, transparentBg: false }))
    );
    fs.writeFileSync(
      path.join(dir, 'ic_launcher_foreground.png'),
      encodePngRgba(m.fgSize, m.fgSize, makeIconPixelFn({ ...panel, roundMask: false, transparentBg: true }))
    );
  }

  const splashFn = makeSplashPixelFn({ subtitle: panel.subtitle, accent: panel.accent });
  for (const s of SPLASHES) {
    const dir = path.join(resDir, s.folder);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'splash.png'), encodePngRgba(s.w, s.h, splashFn));
  }
  console.log(`[Assets] Generated launcher icons & splashes for ${panel.dir}`);
}
