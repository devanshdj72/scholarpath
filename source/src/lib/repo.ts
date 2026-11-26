// Data-access layer with permission checks. Every page goes through here — never raw IndexedDB.
import { getSession } from './auth';
import { idbAll, idbGet, idbPut, type StoreName } from './db';
import type { Base } from './types';
import { nowIso, uuid } from './util';

export class PermissionError extends Error {}

// Stores whose records may be global (studentId = null, maintained by the administrator)
export const GLOBAL_STORES: StoreName[] = ['universities', 'scholarships', 'roadmapTemplates', 'settings'];
// Never visible to the administrator through the UI (private reflection)
const PRIVATE_TO_STUDENT: StoreName[] = ['journalEntries'];

// Fields a student may change on admin-created / mandatory / locked records
const STUDENT_EDITABLE_ON_PROTECTED: Partial<Record<StoreName, string[]>> = {
  tasks: ['status', 'actualMinutes', 'completionPct', 'evidence', 'notes', 'updatedAt'],
  goals: ['manualProgress', 'status', 'updatedAt'],
  roadmapMilestones: ['status', 'progress', 'updatedAt'],
  roadmaps: ['successConditions', 'primary', 'updatedAt'],
  roadmapStages: ['updatedAt'],
  scheduleSessions: ['status', 'actualStart', 'actualEnd', 'completionPct', 'notes', 'updatedAt'],
};

function isProtected(rec: Base & { mandatory?: boolean; locked?: boolean }): boolean {
  return !!rec.mandatory || !!rec.locked || rec.createdByRole === 'admin';
}

function sess() { const s = getSession(); if (!s) throw new PermissionError('Not signed in.'); return s; }

export interface ListOpts { studentId?: string | null | 'all'; includeGlobal?: boolean; includeDeleted?: boolean }

export async function list<T extends Base>(store: StoreName, opts: ListOpts = {}): Promise<T[]> {
  const s = sess();
  let rows = await idbAll<T>(store);
  if (!opts.includeDeleted) rows = rows.filter((r) => !r.deletedAt);
  if (s.role === 'student') {
    if (store === 'users') return rows.filter((r) => r.id === s.userId);
    // a student can only ever see their own rows + global reference rows
    return rows.filter((r) => r.studentId === s.userId || ((opts.includeGlobal ?? true) && r.studentId == null && GLOBAL_STORES.includes(store)));
  }
  if (PRIVATE_TO_STUDENT.includes(store)) return [];
  const sid = opts.studentId;
  if (sid === undefined || sid === 'all') return rows;
  if (sid === null) return rows.filter((r) => r.studentId == null);
  return rows.filter((r) => r.studentId === sid || (opts.includeGlobal && r.studentId == null));
}

export async function get<T extends Base>(store: StoreName, id: string): Promise<T | undefined> {
  const s = sess();
  const r = await idbGet<T>(store, id);
  if (!r) return undefined;
  if (s.role === 'student' && r.studentId !== s.userId && !(r.studentId == null && GLOBAL_STORES.includes(store)) && !(store === 'users' && r.id === s.userId)) {
    throw new PermissionError('You do not have access to this record.');
  }
  if (s.role === 'admin' && PRIVATE_TO_STUDENT.includes(store)) throw new PermissionError('Private to the student.');
  return r;
}

export async function save<T extends Base>(store: StoreName, data: Partial<T> & Record<string, unknown>): Promise<T> {
  const s = sess();
  const t = nowIso();
  const existing = data.id ? await idbGet<T>(store, data.id as string) : undefined;
  let rec: T;
  if (existing) {
    if (s.role === 'student') {
      if (existing.studentId !== s.userId) throw new PermissionError('You cannot edit another person\'s record.');
      if (isProtected(existing as T & { mandatory?: boolean })) {
        const allowed = STUDENT_EDITABLE_ON_PROTECTED[store] || ['updatedAt'];
        const bad = Object.keys(data).filter((k) => k !== 'id' && !allowed.includes(k) && JSON.stringify((data as Record<string, unknown>)[k]) !== JSON.stringify((existing as Record<string, unknown>)[k]));
        if (bad.length) throw new PermissionError(`This item was set by your mentor. You can update progress, but not: ${bad.join(', ')}.`);
      }
    }
    rec = { ...existing, ...data, id: existing.id, createdAt: existing.createdAt, createdBy: existing.createdBy, createdByRole: existing.createdByRole, updatedAt: t, updatedByRole: s.role } as T;
    if (s.role === 'student') rec.studentId = existing.studentId;
  } else {
    rec = { ...data, id: (data.id as string) || uuid(), createdAt: t, updatedAt: t, createdBy: s.userId, createdByRole: s.role, updatedByRole: s.role } as unknown as T;
    if (s.role === 'student') {
      if (rec.studentId === null && GLOBAL_STORES.includes(store)) rec.studentId = s.userId; // student's own copy
      if (rec.studentId === undefined) rec.studentId = s.userId;
      if (rec.studentId !== s.userId) throw new PermissionError('Students can only create records in their own workspace.');
    }
  }
  if (s.role === 'student' && store === 'users') throw new PermissionError('Account changes go through Settings.');
  await idbPut(store, rec);
  return rec;
}

export async function remove(store: StoreName, id: string): Promise<void> {
  const s = sess();
  const r = await idbGet<Base & { mandatory?: boolean; locked?: boolean }>(store, id);
  if (!r) return;
  if (s.role === 'student') {
    if (r.studentId !== s.userId) throw new PermissionError('Not your record.');
    if (isProtected(r)) throw new PermissionError('Assigned by your mentor — it cannot be removed. Mark it cancelled or add a note instead.');
  }
  await idbPut(store, { ...r, deletedAt: nowIso(), updatedAt: nowIso() });
}

export async function logActivity(action: string, detail?: string, studentId?: string | null) {
  const s = getSession(); if (!s) return;
  const t = nowIso();
  await idbPut('activityLogs', { id: uuid(), studentId: studentId === undefined ? (s.role === 'student' ? s.userId : null) : studentId, actor: s.userId, action, detail, createdAt: t, updatedAt: t, createdBy: s.userId, createdByRole: s.role });
}

// ---- settings (device-level, readable before login) ----
export interface RiskConfig { missedTargets7d: number; inactivityDays: number; examWindowDays: number; scholarshipWindowDays: number; applicationWindowDays: number; staleImportDays: number }
export const DEFAULT_RISK: RiskConfig = { missedTargets7d: 3, inactivityDays: 4, examWindowDays: 21, scholarshipWindowDays: 14, applicationWindowDays: 30, staleImportDays: 7 };
export interface AppSettings { deviceMode?: 'admin' | 'student' | 'demo'; setupComplete?: boolean; inactivityMinutes: number; maxFileMB: number; risk: RiskConfig; reminders: boolean }
export const DEFAULT_SETTINGS: AppSettings = { inactivityMinutes: 15, maxFileMB: 5, risk: DEFAULT_RISK, reminders: true };

export async function getSettings(): Promise<AppSettings> {
  const r = await idbGet<{ value: Partial<AppSettings> }>('settings', 'app');
  const v = r?.value || {};
  return { ...DEFAULT_SETTINGS, ...v, risk: { ...DEFAULT_RISK, ...(v.risk || {}) } };
}
export async function putSettings(patch: Partial<AppSettings>) {
  const cur = await getSettings();
  const t = nowIso();
  await idbPut('settings', { id: 'app', studentId: null, value: { ...cur, ...patch }, createdAt: t, updatedAt: t });
}
