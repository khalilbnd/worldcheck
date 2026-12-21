/**
 * SHA-256 and HMAC-SHA-256 in plain TypeScript.
 *
 * The core avoids host APIs, and Web Crypto's digest is asynchronous, so the
 * engine carries its own small synchronous implementation (FIPS 180-4).
 * It is used for fingerprints and pseudonymous tokens, not for passwords.
 */
import { canonicalJson } from './canonical-json.js';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

/** Encodes text as UTF-8 without host APIs. Lone surrogates become U+FFFD. */
export function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (next - 0xdc00);
        i++;
      } else c = 0xfffd;
    } else if (c >= 0xdc00 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

function toBytes(data: string | Uint8Array): Uint8Array {
  return typeof data === 'string' ? utf8Encode(data) : data;
}

function hex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Incremental SHA-256. Feed data with `update`, then call `digest` once. */
export class Sha256 {
  readonly #h = Uint32Array.from(INITIAL);
  readonly #w = new Uint32Array(64);
  readonly #block = new Uint8Array(64);
  #blockLength = 0;
  #bytes = 0;
  #done = false;

  update(data: string | Uint8Array): this {
    if (this.#done) throw new Error('Sha256: update after digest');
    const bytes = toBytes(data);
    this.#bytes += bytes.length;
    let i = 0;
    while (i < bytes.length) {
      const take = Math.min(64 - this.#blockLength, bytes.length - i);
      this.#block.set(bytes.subarray(i, i + take), this.#blockLength);
      this.#blockLength += take;
      i += take;
      if (this.#blockLength === 64) {
        this.#compress();
        this.#blockLength = 0;
      }
    }
    return this;
  }

  digest(): Uint8Array {
    if (this.#done) throw new Error('Sha256: digest called twice');
    this.#done = true;
    const bitLength = this.#bytes * 8;
    this.#block[this.#blockLength++] = 0x80;
    if (this.#blockLength > 56) {
      this.#block.fill(0, this.#blockLength);
      this.#compress();
      this.#blockLength = 0;
    }
    this.#block.fill(0, this.#blockLength, 56);
    // 64-bit big-endian length; inputs stay far below 2^53 bits.
    const high = Math.floor(bitLength / 0x100000000);
    const low = bitLength >>> 0;
    const view = new DataView(this.#block.buffer);
    view.setUint32(56, high);
    view.setUint32(60, low);
    this.#compress();
    const out = new Uint8Array(32);
    const outView = new DataView(out.buffer);
    for (let j = 0; j < 8; j++) outView.setUint32(j * 4, this.#h[j] as number);
    return out;
  }

  hex(): string {
    return hex(this.digest());
  }

  #compress(): void {
    const w = this.#w;
    const b = this.#block;
    for (let t = 0; t < 16; t++) {
      w[t] =
        ((b[t * 4] as number) << 24) |
        ((b[t * 4 + 1] as number) << 16) |
        ((b[t * 4 + 2] as number) << 8) |
        (b[t * 4 + 3] as number);
    }
    for (let t = 16; t < 64; t++) {
      const x = w[t - 15] as number;
      const y = w[t - 2] as number;
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[t] = ((w[t - 16] as number) + s0 + (w[t - 7] as number) + s1) | 0;
    }
    const h = this.#h;
    let a = h[0] as number;
    let bb = h[1] as number;
    let c = h[2] as number;
    let d = h[3] as number;
    let e = h[4] as number;
    let f = h[5] as number;
    let g = h[6] as number;
    let hh = h[7] as number;
    for (let t = 0; t < 64; t++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + (K[t] as number) + (w[t] as number)) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & bb) ^ (a & c) ^ (bb & c);
      const t2 = (S0 + maj) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = bb;
      bb = a;
      a = (t1 + t2) | 0;
    }
    h[0] = ((h[0] as number) + a) | 0;
    h[1] = ((h[1] as number) + bb) | 0;
    h[2] = ((h[2] as number) + c) | 0;
    h[3] = ((h[3] as number) + d) | 0;
    h[4] = ((h[4] as number) + e) | 0;
    h[5] = ((h[5] as number) + f) | 0;
    h[6] = ((h[6] as number) + g) | 0;
    h[7] = ((h[7] as number) + hh) | 0;
  }
}

/** SHA-256 of text (UTF-8) or bytes, as lower-case hex. */
export function sha256Hex(data: string | Uint8Array): string {
  return new Sha256().update(data).hex();
}

/** HMAC-SHA-256 (RFC 2104) as lower-case hex. */
export function hmacSha256Hex(key: string | Uint8Array, message: string | Uint8Array): string {
  let k = toBytes(key);
  if (k.length > 64) k = new Sha256().update(k).digest();
  const inner = new Uint8Array(64);
  const outer = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const byte = k[i] ?? 0;
    inner[i] = byte ^ 0x36;
    outer[i] = byte ^ 0x5c;
  }
  const innerHash = new Sha256().update(inner).update(toBytes(message)).digest();
  return new Sha256().update(outer).update(innerHash).hex();
}

/**
 * Hash of a JSON value in canonical form (sorted keys, no whitespace), as
 * `sha256:<hex>`. Equal values give equal hashes regardless of key order.
 */
export function canonicalHash(value: unknown): string {
  return `sha256:${sha256Hex(canonicalJson(value))}`;
}

/**
 * Fingerprint of a list of records: SHA-256 over each record's canonical JSON
 * followed by a line feed, in order. Record order matters; key order does not.
 * Hashes record by record, so large datasets are never serialized as a whole.
 */
export function fingerprintRecords(records: readonly unknown[]): string {
  const hash = new Sha256();
  for (const record of records) hash.update(canonicalJson(record)).update('\n');
  return `sha256:${hash.hex()}`;
}

const fingerprints = new WeakMap<readonly unknown[], string>();

/** `fingerprintRecords` of a dataset's records, computed once per records array. */
export function datasetFingerprint(dataset: { readonly records: readonly unknown[] }): string {
  let fp = fingerprints.get(dataset.records);
  if (fp === undefined) {
    fp = fingerprintRecords(dataset.records);
    fingerprints.set(dataset.records, fp);
  }
  return fp;
}
