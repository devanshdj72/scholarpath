// Local authentication, lockout/throttling, sessions and inactivity logout.
// LIMITATION (shown in-app): this protects privacy between people who use the app normally.
// It cannot stop someone with full control of the device + browser dev tools from reading or
// altering IndexedDB. Encrypted fields (journal, document files) stay unreadable without a password.
import { createCredentials, newRecoveryCode, unwrapWithRecovery, verifyPassword, wrapWithRecovery } from './crypto';
import { idbBy, idbGet, idbPut, idbAll } from './db';
import type { Role, User } from './types';
import { nowIso, uuid } from './util';

export interface Session { userId: string; loginId: string; role: Role; name: string; dek: CryptoKey; startedAt: number }
let session: Session | null = null;
const subs = new Set<() => void>();
export const getSession = () => session;
export function subscribeSession(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
function setSession(s: Session | null) { session = s; subs.forEach((f) => f()); }

export const MAX_ATTEMPTS = 5;
export const PASSWORD_RULE = 'At least 10 characters, with a letter and a number.';
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain a letter and a number.';
  return null;
}

export async function findUser(loginId: string): Promise<User | undefined> {
  const r = await idbBy<User>('users', 'loginId', loginId.trim().toUpperCase());
  return r.find((u) => !u.deletedAt);
}
export async function allUsers(): Promise<User[]> { return (await idbAll<User>('users')).filter((u) => !u.deletedAt); }

export async function createUser(p: { loginId: string; role: Role; name: string; password: string; mustChange?: boolean; id?: string; demo?: boolean; createdBy?: string }) {
  const loginId = p.loginId.trim().toUpperCase();
  if (await findUser(loginId)) throw new Error(`${loginId} already exists.`);
  const cred = await createCredentials(p.password);
  const code = newRecoveryCode();
  const rec = await wrapWithRecovery(code, cred.dek);
  const t = nowIso();
  const user: User = {
    id: p.id || uuid(), loginId, role: p.role, name: p.name, active: true,
    salt: cred.salt, iterations: cred.iterations, verifier: cred.verifier, wrappedDek: cred.wrappedDek, ...rec,
    mustChange: p.mustChange ?? true, failedAttempts: 0, lockedUntil: null, lastLoginAt: null,
    createdAt: t, updatedAt: t, createdBy: p.createdBy, createdByRole: 'admin', studentId: p.role === 'student' ? undefined : null, demo: p.demo,
  };
  if (p.role === 'student') user.studentId = user.id;
  await idbPut('users', user);
  return { user, recoveryCode: code };
}

export type LoginResult = { ok: true; user: User } | { ok: false; error: string };
export async function login(loginId: string, password: string): Promise<LoginResult> {
  const user = await findUser(loginId);
  const generic = 'Incorrect ID or password.';
  if (!user) { await new Promise((r) => setTimeout(r, 600)); return { ok: false, error: generic }; }
  if (!user.active) return { ok: false, error: 'This account is deactivated. Contact your administrator.' };
  if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
    const mins = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60000);
    return { ok: false, error: `Too many attempts. Try again in ${mins} minute${mins > 1 ? 's' : ''}.` };
  }
  const dek = await verifyPassword(password, user);
  const fresh = (await idbGet<User>('users', user.id))!;
  if (!dek) {
    fresh.failedAttempts = (fresh.failedAttempts || 0) + 1;
    if (fresh.failedAttempts >= MAX_ATTEMPTS) {
      const tier = Math.floor(fresh.failedAttempts / MAX_ATTEMPTS); // 5 → 5 min, 10 → 10 min, 15 → 20 min …
      fresh.lockedUntil = new Date(Date.now() + 5 * 60000 * 2 ** (tier - 1)).toISOString();
    }
    await idbPut('users', fresh);
    const left = MAX_ATTEMPTS - (fresh.failedAttempts % MAX_ATTEMPTS);
    return { ok: false, error: fresh.lockedUntil && new Date(fresh.lockedUntil) > new Date() ? 'Too many attempts — account temporarily locked.' : `${generic} ${left} attempt${left > 1 ? 's' : ''} before a temporary lock.` };
  }
  fresh.failedAttempts = 0; fresh.lockedUntil = null; fresh.lastLoginAt = nowIso();
  await idbPut('users', fresh); // note: does not bump updatedAt — login is not a data change
  setSession({ userId: fresh.id, loginId: fresh.loginId, role: fresh.role, name: fresh.name, dek, startedAt: Date.now() });
  return { ok: true, user: fresh };
}

export function logout() { setSession(null); }

/** Change own password. Keeps the same data key, so encrypted data stays readable. */
export async function changeOwnPassword(oldPw: string, newPw: string): Promise<string> {
  const s = session; if (!s) throw new Error('Not signed in.');
  const user = (await idbGet<User>('users', s.userId))!;
  const dek = await verifyPassword(oldPw, user);
  if (!dek) throw new Error('Current password is incorrect.');
  const prob = passwordProblem(newPw); if (prob) throw new Error(prob);
  const cred = await createCredentials(newPw, dek);
  const code = newRecoveryCode();
  Object.assign(user, { salt: cred.salt, iterations: cred.iterations, verifier: cred.verifier, wrappedDek: cred.wrappedDek, mustChange: false, updatedAt: nowIso() }, await wrapWithRecovery(code, dek));
  await idbPut('users', user);
  return code; // new recovery code, shown once
}

/** Forgot password: recovery code proves ownership and unwraps the existing data key. */
export async function recoverWithCode(loginId: string, code: string, newPw: string): Promise<string> {
  const user = await findUser(loginId); if (!user) throw new Error('Unknown ID.');
  const dek = await unwrapWithRecovery(code, user); if (!dek) throw new Error('Recovery code is not valid for this account.');
  const prob = passwordProblem(newPw); if (prob) throw new Error(prob);
  const cred = await createCredentials(newPw, dek);
  const newCode = newRecoveryCode();
  Object.assign(user, { salt: cred.salt, iterations: cred.iterations, verifier: cred.verifier, wrappedDek: cred.wrappedDek, mustChange: false, failedAttempts: 0, lockedUntil: null, updatedAt: nowIso() }, await wrapWithRecovery(newCode, dek));
  await idbPut('users', user);
  return newCode;
}

/** Administrator reset: sets a temporary password. A NEW data key is issued, so the user's
 * previously encrypted journal entries / document files on THIS device become unreadable
 * (the UI warns about this and recommends the recovery code instead). */
export async function adminResetPassword(userId: string, tempPw: string) {
  if (session?.role !== 'admin') throw new Error('Administrator only.');
  const prob = passwordProblem(tempPw); if (prob) throw new Error(prob);
  const user = (await idbGet<User>('users', userId))!;
  const cred = await createCredentials(tempPw);
  const code = newRecoveryCode();
  Object.assign(user, { salt: cred.salt, iterations: cred.iterations, verifier: cred.verifier, wrappedDek: cred.wrappedDek, mustChange: true, failedAttempts: 0, lockedUntil: null, updatedAt: nowIso() }, await wrapWithRecovery(code, cred.dek));
  await idbPut('users', user);
}

export async function regenerateRecoveryCode(): Promise<string> {
  const s = session; if (!s) throw new Error('Not signed in.');
  const user = (await idbGet<User>('users', s.userId))!;
  const code = newRecoveryCode();
  Object.assign(user, await wrapWithRecovery(code, s.dek), { updatedAt: nowIso() });
  await idbPut('users', user);
  return code;
}

// ---- inactivity logout ----
let timer: number | undefined;
let limitMs = 15 * 60000;
export function setInactivityMinutes(m: number) { limitMs = Math.max(1, m) * 60000; bump(); }
function bump() {
  window.clearTimeout(timer);
  if (session) timer = window.setTimeout(() => { if (session) { logout(); sessionStorage.setItem('sp_timeout', '1'); } }, limitMs);
}
export function startInactivityWatch() {
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((e) => window.addEventListener(e, bump, { passive: true }));
  subscribeSession(bump);
}
