// Thin, promise-based IndexedDB layer with versioned migrations.
// (Dexie.js was specified but could not be installed in the build environment; this
// wrapper keeps the same shape — named stores, indexes, migrations — so it can be swapped.)

export const DB_NAME = 'scholarpath';
export const DB_VERSION = 3;
export const SCHEMA_VERSION = 1; // version of the exchange-package format

type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

const ownedIdx = ['studentId', 'updatedAt'];
function mk(db: IDBDatabase, name: string, extra: string[] = [], unique: string[] = []) {
  if (db.objectStoreNames.contains(name)) return;
  const s = db.createObjectStore(name, { keyPath: 'id' });
  for (const i of [...ownedIdx, ...extra]) s.createIndex(i, i);
  for (const u of unique) s.createIndex(u, u, { unique: true });
}

// Each entry upgrades from version (index) to (index+1)
const MIGRATIONS: Migration[] = [
  // v0 -> v1 : the 31 stores from the specification
  (db) => {
    mk(db, 'users', ['role'], ['loginId']);
    mk(db, 'studentProfiles');
    mk(db, 'goals', ['parentId']);
    mk(db, 'goalSubtasks', ['goalId']);
    mk(db, 'tasks', ['date', 'goalId']);
    mk(db, 'schedules');
    mk(db, 'scheduleSessions', ['date', 'seriesId']);
    mk(db, 'taskCompletions', ['taskId']);
    mk(db, 'roadmapTemplates');
    mk(db, 'roadmapStages', ['roadmapId']);
    mk(db, 'roadmapMilestones', ['roadmapId', 'stageId']);
    mk(db, 'milestoneDependencies', ['milestoneId']);
    mk(db, 'milestoneEvidence', ['milestoneId']);
    mk(db, 'mentorReviews', ['targetId']);
    mk(db, 'examinations');
    mk(db, 'examTopics', ['examId']);
    mk(db, 'mockTests', ['examId']);
    mk(db, 'mockTestScores', ['mockTestId']);
    mk(db, 'universities');
    mk(db, 'programmes', ['universityId']);
    mk(db, 'universityShortlists', ['universityId']);
    mk(db, 'scholarships');
    mk(db, 'scholarshipApplications', ['scholarshipId']);
    mk(db, 'universityApplications');
    mk(db, 'documents');
    mk(db, 'notifications');
    mk(db, 'feedback', ['reviewId']);
    mk(db, 'activityLogs');
    mk(db, 'importHistory', ['packageId']);
    mk(db, 'exportHistory');
    mk(db, 'settings');
  },
  // v1 -> v2 : roadmap instances (student-, mentor- and template-created roadmaps)
  (db) => {
    mk(db, 'roadmaps', ['source']);
  },
  // v2 -> v3 : journal, study resources, timetable templates
  (db) => {
    mk(db, 'journalEntries', ['date']);
    mk(db, 'studyResources');
    mk(db, 'timetableTemplates');
  },
];

export const STORES = [
  'users', 'studentProfiles', 'goals', 'goalSubtasks', 'tasks', 'schedules', 'scheduleSessions', 'taskCompletions',
  'roadmapTemplates', 'roadmaps', 'roadmapStages', 'roadmapMilestones', 'milestoneDependencies', 'milestoneEvidence',
  'mentorReviews', 'examinations', 'examTopics', 'mockTests', 'mockTestScores', 'universities', 'programmes',
  'universityShortlists', 'scholarships', 'scholarshipApplications', 'universityApplications', 'documents',
  'notifications', 'feedback', 'activityLogs', 'importHistory', 'exportHistory', 'settings', 'journalEntries',
  'studyResources', 'timetableTemplates',
] as const;
export type StoreName = (typeof STORES)[number];

let dbp: Promise<IDBDatabase> | null = null;
export function openDb(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      const tx = req.transaction!;
      for (let v = e.oldVersion; v < DB_VERSION; v++) MIGRATIONS[v](db, tx);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); location.reload(); };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database upgrade blocked: close other SCHOLARPATH tabs.'));
  });
  return dbp;
}

function wrap<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

// change notification so React views refresh
type Listener = (store: string) => void;
const listeners = new Set<Listener>();
export function onChange(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; }
export function emit(store: string) { listeners.forEach((l) => l(store)); }

export async function idbGet<T>(store: StoreName, id: string): Promise<T | undefined> {
  const db = await openDb();
  return wrap(db.transaction(store).objectStore(store).get(id)) as Promise<T | undefined>;
}
export async function idbAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return wrap(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}
export async function idbBy<T>(store: StoreName, index: string, value: IDBValidKey): Promise<T[]> {
  const db = await openDb();
  return wrap(db.transaction(store).objectStore(store).index(index).getAll(value)) as Promise<T[]>;
}
export async function idbPut<T>(store: StoreName, value: T): Promise<void> {
  const db = await openDb();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).put(value));
  emit(store);
}
export async function idbBulk(ops: { store: StoreName; value: unknown }[]): Promise<void> {
  if (!ops.length) return;
  const db = await openDb();
  const names = [...new Set(ops.map((o) => o.store))];
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(names, 'readwrite');
    for (const o of ops) tx.objectStore(o.store).put(o.value);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error || new Error('Transaction aborted'));
  });
  names.forEach(emit);
}
export async function idbDeleteHard(store: StoreName, id: string) {
  const db = await openDb();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).delete(id));
  emit(store);
}
export async function idbClearAll() {
  const db = await openDb();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction([...STORES], 'readwrite');
    for (const s of STORES) tx.objectStore(s).clear();
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
  STORES.forEach(emit);
}
export async function idbCount(store: StoreName) {
  const db = await openDb();
  return wrap(db.transaction(store).objectStore(store).count());
}
