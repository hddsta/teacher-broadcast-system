'use strict';
// 从 renderer/tray.png（256x256 RGBA）生成多尺寸 app.ico，供窗口 / 任务栏 / 托盘 / 安装包统一使用。
// 纯 Node 实现：PNG 解码 -> 降采样 -> PNG 编码 -> ICO 封装，无第三方依赖。
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SRC = path.join(__dirname, 'renderer', 'tray.png');
const OUT = path.join(__dirname, 'renderer', 'app.ico');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

/* ---------- CRC32 ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/* ---------- PNG 解码（8-bit RGBA / RGB，非隔行） ---------- */
function decodePNG(file) {
  const buf = fs.readFileSync(file);
  if (buf.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('非 PNG 文件');
  let off = 8, width = 0, height = 0, colorType = 6, bitDepth = 8;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.slice(off + 4, off + 8).toString('ascii');
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
      if (data[12] !== 0) throw new Error('不支持隔行 PNG');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error('仅支持 8-bit RGBA/RGB');
  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let pos = 0;
  const prev = Buffer.alloc(stride);
  const cur = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    for (let i = 0; i < stride; i++) cur[i] = raw[pos + i];
    pos += stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v;
      switch (filter) {
        case 0: v = cur[i]; break;
        case 1: v = cur[i] + a; break;
        case 2: v = cur[i] + b; break;
        case 3: v = cur[i] + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          v = cur[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw new Error('未知 PNG 过滤器 ' + filter);
      }
      cur[i] = v & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const si = x * channels, di = (y * width + x) * 4;
      out[di] = cur[si]; out[di + 1] = cur[si + 1]; out[di + 2] = cur[si + 2];
      out[di + 3] = channels === 4 ? cur[si + 3] : 255;
    }
    cur.copy(prev);
  }
  return { width, height, data: out };
}

/* ---------- 降采样（box filter，alpha 加权） ---------- */
function resize(src, size) {
  const data = Buffer.alloc(size * size * 4);
  const sw = src.width, sh = src.height;
  for (let y = 0; y < size; y++) {
    const y0 = Math.floor(y * sh / size), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sh / size));
    for (let x = 0; x < size; x++) {
      const x0 = Math.floor(x * sw / size), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sw / size));
      let r = 0, g = 0, b = 0, a = 0;
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * sw + xx) * 4;
          const al = src.data[i + 3] / 255;
          r += src.data[i] * al; g += src.data[i + 1] * al; b += src.data[i + 2] * al; a += al;
        }
      }
      const n = (x1 - x0) * (y1 - y0);
      const di = (y * size + x) * 4;
      if (a > 0) {
        data[di] = Math.round(r / a); data[di + 1] = Math.round(g / a);
        data[di + 2] = Math.round(b / a); data[di + 3] = Math.round(a / n * 255);
      }
    }
  }
  return { width: size, height: size, data };
}

/* ---------- PNG 编码 ---------- */
function encodePNG(img) {
  const { width, height, data } = img;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    data.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const chunk = (type, payload) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(payload.length);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, payload])));
    return Buffer.concat([len, t, payload, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- ICO 封装（PNG-compressed entries） ---------- */
function buildICO(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  const dirSize = 16 * images.length;
  let offset = 6 + dirSize;
  const entries = [];
  const blobs = [];
  for (const img of images) {
    const png = encodePNG(img);
    const e = Buffer.alloc(16);
    e[0] = img.width >= 256 ? 0 : img.width;
    e[1] = img.height >= 256 ? 0 : img.height;
    e[2] = 0; e[3] = 0;
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8); e.writeUInt32LE(offset, 12);
    entries.push(e); blobs.push(png);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...blobs]);
}

const src = decodePNG(SRC);
const images = SIZES.map(s => resize(src, s));
const ico = buildICO(images);
fs.writeFileSync(OUT, ico);
console.log('generated', OUT, ico.length, 'bytes; sizes:', SIZES.join(','));
