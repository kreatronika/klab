/**
 * The settings travel inside every export, so a file can be opened again as the artwork it came
 * from: in an SVG as a `<metadata>` element, in a PNG as an `iTXt` text chunk.
 */
import { mergeState, type State } from './state';

const ID = 'klab-halftone-settings';
const KEYWORD = 'klab-halftone';

/** The `<metadata>` element an exported SVG carries. */
export function settingsElement(s: State): string {
  const text = JSON.stringify(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<metadata id="${ID}">${text}</metadata>`;
}

function parse(json: string): State | null {
  try {
    const saved = JSON.parse(json) as unknown;
    return saved && typeof saved === 'object' ? mergeState(saved) : null;
  } catch {
    return null;
  }
}

/** The settings an SVG carries, over the defaults; null when it has none. */
export function settingsFromSvg(svg: string): State | null {
  const found = new RegExp(`<metadata id="${ID}">([\\s\\S]*?)</metadata>`).exec(svg);
  if (!found) return null;
  return parse(found[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const isPng = (b: Uint8Array) => SIGNATURE.every((v, i) => b[i] === v);
const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

let table: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** The PNG with the settings in an uncompressed `iTXt` chunk before `IEND`. */
export function pngBytesWithSettings(png: Uint8Array, s: State): Uint8Array {
  if (!isPng(png)) return png;
  // Keyword, then: no compression, no language, no translated keyword, the text in UTF-8.
  const data = new Uint8Array([...ascii(KEYWORD), 0, 0, 0, 0, 0, ...new TextEncoder().encode(JSON.stringify(s))]);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(ascii('iTXt'), 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  // IEND is the last chunk: twelve bytes.
  const end = png.length - 12;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, end));
  out.set(chunk, end);
  out.set(png.subarray(end), end + chunk.length);
  return out;
}

export async function pngWithSettings(png: Blob, s: State): Promise<Blob> {
  return new Blob([pngBytesWithSettings(new Uint8Array(await png.arrayBuffer()), s) as BlobPart], { type: 'image/png' });
}

/** The settings a PNG carries, over the defaults; null when it has none. */
export function settingsFromPng(png: Uint8Array): State | null {
  if (!isPng(png)) return null;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const head = ascii(KEYWORD);
  for (let at = 8; at + 12 <= png.length;) {
    const size = view.getUint32(at);
    const data = png.subarray(at + 8, at + 8 + size);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === 'iTXt' && data[head.length] === 0 && head.every((v, i) => data[i] === v)) {
      return parse(new TextDecoder().decode(data.subarray(head.length + 5)));
    }
    at += 12 + size;
  }
  return null;
}

export async function settingsFromFile(file: File): Promise<State | null> {
  if (file.type === 'image/png' || /\.png$/i.test(file.name)) return settingsFromPng(new Uint8Array(await file.arrayBuffer()));
  return settingsFromSvg(await file.text());
}
