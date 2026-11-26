// Cryptography — Web Crypto only (no network, no third-party code).
//
// Password hashing: PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt (OWASP 2023 guidance).
// Argon2id is not exposed by Web Crypto; a WASM Argon2id (e.g. hash-wasm) can replace `derive()` without
// changing any caller — the stored record keeps `iterations` + `salt` so old hashes keep verifying.
//
// One derivation yields 512 bits: the first 256 are a password *verifier* (stored), the last 256 are a
// key-encryption key (never stored) that unwraps the user's random AES-GCM data key (DEK).
import { b64, unb64 } from './util';

export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomBytes(n: number) { return crypto.getRandomValues(new Uint8Array(n)); }

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<{ verifier: string; kek: CryptoKey }> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 512));
  const verifier = b64(bits.slice(0, 32));
  const kek = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { verifier, kek };
}

function ctEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function aesEncrypt(key: CryptoKey, data: Uint8Array<ArrayBuffer>): Promise<{ iv: string; ct: string }> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return { iv: b64(iv), ct: b64(ct) };
}
async function aesDecrypt(key: CryptoKey, box: { iv: string; ct: string }): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct)));
}

/** Create credentials for a new password; returns the stored fields and the in-memory data key. */
export async function createCredentials(password: string, existingDek?: CryptoKey) {
  const salt = randomBytes(16);
  const { verifier, kek } = await derive(password, salt, PBKDF2_ITERATIONS);
  const dek = existingDek || await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  const wrapped = await aesEncrypt(kek, raw);
  return { salt: b64(salt), iterations: PBKDF2_ITERATIONS, verifier, wrappedDek: JSON.stringify(wrapped), dek };
}

/** Verify a password; returns the unwrapped data key on success. */
export async function verifyPassword(password: string, rec: { salt: string; iterations: number; verifier: string; wrappedDek: string }): Promise<CryptoKey | null> {
  const { verifier, kek } = await derive(password, unb64(rec.salt), rec.iterations);
  if (!ctEqual(verifier, rec.verifier)) return null;
  try {
    const raw = await aesDecrypt(kek, JSON.parse(rec.wrappedDek));
    return await crypto.subtle.importKey('raw', raw as Uint8Array<ArrayBuffer>, 'AES-GCM', true, ['encrypt', 'decrypt']);
  } catch { return null; }
}

/** Recovery code: high-entropy, shown once, wraps the same data key so a forgotten password does not lose data. */
export function newRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = randomBytes(20);
  const chars = [...b].map((x) => alphabet[x % alphabet.length]).join('');
  return chars.match(/.{5}/g)!.join('-');
}
export async function wrapWithRecovery(code: string, dek: CryptoKey) {
  const salt = randomBytes(16);
  const { kek } = await derive(code.replace(/-/g, '').toUpperCase(), salt, PBKDF2_ITERATIONS);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  return { recoverySalt: b64(salt), wrappedDekRecovery: JSON.stringify(await aesEncrypt(kek, raw)) };
}
export async function unwrapWithRecovery(code: string, rec: { recoverySalt?: string; wrappedDekRecovery?: string }): Promise<CryptoKey | null> {
  if (!rec.recoverySalt || !rec.wrappedDekRecovery) return null;
  try {
    const { kek } = await derive(code.replace(/-/g, '').toUpperCase(), unb64(rec.recoverySalt), PBKDF2_ITERATIONS);
    const raw = await aesDecrypt(kek, JSON.parse(rec.wrappedDekRecovery));
    return await crypto.subtle.importKey('raw', raw as Uint8Array<ArrayBuffer>, 'AES-GCM', true, ['encrypt', 'decrypt']);
  } catch { return null; }
}

export async function encryptText(key: CryptoKey, text: string) { return aesEncrypt(key, enc.encode(text)); }
export async function decryptText(key: CryptoKey, box: { iv: string; ct: string }) { return dec.decode(await aesDecrypt(key, box)); }
export async function encryptBytes(key: CryptoKey, data: Uint8Array<ArrayBuffer>) { return aesEncrypt(key, data); }
export async function decryptBytes(key: CryptoKey, box: { iv: string; ct: string }) { return aesDecrypt(key, box); }

export async function sha256Hex(data: string | Uint8Array<ArrayBuffer>): Promise<string> {
  const buf = typeof data === 'string' ? enc.encode(data) : data;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---- Passphrase envelopes for exchange packages and backups ----
export interface Envelope { format: 'scholarpath.encrypted'; v: 1; kdf: 'PBKDF2-SHA256'; iterations: number; salt: string; iv: string; ciphertext: string; contains: 'zip' }
export async function sealWithPassphrase(passphrase: string, data: Uint8Array<ArrayBuffer>): Promise<Envelope> {
  const salt = randomBytes(16);
  const { kek } = await derive(passphrase, salt, PBKDF2_ITERATIONS);
  const box = await aesEncrypt(kek, data);
  return { format: 'scholarpath.encrypted', v: 1, kdf: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS, salt: b64(salt), iv: box.iv, ciphertext: box.ct, contains: 'zip' };
}
export async function openWithPassphrase(passphrase: string, env: Envelope): Promise<Uint8Array> {
  const { kek } = await derive(passphrase, unb64(env.salt), env.iterations);
  try { return await aesDecrypt(kek, { iv: env.iv, ct: env.ciphertext }); }
  catch { throw new Error('Wrong passphrase, or the file was modified.'); }
}
