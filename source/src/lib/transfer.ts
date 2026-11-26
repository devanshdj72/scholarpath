// Controlled, user-initiated data transfer: progress packages, mentor feedback, onboarding, backups.
import JSZip from 'jszip';
import { z } from 'zod';
import { getSession } from './auth';
import { openWithPassphrase, sealWithPassphrase, sha256Hex, type Envelope } from './crypto';
import { idbAll, idbBulk, idbGet, idbPut, SCHEMA_VERSION, STORES, type StoreName } from './db';
import { periodStats } from './analytics';
import type { Base, ExportHistory, ImportHistory, Session, Task, User } from './types';
import { nowIso, stableStringify, today, toCsv, uuid } from './util';

export type PackageKind = 'student-progress' | 'mentor-feedback' | 'onboarding' | 'backup';
export interface Package {
  format: 'scholarpath.package'; schemaVersion: number; app: 'SCHOLARPATH'; packageId: string; kind: PackageKind; mode: 'full' | 'incremental';
  studentId: string | null; studentLoginId: string | null; createdBy: string; createdByRole: string; exportedAt: string;
  period: { from: string | null; to: string }; since: string | null; recordCount: number;
  recordIds: Record<string, string[]>; records: Record<string, Base[]>; checksum: string;
}

const PackageSchema = z.object({
  format: z.literal('scholarpath.package'), schemaVersion: z.number().int().positive(), app: z.literal('SCHOLARPATH'),
  packageId: z.string().uuid(), kind: z.enum(['student-progress', 'mentor-feedback', 'onboarding', 'backup']), mode: z.enum(['full', 'incremental']),
  studentId: z.string().nullable(), studentLoginId: z.string().nullable(), createdBy: z.string(), createdByRole: z.string(), exportedAt: z.string(),
  period: z.object({ from: z.string().nullable(), to: z.string() }), since: z.string().nullable(), recordCount: z.number(),
  recordIds: z.record(z.string(), z.array(z.string())),
  records: z.record(z.string(), z.array(z.object({ id: z.string(), createdAt: z.string(), updatedAt: z.string() }).passthrough())),
  checksum: z.string().length(64),
});

export const STUDENT_EXPORT_STORES: StoreName[] = ['studentProfiles', 'goals', 'goalSubtasks', 'tasks', 'schedules', 'scheduleSessions', 'taskCompletions',
  'roadmaps', 'roadmapStages', 'roadmapMilestones', 'milestoneDependencies', 'milestoneEvidence', 'examinations', 'examTopics', 'mockTests', 'mockTestScores',
  'universities', 'universityShortlists', 'scholarships', 'scholarshipApplications', 'universityApplications', 'documents', 'feedback', 'activityLogs',
  'studyResources', 'timetableTemplates'];
const MENTOR_EXPORT_STORES: StoreName[] = ['goals', 'tasks', 'roadmaps', 'roadmapStages', 'roadmapMilestones', 'mentorReviews', 'feedback', 'notifications', 'documents'];
const GLOBAL_EXPORT_STORES: StoreName[] = ['universities', 'scholarships', 'roadmapTemplates'];

async function checksumOf(p: Omit<Package, 'checksum'>) { return sha256Hex(stableStringify({ ...p })); }

function stripPrivate(store: string, r: Base): Base {
  if (store === 'documents') { const { fileEnc: _f, ...rest } = r as Base & { fileEnc?: unknown }; return { ...rest, fileEnc: null } as Base; }
  return r;
}

async function build(kind: PackageKind, studentId: string | null, recs: Record<string, Base[]>, mode: 'full' | 'incremental', since: string | null, from: string | null): Promise<Package> {
  const s = getSession();
  const records: Record<string, Base[]> = {}; const recordIds: Record<string, string[]> = {};
  let n = 0;
  for (const [k, v] of Object.entries(recs)) if (v.length) { records[k] = v.map((r) => stripPrivate(k, r)); recordIds[k] = v.map((r) => r.id); n += v.length; }
  const stu = studentId ? await idbGet<User>('users', studentId) : undefined;
  const p: Omit<Package, 'checksum'> = {
    format: 'scholarpath.package', schemaVersion: SCHEMA_VERSION, app: 'SCHOLARPATH', packageId: uuid(), kind, mode,
    studentId, studentLoginId: stu?.loginId || null, createdBy: s?.userId || 'setup', createdByRole: s?.role || 'system', exportedAt: nowIso(),
    period: { from, to: today() }, since, recordCount: n, recordIds, records,
  };
  return { ...p, checksum: await checksumOf(p) };
}

async function lastExport(kind: string, sid: string | null) {
  const h = (await idbAll<ExportHistory>('exportHistory')).filter((x) => x.kind === kind && (x.studentId ?? null) === sid);
  return h.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
async function recordExport(p: Package) {
  const prev = (await idbAll<ExportHistory>('exportHistory')).filter((x) => x.kind === p.kind && (x.studentId ?? null) === p.studentId);
  const t = nowIso();
  await idbPut<ExportHistory>('exportHistory', { id: uuid(), packageId: p.packageId, kind: p.kind, mode: p.mode, studentId: p.studentId, recordCount: p.recordCount, since: p.since, version: prev.length + 1, createdAt: t, updatedAt: t, createdBy: p.createdBy, createdByRole: p.createdByRole as 'admin' });
}

const own = (sid: string) => (r: Base) => r.studentId === sid;

/** Student → mentor progress package. Journal entries and document files never leave the device. */
export async function buildStudentProgress(mode: 'full' | 'incremental', from: string | null) {
  const s = getSession(); if (s?.role !== 'student') throw new Error('Only a signed-in student can export a progress package.');
  const since = mode === 'incremental' ? (await lastExport('student-progress', s.userId))?.createdAt || null : null;
  const recs: Record<string, Base[]> = {};
  for (const st of STUDENT_EXPORT_STORES) {
    recs[st] = (await idbAll<Base>(st)).filter(own(s.userId)).filter((r) => !since || r.updatedAt > since)
      .filter((r) => !from || !('date' in r) || (r as Base & { date: string }).date >= from || st !== 'scheduleSessions');
  }
  const p = await build('student-progress', s.userId, recs, mode, since, from);
  return p;
}

/** Mentor → student: reviews, approvals, assigned goals/tasks, mentor-created roadmaps, reference databases. */
export async function buildMentorFeedback(studentId: string, mode: 'full' | 'incremental') {
  const s = getSession(); if (s?.role !== 'admin') throw new Error('Administrator only.');
  const since = mode === 'incremental' ? (await lastExport('mentor-feedback', studentId))?.createdAt || null : null;
  const recs: Record<string, Base[]> = {};
  for (const st of [...new Set([...MENTOR_EXPORT_STORES, ...STUDENT_EXPORT_STORES])]) {
    const rows = (await idbAll<Base>(st)).filter((r) => r.studentId === studentId && (r.createdByRole === 'admin' || r.updatedByRole === 'admin') && (!since || r.updatedAt > since));
    if (rows.length) recs[st] = rows;
  }
  // mentor verification status of documents travels too (metadata only)
  for (const st of GLOBAL_EXPORT_STORES) recs[st] = (await idbAll<Base>(st)).filter((r) => r.studentId == null && (!since || r.updatedAt > since));
  return build('mentor-feedback', studentId, recs, mode, since, null);
}

/** Onboarding: lets a student's own device be set up with their account (temporary password) + mentor data. */
export async function buildOnboarding(studentId: string) {
  const s = getSession(); if (s?.role !== 'admin') throw new Error('Administrator only.');
  const fb = await buildMentorFeedback(studentId, 'full');
  const u = (await idbGet<User>('users', studentId))!;
  const prof = (await idbAll<Base>('studentProfiles')).filter(own(studentId));
  const recs = { ...fb.records, users: [{ ...u, failedAttempts: 0, lockedUntil: null } as Base], studentProfiles: prof };
  return build('onboarding', studentId, recs, 'full', null, null);
}

export async function buildBackup(mode: 'full' | 'incremental') {
  const s = getSession(); if (!s) throw new Error('Sign in first.');
  const sid = s.role === 'student' ? s.userId : null;
  const since = mode === 'incremental' ? (await lastExport('backup', sid))?.createdAt || null : null;
  const recs: Record<string, Base[]> = {};
  for (const st of STORES) {
    let rows = await idbAll<Base>(st);
    if (s.role === 'student') rows = rows.filter((r) => r.studentId === s.userId || (st === 'users' && r.id === s.userId));
    if (since) rows = rows.filter((r) => r.updatedAt > since);
    recs[st] = rows;
  }
  // backups keep encrypted blobs (they are already encrypted with the owner's key)
  const p = await build('backup', sid, {}, mode, since, null);
  const records: Record<string, Base[]> = {}; const recordIds: Record<string, string[]> = {}; let n = 0;
  for (const [k, v] of Object.entries(recs)) if (v.length) { records[k] = v; recordIds[k] = v.map((r) => r.id); n += v.length; }
  const { checksum: _c, ...rest } = p;
  const full = { ...rest, records, recordIds, recordCount: n };
  return { ...full, checksum: await checksumOf(full) } as Package;
}

// ---------------- serialisation ----------------
export function progressCsv(p: Package): Record<string, string> {
  const tasks = (p.records.tasks || []) as Task[]; const sessions = (p.records.scheduleSessions || []) as Session[];
  const out: Record<string, string> = {};
  out['targets.csv'] = toCsv(tasks.filter((t) => !t.deletedAt).map((t) => ({ date: t.date, period: t.period, title: t.title, category: t.category, priority: t.priority, status: t.status, plannedMinutes: t.plannedMinutes, actualMinutes: t.actualMinutes, deadline: t.deadline })));
  out['timetable.csv'] = toCsv(sessions.filter((s) => !s.deletedAt).map((s) => ({ date: s.date, start: s.start, end: s.end, title: s.title, category: s.category, status: s.status, actualStart: s.actualStart, actualEnd: s.actualEnd })));
  if (tasks.length || sessions.length) {
    const dates = [...tasks.map((t) => t.date), ...sessions.map((s) => s.date)].sort();
    const st = periodStats({ tasks, sessions }, dates[0], dates[dates.length - 1]);
    out['daily-summary.csv'] = toCsv(st.daily.map((d) => ({ ...d, studyHours: (d.studyMin / 60).toFixed(2) })));
  }
  return out;
}

export async function packToFile(p: Package, format: 'json' | 'encrypted-zip' | 'zip', passphrase?: string): Promise<{ name: string; data: BlobPart; type: string }> {
  const base = `scholarpath-${p.kind}-${p.studentLoginId || 'device'}-${today()}-${p.packageId.slice(0, 8)}`;
  const json = JSON.stringify(p);
  if (format === 'json') return { name: base + '.json', data: json, type: 'application/json' };
  const zip = new JSZip();
  zip.file('package.json', json);
  zip.file('README.txt', `SCHOLARPATH ${p.kind} package\nPackage: ${p.packageId}\nExported: ${p.exportedAt}\nRecords: ${p.recordCount}\nSHA-256: ${p.checksum}\nImport it from the Import / Export screen. Do not edit package.json — the checksum will fail.`);
  if (p.kind === 'student-progress') for (const [n, c] of Object.entries(progressCsv(p))) zip.file('reports/' + n, c);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) as Uint8Array<ArrayBuffer>;
  if (format === 'zip') return { name: base + '.zip', data: bytes, type: 'application/zip' };
  if (!passphrase || passphrase.length < 8) throw new Error('Choose a passphrase of at least 8 characters.');
  const env = await sealWithPassphrase(passphrase, bytes);
  return { name: base + '.spx', data: JSON.stringify(env), type: 'application/json' };
}

export async function fileNeedsPassphrase(buf: ArrayBuffer): Promise<boolean> {
  try { const t = new TextDecoder().decode(buf.slice(0, 200)); return t.includes('"scholarpath.encrypted"'); } catch { return false; }
}

export async function parsePackage(buf: ArrayBuffer, passphrase?: string): Promise<Package> {
  let bytes = new Uint8Array(buf);
  const head = new TextDecoder().decode(bytes.slice(0, 200));
  if (head.includes('"scholarpath.encrypted"')) {
    if (!passphrase) throw new Error('This package is encrypted — enter its passphrase.');
    const env = JSON.parse(new TextDecoder().decode(bytes)) as Envelope;
    bytes = new Uint8Array(await openWithPassphrase(passphrase, env));
  }
  let text: string;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) { // ZIP
    const zip = await JSZip.loadAsync(bytes);
    const f = zip.file('package.json'); if (!f) throw new Error('ZIP does not contain package.json.');
    text = await f.async('string');
  } else text = new TextDecoder().decode(bytes);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Not a SCHOLARPATH package (invalid JSON).'); }
  const parsed = PackageSchema.safeParse(raw);
  if (!parsed.success) throw new Error('Package structure is invalid: ' + parsed.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
  const p = raw as Package;
  if (p.schemaVersion > SCHEMA_VERSION) throw new Error(`Package schema v${p.schemaVersion} is newer than this app (v${SCHEMA_VERSION}). Update SCHOLARPATH first.`);
  const { checksum, ...rest } = p;
  if ((await checksumOf(rest)) !== checksum) throw new Error('Integrity check failed — the package was modified or corrupted.');
  for (const [st, ids] of Object.entries(p.recordIds)) {
    const got = (p.records[st] || []).map((r) => r.id);
    if (got.length !== ids.length || got.some((x, i) => x !== ids[i])) throw new Error(`Record list mismatch in ${st}.`);
  }
  return migratePackage(p);
}
function migratePackage(p: Package): Package { return p; /* v1 is current; future versions map fields here */ }

// ---------------- import planning ----------------
export type Action = 'add' | 'update' | 'unchanged' | 'conflict' | 'rejected';
export interface PlanItem { store: StoreName; id: string; action: Action; reason?: string; incoming: Base; local?: Base }
export interface ImportPlan { pkg: Package; items: PlanItem[]; alreadyImported: boolean; student?: User; warnings: string[]; summary: Record<string, Record<Action, number>> }

export async function planImport(pkg: Package, opts: { setup?: boolean } = {}): Promise<ImportPlan> {
  const s = getSession();
  const warnings: string[] = [];
  const history = await idbAll<ImportHistory>('importHistory');
  const alreadyImported = history.some((h) => h.packageId === pkg.packageId);
  if (alreadyImported) warnings.push('This exact package was imported before (duplicate package ID). Nothing new will be applied unless records changed.');
  let student: User | undefined;
  if (pkg.studentId) student = await idbGet<User>('users', pkg.studentId);

  // identity & role checks
  if (pkg.kind === 'student-progress') {
    if (s?.role !== 'admin') throw new Error('Progress packages are imported by the administrator.');
    if (!student) throw new Error(`Package is for student ${pkg.studentLoginId} (${pkg.studentId}), who has no account on this device.`);
    if (student.loginId !== pkg.studentLoginId) throw new Error(`Identity mismatch: package says ${pkg.studentLoginId}, account here is ${student.loginId}.`);
  } else if (pkg.kind === 'mentor-feedback') {
    if (s?.role !== 'student' || s.userId !== pkg.studentId) throw new Error(`This feedback package is for ${pkg.studentLoginId}. Sign in as that student to import it.`);
  } else if (pkg.kind === 'onboarding') {
    if (!opts.setup && s?.role !== 'admin') throw new Error('Onboarding packages are used when setting up a student device.');
  } else if (pkg.kind === 'backup') {
    if (!s && !opts.setup) throw new Error('Sign in to restore.');
    if (s?.role === 'student' && pkg.studentId !== s.userId) throw new Error('This backup belongs to a different account.');
  }

  const items: PlanItem[] = [];
  for (const [storeName, rows] of Object.entries(pkg.records)) {
    const store = storeName as StoreName;
    if (!(STORES as readonly string[]).includes(store)) { warnings.push(`Unknown store "${store}" skipped.`); continue; }
    for (const inc of rows) {
      const local = await idbGet<Base>(store, inc.id);
      let action: Action; let reason: string | undefined;
      // ownership rules — records must belong to the package's student
      const okOwner = pkg.kind === 'backup' ? (s?.role !== 'student' || inc.studentId === s.userId || (store === 'users' && inc.id === s.userId))
        : store === 'users' ? inc.id === pkg.studentId
        : inc.studentId === pkg.studentId || (inc.studentId == null && pkg.kind !== 'student-progress' && GLOBAL_EXPORT_STORES.includes(store));
      if (!okOwner) { action = 'rejected'; reason = 'Record does not belong to this student'; }
      else if (pkg.kind === 'student-progress' && !STUDENT_EXPORT_STORES.includes(store)) { action = 'rejected'; reason = 'Store not accepted from students'; }
      else if (pkg.kind === 'mentor-feedback' && inc.studentId != null && inc.createdByRole !== 'admin' && inc.updatedByRole !== 'admin') { action = 'rejected'; reason = 'Only mentor-authored or mentor-edited records are accepted'; }
      else if (local && local.studentId !== inc.studentId && store !== 'users') { action = 'rejected'; reason = 'ID collision with another owner'; }
      else if (!local) action = 'add';
      else if (local.updatedAt === inc.updatedAt) action = 'unchanged';
      else if (inc.updatedAt > local.updatedAt) action = 'update';
      else { action = 'conflict'; reason = 'Local copy is newer'; }
      if (store === 'users' && local && pkg.kind !== 'backup') { action = local ? 'unchanged' : action; reason = 'Existing account kept'; }
      items.push({ store, id: inc.id, action, reason, incoming: inc, local });
    }
  }
  const summary: Record<string, Record<Action, number>> = {};
  for (const it of items) {
    summary[it.store] ||= { add: 0, update: 0, unchanged: 0, conflict: 0, rejected: 0 };
    summary[it.store][it.action]++;
  }
  return { pkg, items, alreadyImported, student, warnings, summary };
}

/** Apply a plan. Conflicts keep the newer local record unless the user explicitly chose 'take-incoming'. */
export async function applyImport(plan: ImportPlan, conflictPolicy: 'keep-local' | 'take-incoming', fileName: string) {
  const s = getSession();
  const ops: { store: StoreName; value: unknown }[] = [];
  for (const it of plan.items) {
    if (it.action === 'add' || it.action === 'update' || (it.action === 'conflict' && conflictPolicy === 'take-incoming')) {
      let v = it.incoming as Base & { fileEnc?: unknown };
      // never wipe a locally stored (encrypted) document file with metadata-only incoming data
      if (it.store === 'documents' && it.local && (it.local as typeof v).fileEnc && !v.fileEnc) v = { ...v, fileEnc: (it.local as typeof v).fileEnc };
      ops.push({ store: it.store, value: v });
    }
  }
  const t = nowIso();
  const summary: ImportHistory['summary'] = {};
  for (const [k, v] of Object.entries(plan.summary)) summary[k] = { added: v.add, updated: v.update, unchanged: v.unchanged, conflicts: v.conflict, rejected: v.rejected };
  ops.push({ store: 'importHistory', value: {
    id: uuid(), packageId: plan.pkg.packageId, kind: plan.pkg.kind, studentId: plan.pkg.studentId, fileName, exportedAt: plan.pkg.exportedAt,
    summary, conflictPolicy, importedBy: s?.userId || 'setup', createdAt: t, updatedAt: t, createdByRole: s?.role,
  } satisfies ImportHistory } );
  if (s && plan.pkg.kind === 'mentor-feedback') {
    ops.push({ store: 'notifications', value: { id: uuid(), studentId: s.userId, forRole: 'student', title: 'Mentor feedback imported', body: `${plan.items.filter((i) => i.action === 'add' || i.action === 'update').length} new or updated items from your mentor.`, read: false, link: '#/s/notifications', createdAt: t, updatedAt: t } });
  }
  await idbBulk(ops);
  return ops.length - 1;
}

/** Restore: 'merge' never overwrites newer data; 'replace' first clears the account's data (warned in UI). */
export async function restoreBackup(plan: ImportPlan, mode: 'merge' | 'replace', fileName: string) {
  if (mode === 'replace') {
    const s = getSession();
    const ops: { store: StoreName; value: unknown }[] = [];
    // replace = tombstone everything in scope that is not in the backup, then write backup records
    const inBackup = new Set(plan.items.map((i) => i.store + ':' + i.id));
    for (const st of STORES) {
      if (st === 'users' || st === 'importHistory' || st === 'exportHistory' || st === 'settings') continue;
      const rows = await idbAll<Base>(st);
      for (const r of rows) {
        if (s?.role === 'student' && r.studentId !== s.userId) continue;
        if (!inBackup.has(st + ':' + r.id) && !r.deletedAt) ops.push({ store: st, value: { ...r, deletedAt: nowIso(), updatedAt: nowIso() } });
      }
    }
    for (const it of plan.items) if (it.action !== 'rejected' && !(it.store === 'users' && it.local)) ops.push({ store: it.store, value: it.incoming });
    await idbBulk(ops);
    const t = nowIso();
    await idbPut('importHistory', { id: uuid(), packageId: plan.pkg.packageId, kind: 'backup', studentId: plan.pkg.studentId, fileName, exportedAt: plan.pkg.exportedAt, summary: {}, conflictPolicy: 'replace', importedBy: s?.userId || 'setup', createdAt: t, updatedAt: t });
    return ops.length;
  }
  return applyImport(plan, 'keep-local', fileName);
}

export { recordExport };
