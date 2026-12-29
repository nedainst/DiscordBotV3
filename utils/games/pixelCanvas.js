const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let loadedFont = null;
try {
  const opentype = require('opentype.js');
  const fontPath = path.join(__dirname, '..', '..', 'assets', 'fonts', 'Poppins-Bold.ttf');
  if (fs.existsSync(fontPath)) {
    const raw = fs.readFileSync(fontPath);
    loadedFont = opentype.parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  }
} catch (_) {
  loadedFont = null;
}

// Fallback 5x7 bitmap font (only used if bundled TTF font is unavailable).
const FONT_5X7 = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  '#': ['01010', '11111', '01010', '01010', '11111', '01010', '00000'],
  '<': ['00010', '00100', '01000', '10000', '01000', '00100', '00010'],
  '>': ['01000', '00100', '00010', '00001', '00010', '00100', '01000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// Flatten opentype.js glyph path commands into directed line-segment edges for scanline fill.
function pathToEdges(commands) {
  const edges = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const pushEdge = (x0, y0, x1, y1) => {
    if (y0 === y1) return;
    if (y0 < y1) {
      edges.push({ x0, y0, x1, y1, dir: 1 });
    } else {
      edges.push({ x0: x1, y0: y1, x1: x0, y1: y0, dir: -1 });
    }
  };

  for (const cmd of commands) {
    if (cmd.type === 'M') {
      cx = sx = cmd.x;
      cy = sy = cmd.y;
    } else if (cmd.type === 'L') {
      pushEdge(cx, cy, cmd.x, cmd.y);
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'Q') {
      const steps = 6;
      let px = cx;
      let py = cy;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const nx = mt * mt * cx + 2 * mt * t * cmd.x1 + t * t * cmd.x;
        const ny = mt * mt * cy + 2 * mt * t * cmd.y1 + t * t * cmd.y;
        pushEdge(px, py, nx, ny);
        px = nx;
        py = ny;
      }
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'C') {
      const steps = 8;
      let px = cx;
      let py = cy;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const nx =
          mt * mt * mt * cx +
          3 * mt * mt * t * cmd.x1 +
          3 * mt * t * t * cmd.x2 +
          t * t * t * cmd.x;
        const ny =
          mt * mt * mt * cy +
          3 * mt * mt * t * cmd.y1 +
          3 * mt * t * t * cmd.y2 +
          t * t * t * cmd.y;
        pushEdge(px, py, nx, ny);
        px = nx;
        py = ny;
      }
      cx = cmd.x;
      cy = cmd.y;
    } else if (cmd.type === 'Z') {
      pushEdge(cx, cy, sx, sy);
      cx = sx;
      cy = sy;
    }
  }
  return edges;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function parseHex(hex, alpha = 255) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
    alpha,
  ];
}

function scaleToFontSize(scale) {
  return Math.max(10, Math.round(scale * 9.5));
}

class PixelCanvas {
  constructor(width, height, bgHex = '#0E131D') {
    this.width = width;
    this.height = height;
    this.buf = Buffer.alloc(width * height * 4);
    this.clear(bgHex);
  }

  clear(hex) {
    const [r, g, b, a] = parseHex(hex);
    for (let i = 0; i < this.buf.length; i += 4) {
      this.buf[i] = r;
      this.buf[i + 1] = g;
      this.buf[i + 2] = b;
      this.buf[i + 3] = a;
    }
  }

  blendPixel(x, y, r, g, b, alpha) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height || alpha <= 0) return;
    const idx = (iy * this.width + ix) * 4;
    if (alpha >= 255) {
      this.buf[idx] = r;
      this.buf[idx + 1] = g;
      this.buf[idx + 2] = b;
      this.buf[idx + 3] = 255;
      return;
    }
    const a = alpha / 255;
    const inv = 1 - a;
    this.buf[idx] = Math.round(r * a + this.buf[idx] * inv);
    this.buf[idx + 1] = Math.round(g * a + this.buf[idx + 1] * inv);
    this.buf[idx + 2] = Math.round(b * a + this.buf[idx + 2] * inv);
    this.buf[idx + 3] = 255;
  }

  fillRoundedRect(x, y, w, h, radius, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const rad = Math.min(radius, w / 2, h / 2);
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width - 1, Math.ceil(x + w));
    const y1 = Math.min(this.height - 1, Math.ceil(y + h));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        const cy = py + 0.5;
        const dx = Math.max(x + rad - cx, 0, cx - (x + w - rad));
        const dy = Math.max(y + rad - cy, 0, cy - (y + h - rad));
        const dist = Math.hypot(dx, dy) - rad;
        if (dist <= -0.5) {
          this.blendPixel(px, py, r, g, b, alpha);
        } else if (dist < 0.5) {
          this.blendPixel(px, py, r, g, b, Math.round(alpha * (0.5 - dist)));
        }
      }
    }
  }

  strokeRoundedRect(x, y, w, h, radius, thickness, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const rad = Math.min(radius, w / 2, h / 2);
    const x0 = Math.max(0, Math.floor(x - thickness));
    const y0 = Math.max(0, Math.floor(y - thickness));
    const x1 = Math.min(this.width - 1, Math.ceil(x + w + thickness));
    const y1 = Math.min(this.height - 1, Math.ceil(y + h + thickness));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        const cy = py + 0.5;
        const dx = Math.max(x + rad - cx, 0, cx - (x + w - rad));
        const dy = Math.max(y + rad - cy, 0, cy - (y + h - rad));
        const dist = Math.hypot(dx, dy) - rad;
        if (dist <= 0.5 && dist >= -thickness - 0.5) {
          const edgeAlpha = Math.min(1, Math.max(0, 0.5 - dist), Math.max(0, dist + thickness + 0.5));
          this.blendPixel(px, py, r, g, b, Math.round(alpha * edgeAlpha));
        }
      }
    }
  }

  fillCircle(cx, cy, radius, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius + 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius + 1));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dist = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius;
        if (dist <= -0.5) this.blendPixel(px, py, r, g, b, alpha);
        else if (dist < 0.5) this.blendPixel(px, py, r, g, b, Math.round(alpha * (0.5 - dist)));
      }
    }
  }

  strokeCircle(cx, cy, radius, thickness, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const half = thickness / 2;
    const x0 = Math.max(0, Math.floor(cx - radius - half - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - half - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius + half + 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius + half + 1));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dist = Math.abs(Math.hypot(px + 0.5 - cx, py + 0.5 - cy) - radius) - half;
        if (dist <= -0.5) this.blendPixel(px, py, r, g, b, alpha);
        else if (dist < 0.5) this.blendPixel(px, py, r, g, b, Math.round(alpha * (0.5 - dist)));
      }
    }
  }

  drawThickLine(x1, y1, x2, y2, thickness, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const half = thickness / 2;
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - half - 1));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - half - 1));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x1, x2) + half + 1));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y1, y2) + half + 1));
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy || 1;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = Math.max(0, Math.min(1, ((px + 0.5 - x1) * vx + (py + 0.5 - y1) * vy) / lenSq));
        const dist = Math.hypot(px + 0.5 - (x1 + t * vx), py + 0.5 - (y1 + t * vy)) - half;
        if (dist <= -0.5) this.blendPixel(px, py, r, g, b, alpha);
        else if (dist < 0.5) this.blendPixel(px, py, r, g, b, Math.round(alpha * (0.5 - dist)));
      }
    }
  }

  fillDiamond(cx, cy, rx, ry, hex, alpha = 255) {
    const [r, g, b] = parseHex(hex);
    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + rx + 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + ry + 1));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const val = Math.abs(px + 0.5 - cx) / rx + Math.abs(py + 0.5 - cy) / ry;
        if (val <= 1.0) this.blendPixel(px, py, r, g, b, alpha);
      }
    }
  }

  measureFontText(text, fontSize = 20) {
    const str = String(text || '');
    if (!str.length) return 0;
    if (loadedFont) {
      return loadedFont.getAdvanceWidth(str, fontSize);
    }
    const approxScale = Math.max(1, fontSize / 9.5);
    return str.length * (6 * approxScale) - approxScale;
  }

  drawFontText(text, x, y, fontSize = 20, hex = '#F8FAFC', align = 'left', alpha = 255) {
    const str = String(text || '');
    if (!str.length) return;

    if (!loadedFont) {
      return this.drawBitmapText(str, x, y, Math.max(1, Math.round(fontSize / 9.5)), hex, align);
    }

    const totalW = loadedFont.getAdvanceWidth(str, fontSize);
    const drawX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
    const baselineY = y + fontSize * 0.72;
    const glyphPath = loadedFont.getPath(str, drawX, baselineY, fontSize);
    const edges = pathToEdges(glyphPath.commands);
    if (edges.length === 0) return;

    const bbox = glyphPath.getBoundingBox();
    const minY = Math.max(0, Math.floor(bbox.y1));
    const maxY = Math.min(this.height - 1, Math.ceil(bbox.y2));
    const minX = Math.max(0, Math.floor(bbox.x1));
    const maxX = Math.min(this.width - 1, Math.ceil(bbox.x2));
    if (minY > maxY || minX > maxX) return;

    const [r, g, b] = parseHex(hex);
    const subRows = 4;
    const spanW = maxX - minX + 1;
    const covRow = new Float32Array(spanW);

    for (let py = minY; py <= maxY; py++) {
      covRow.fill(0);

      for (let s = 0; s < subRows; s++) {
        const sy = py + (s + 0.5) / subRows;
        const hits = [];

        for (let i = 0; i < edges.length; i++) {
          const e = edges[i];
          if (sy >= e.y0 && sy < e.y1) {
            const ix = e.x0 + ((sy - e.y0) / (e.y1 - e.y0)) * (e.x1 - e.x0);
            hits.push({ x: ix, dir: e.dir });
          }
        }

        if (hits.length < 2) continue;
        hits.sort((a, bHit) => a.x - bHit.x);

        let winding = 0;
        let spanStart = 0;
        for (let i = 0; i < hits.length; i++) {
          const prevW = winding;
          winding += hits[i].dir;
          if (prevW === 0 && winding !== 0) {
            spanStart = hits[i].x;
          } else if (prevW !== 0 && winding === 0) {
            const xA = Math.max(minX, spanStart);
            const xB = Math.min(maxX + 1, hits[i].x);
            if (xB <= xA) continue;

            const ixA = Math.floor(xA);
            const ixB = Math.floor(xB);
            if (ixA === ixB) {
              if (ixA >= minX && ixA <= maxX) covRow[ixA - minX] += xB - xA;
            } else {
              if (ixA >= minX && ixA <= maxX) covRow[ixA - minX] += ixA + 1 - xA;
              for (let px = Math.max(minX, ixA + 1); px < Math.min(maxX + 1, ixB); px++) {
                covRow[px - minX] += 1;
              }
              if (ixB >= minX && ixB <= maxX) covRow[ixB - minX] += xB - ixB;
            }
          }
        }
      }

      for (let i = 0; i < spanW; i++) {
        if (covRow[i] > 0) {
          const a = Math.min(255, Math.round((covRow[i] / subRows) * alpha));
          this.blendPixel(minX + i, py, r, g, b, a);
        }
      }
    }
  }

  measureText(text, scale = 3) {
    const str = String(text || '');
    if (!str.length) return 0;
    if (loadedFont) {
      return Math.round(loadedFont.getAdvanceWidth(str, scaleToFontSize(scale)));
    }
    return str.length * (6 * scale) - scale;
  }

  drawText(text, x, y, scale = 3, hex = '#F8FAFC', align = 'left') {
    if (loadedFont) {
      return this.drawFontText(text, x, y, scaleToFontSize(scale), hex, align, 255);
    }
    return this.drawBitmapText(text, x, y, scale, hex, align);
  }

  drawBitmapText(text, x, y, scale = 3, hex = '#F8FAFC', align = 'left') {
    const str = String(text || '').toUpperCase();
    const [r, g, b] = parseHex(hex);
    const totalW = str.length * (6 * scale) - scale;
    let cursorX =
      align === 'center' ? Math.round(x - totalW / 2) : align === 'right' ? Math.round(x - totalW) : Math.round(x);

    for (const ch of str) {
      const glyph = FONT_5X7[ch] || FONT_5X7[' '];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row][col] === '1') {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                this.blendPixel(cursorX + col * scale + sx, Math.round(y) + row * scale + sy, r, g, b, 255);
              }
            }
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  toPngBuffer() {
    const stride = this.width * 4;
    const raw = Buffer.alloc((stride + 1) * this.height);
    for (let y = 0; y < this.height; y++) {
      raw[y * (stride + 1)] = 0;
      this.buf.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
    }

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.width, 0);
    ihdr.writeUInt32BE(this.height, 4);
    ihdr[8] = 8;
    ihdr[9] = 6;
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;

    const idat = zlib.deflateSync(raw, { level: 6 });
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      pngChunk('IHDR', ihdr),
      pngChunk('IDAT', idat),
      pngChunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

module.exports = { PixelCanvas, parseHex };
