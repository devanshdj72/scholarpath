import { useState } from 'react';
import { getSession } from '../../lib/auth';
import { idbAll } from '../../lib/db';
import { list } from '../../lib/repo';
import {
  applyImport, buildBackup, buildMentorFeedback, buildOnboarding, buildStudentProgress, fileNeedsPassphrase, packToFile, parsePackage, planImport,
  progressCsv, recordExport, restoreBackup, type ImportPlan, type Package, type PackageKind,
} from '../../lib/transfer';
import type { ExportHistory, ImportHistory, User } from '../../lib/types';
import { download, fmtDateTime } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, DataTable, Loading, Modal, PageHeader, Seg, toast, toastError, useLive } from '../../ui/components';

async function deliver(f: { name: string; data: BlobPart; type: string }) {
  download(f.name, f.data, f.type);
}
async function shareFile(f: { name: string; data: BlobPart; type: string }) {
  const file = new File([f.data], f.name, { type: f.type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: f.name }); return; } catch { /* cancelled */ } }
  toast('Sharing is not supported here — the file was downloaded instead. Move it by USB or any file-sharing app.', 'info');
  download(f.name, f.data, f.type);
}

export function ExportBox({ make, label, allowIncremental = true, csv }: { make: (mode: 'full' | 'incremental', from: string | null) => Promise<Package>; label: string; allowIncremental?: boolean; csv?: boolean }) {
  const [mode, setMode] = useState<'full' | 'incremental'>('incremental');
  const [fmt, setFmt] = useState<'encrypted-zip' | 'zip' | 'json'>('encrypted-zip');
  const [pass, setPass] = useState(''); const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (share: boolean) => {
    setBusy(true);
    try {
      const p = await make(allowIncremental ? mode : 'full', from || null);
      if (!p.recordCount) toast('No changes since the last export — package contains no records.', 'info');
      const f = await packToFile(p, fmt, pass);
      if (share) await shareFile(f); else await deliver(f);
      await recordExport(p);
      toast(`${p.recordCount} records exported · ${p.packageId.slice(0, 8)}`);
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const csvOnly = async () => { try { const p = await make('full', from || null); const files = progressCsv(p); for (const [n, c] of Object.entries(files)) download(`${p.studentLoginId}-${n}`, c, 'text/csv'); } catch (e) { toastError(e); } };
  return (
    <div className="col gap-s">
      {allowIncremental && <div className="row gap-s wrap"><span className="small muted w100">Contents</span><Seg options={[{ id: 'incremental', label: 'Changes since last export' }, { id: 'full', label: 'Everything (full)' }]} value={mode} onChange={setMode} /></div>}
      <div className="row gap-s wrap"><span className="small muted w100">Format</span><Seg options={[{ id: 'encrypted-zip', label: 'Encrypted ZIP' }, { id: 'zip', label: 'ZIP' }, { id: 'json', label: 'JSON' }]} value={fmt} onChange={setFmt} /></div>
      {csv && <label className="row gap-s"><span className="small muted w100">Period from</span><input type="date" value={from} onChange={(e: any) => setFrom(e.target.value)} aria-label="Report from" /><span className="muted small">(optional; limits timetable history)</span></label>}
      {fmt === 'encrypted-zip' && <label className="row gap-s"><span className="small muted w100">Passphrase</span><input type="password" value={pass} placeholder="min 8 characters — share it separately" onChange={(e: any) => setPass(e.target.value)} aria-label="Package passphrase" data-testid="export-pass" /></label>}
      {fmt !== 'encrypted-zip' && <Alert tone="warning">Unencrypted packages can be read by anyone who gets the file.</Alert>}
      <div className="row gap-s wrap"><Button variant="primary" icon="download" disabled={busy} onClick={() => go(false)} data-testid="export-btn">{busy ? 'Packaging…' : label}</Button><Button icon="send" disabled={busy} onClick={() => go(true)}>Share…</Button>{csv && <Button variant="ghost" icon="file" onClick={csvOnly}>CSV reports only</Button>}</div>
    </div>
  );
}

export function ImportBox({ expect, onDone, title }: { expect: PackageKind[]; onDone?: () => void; title?: string }) {
  const [file, setFile] = useState<File | null>(null); const [pass, setPass] = useState(''); const [needPass, setNeedPass] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [policy, setPolicy] = useState<'keep-local' | 'take-incoming'>('keep-local');
  const pick = async (f: File | null) => { setFile(f); setPlan(null); setErr(null); setNeedPass(f ? await fileNeedsPassphrase(await f.arrayBuffer()) : false); };
  const verify = async () => {
    if (!file) return; setBusy(true); setErr(null);
    try {
      const pkg = await parsePackage(await file.arrayBuffer(), pass || undefined); // 1 validate · 2 integrity · 4 schema
      if (!expect.includes(pkg.kind)) throw new Error(`This is a “${pkg.kind}” package; this screen imports ${expect.join(' / ')}.`);
      setPlan(await planImport(pkg)); // 3 identify · 5 duplicates · 6 conflicts
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const apply = async () => {
    if (!plan || !file) return;
    const conflicts = plan.items.filter((i) => i.action === 'conflict').length;
    if (policy === 'take-incoming' && conflicts && !(await confirmDialog({ title: 'Overwrite newer local records?', body: `${conflicts} local record(s) are newer than the package. They will be replaced.`, danger: true, confirmText: 'Overwrite' }))) return;
    setBusy(true);
    try { const n = await applyImport(plan, policy, file.name); toast(`Imported ${n} records`); setPlan(null); setFile(null); onDone?.(); } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const tot = (a: 'add' | 'update' | 'unchanged' | 'conflict' | 'rejected') => plan ? plan.items.filter((i) => i.action === a).length : 0;
  return (
    <div className="col gap-s">
      {title && <b>{title}</b>}
      <input type="file" accept=".spx,.zip,.json" onChange={(e: any) => pick(e.target.files?.[0] || null)} aria-label="Package file" data-testid="import-file" />
      {needPass && <input type="password" placeholder="Package passphrase" value={pass} onChange={(e: any) => setPass(e.target.value)} aria-label="Passphrase" data-testid="import-pass" />}
      <div><Button variant="primary" icon="shield" disabled={!file || busy} onClick={verify} data-testid="import-verify">{busy && !plan ? 'Verifying…' : 'Verify & preview'}</Button></div>
      {err && <Alert tone="danger">{err}</Alert>}
      {plan && <Modal title="Import preview" wide onClose={() => setPlan(null)} footer={<><Button variant="ghost" onClick={() => setPlan(null)}>Cancel</Button><Button variant="primary" onClick={apply} disabled={busy} data-testid="import-confirm">{(() => { const n = tot('add') + tot('update') + (policy === 'take-incoming' ? tot('conflict') : 0); return n ? `Import ${n} records` : 'Record import (nothing new)'; })()}</Button></>}>
        <Alert tone="success">Integrity verified (SHA-256) · schema v{plan.pkg.schemaVersion} · package {plan.pkg.packageId.slice(0, 8)}</Alert>
        <div className="kv"><span>Type</span><b>{plan.pkg.kind} ({plan.pkg.mode})</b><span>Student</span><b>{plan.pkg.studentLoginId || '—'} {plan.student ? `· ${plan.student.name}` : ''}</b><span>Exported</span><b>{fmtDateTime(plan.pkg.exportedAt)}</b>{plan.pkg.since && <><span>Changes since</span><b>{fmtDateTime(plan.pkg.since)}</b></>}</div>
        {plan.warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}
        <div className="stats mt"><div className="stat"><div><div className="stat-l">New</div><div className="stat-v">{tot('add')}</div></div></div><div className="stat"><div><div className="stat-l">Updated</div><div className="stat-v">{tot('update')}</div></div></div><div className="stat"><div><div className="stat-l">Duplicates (unchanged)</div><div className="stat-v" data-testid="dup-count">{tot('unchanged')}</div></div></div><div className="stat"><div><div className="stat-l">Conflicts</div><div className="stat-v">{tot('conflict')}</div></div></div><div className="stat"><div><div className="stat-l">Rejected</div><div className="stat-v">{tot('rejected')}</div></div></div></div>
        <div className="table-wrap"><table><thead><tr><th>Data</th><th>New</th><th>Updated</th><th>Unchanged</th><th>Conflict</th><th>Rejected</th></tr></thead><tbody>{Object.entries(plan.summary).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v.add}</td><td>{v.update}</td><td>{v.unchanged}</td><td>{v.conflict}</td><td>{v.rejected}</td></tr>)}</tbody></table></div>
        {tot('conflict') > 0 && <><h4 className="mt">Conflicts — the copy on this device is newer</h4>
          <Seg options={[{ id: 'keep-local', label: 'Keep newer local copies (recommended)' }, { id: 'take-incoming', label: 'Use package copies' }]} value={policy} onChange={setPolicy} /></>}
        {tot('rejected') > 0 && <Alert tone="danger">{tot('rejected')} record(s) will not be imported: {[...new Set(plan.items.filter((i) => i.action === 'rejected').map((i) => i.reason))].join('; ')}</Alert>}
        <p className="muted small mt">Nothing is overwritten silently: newer local records are kept unless you choose otherwise, and the import is recorded in history.</p>
      </Modal>}
    </div>
  );
}

function History({ sid }: { sid?: string | null }) {
  const { data, loading } = useLive(async () => ({ imp: await list<ImportHistory>('importHistory', { studentId: sid === undefined ? 'all' : sid }), exp: await list<ExportHistory>('exportHistory', { studentId: sid === undefined ? 'all' : sid }), users: await idbAll<User>('users') }), [sid]);
  if (loading && !data) return <Loading />;
  const who = (id?: string | null) => data!.users.find((u) => u.id === id)?.loginId || '—';
  return <div className="two-col">
    <Card title="Import history"><DataTable rows={data!.imp} initialSort={{ key: 'createdAt', dir: -1 }} pageSize={8} cols={[{ key: 'createdAt', label: 'Imported', render: (r) => fmtDateTime(r.createdAt) }, { key: 'kind', label: 'Type', render: (r) => <Badge>{r.kind}</Badge> }, { key: 's', label: 'Student', render: (r) => who(r.studentId) }, { key: 'n', label: 'Applied', render: (r) => Object.values(r.summary).reduce((a, x) => a + x.added + x.updated, 0) }, { key: 'fileName', label: 'File', hideSm: true }]} /></Card>
    <Card title="Export history"><DataTable rows={data!.exp} initialSort={{ key: 'createdAt', dir: -1 }} pageSize={8} cols={[{ key: 'createdAt', label: 'Exported', render: (r) => fmtDateTime(r.createdAt) }, { key: 'kind', label: 'Type', render: (r) => <Badge>{r.kind}</Badge> }, { key: 'mode', label: 'Mode' }, { key: 's', label: 'Student', render: (r) => who(r.studentId) }, { key: 'recordCount', label: 'Records' }, { key: 'version', label: 'Ver.', hideSm: true }]} /></Card>
  </div>;
}

export function StudentReportsPage({ sid }: { sid: string }) {
  return (
    <>
      <PageHeader title="Reports & exchange" sub="Send your progress to your mentor and import their feedback. Transfers are always manual — USB, file sharing or messaging apps." actions={<Button icon="printer" onClick={() => (location.hash = '#/s/analytics')}>View analytics</Button>} />
      <div className="two-col">
        <Card title="1 · Export my progress for my mentor" sub="Targets, timetable history, study hours, goals, exam scores, roadmap & evidence, scholarships, applications, review responses. Journal and document files are never included.">
          <ExportBox make={(m, f) => buildStudentProgress(m, f)} label="Export progress package" csv />
        </Card>
        <Card title="2 · Import mentor feedback" sub="Reviews, approvals, assigned goals and targets, mentor-created roadmaps and the university/scholarship databases.">
          <ImportBox expect={['mentor-feedback']} />
        </Card>
      </div>
      <Card title="How the exchange works"><ol className="list"><li>Export → send the file to your mentor (USB, file share, messaging). Share the passphrase another way.</li><li>Your mentor imports it — they see your progress <b>as of the export time</b>, never live.</li><li>Your mentor exports feedback → you import it here.</li></ol>
        <p className="muted small">QR transfer and local Wi-Fi transfer are not implemented in this version; Bluetooth is not offered because browsers can't do it reliably.</p></Card>
      <History sid={sid} />
    </>
  );
}

export function AdminTransferPage() {
  const { data } = useLive(async () => (await idbAll<User>('users')).filter((u) => u.role === 'student' && !u.deletedAt), []);
  const [sid, setSid] = useState<string>('');
  const students = data || [];
  const cur = sid || students[0]?.id || '';
  return (
    <>
      <PageHeader title="Import / export centre" sub="Every student keeps a separate local database. Data moves only through packages you choose to exchange." />
      <div className="two-col">
        <Card title="Import student progress packages" sub="Validates the file, verifies the checksum, identifies the student, checks schema, detects duplicates and conflicts, then shows a preview.">
          <ImportBox expect={['student-progress']} />
        </Card>
        <Card title="Export for a student">
          <label className="field"><span>Student</span><select value={cur} onChange={(e: any) => setSid(e.target.value)} aria-label="Student">{students.map((s) => <option key={s.id} value={s.id}>{s.loginId} · {s.name}</option>)}</select></label>
          <h4 className="mt">Mentor feedback package</h4>
          <p className="muted small">Reviews, milestone approvals, assigned goals/targets, mentor-created roadmaps, reference databases.</p>
          {cur && <ExportBox make={(m) => buildMentorFeedback(cur, m)} label="Export feedback" />}
          <h4 className="mt">Onboarding package (new device)</h4>
          <p className="muted small">Sets up the student's own device with their account (temporary password must be changed at first sign-in) plus mentor data.</p>
          {cur && <ExportBox make={() => buildOnboarding(cur)} label="Export onboarding package" allowIncremental={false} />}
        </Card>
      </div>
      <History />
    </>
  );
}

export function BackupPage() {
  const s = getSession()!;
  const [file, setFile] = useState<File | null>(null); const [pass, setPass] = useState(''); const [needPass, setNeedPass] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null); const [err, setErr] = useState<string | null>(null);
  const verify = async () => {
    setErr(null);
    try { const p = await parsePackage(await file!.arrayBuffer(), pass || undefined); if (p.kind !== 'backup') throw new Error(`This is a “${p.kind}” package, not a backup.`); setPlan(await planImport(p)); } catch (e) { setErr((e as Error).message); }
  };
  const restore = async (mode: 'merge' | 'replace') => {
    if (!plan || !file) return;
    const ok = await confirmDialog({ title: mode === 'replace' ? 'Replace current data with this backup?' : 'Merge this backup?', danger: mode === 'replace', confirmText: mode === 'replace' ? 'Replace' : 'Merge',
      body: mode === 'replace' ? 'Records created after the backup will be removed (kept as deleted tombstones). Make a fresh backup first if unsure.' : 'Missing and older records are restored. Newer records on this device are kept.' });
    if (!ok) return;
    try { const n = await restoreBackup(plan, mode, file.name); toast(`Restore complete (${n} changes)`); setPlan(null); } catch (e) { toastError(e); }
  };
  return (
    <>
      <PageHeader title="Backup & restore" sub={s.role === 'admin' ? 'Back up the whole device database (all accounts and imported student data).' : 'Back up your own workspace. Encrypted journal and files stay encrypted inside the backup.'} />
      <div className="two-col">
        <Card title="Create backup" sub="Store backups somewhere other than this device (USB drive, another computer).">
          <ExportBox make={(m) => buildBackup(m)} label="Download backup" />
          <p className="muted small mt">Incremental backups contain only records changed since your last backup — keep the full backup too.</p>
        </Card>
        <Card title="Restore">
          <input type="file" accept=".spx,.zip,.json" aria-label="Backup file" onChange={async (e: any) => { const f = e.target.files?.[0] || null; setFile(f); setPlan(null); setNeedPass(f ? await fileNeedsPassphrase(await f.arrayBuffer()) : false); }} />
          {needPass && <input type="password" placeholder="Backup passphrase" value={pass} onChange={(e: any) => setPass(e.target.value)} className="mt" aria-label="Backup passphrase" />}
          <div className="mt"><Button icon="shield" disabled={!file} onClick={verify}>Validate backup</Button></div>
          {err && <Alert tone="danger">{err}</Alert>}
          {plan && <div className="mt">
            <Alert tone="success">Valid backup from {fmtDateTime(plan.pkg.exportedAt)} · {plan.pkg.recordCount} records · {plan.pkg.mode}</Alert>
            {plan.alreadyImported && <Alert tone="warning">This backup was restored before (duplicate).</Alert>}
            <p className="small">New: {plan.items.filter((i) => i.action === 'add').length} · Older here: {plan.items.filter((i) => i.action === 'update').length} · Same: {plan.items.filter((i) => i.action === 'unchanged').length} · Newer here: {plan.items.filter((i) => i.action === 'conflict').length}</p>
            <div className="row gap-s"><Button variant="primary" onClick={() => restore('merge')}>Merge (safe)</Button><Button variant="danger" onClick={() => restore('replace')}>Replace…</Button></div>
          </div>}
        </Card>
      </div>
      <Alert icon="info">Every backup carries a SHA-256 checksum — corrupted or edited files are rejected. Suggested routine: a full backup weekly and an incremental backup daily.</Alert>
      <History sid={s.role === 'student' ? s.userId : null} />
    </>
  );
}
