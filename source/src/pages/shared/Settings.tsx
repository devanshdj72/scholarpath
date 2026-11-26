import { useEffect, useState } from 'react';
import { changeOwnPassword, getSession, PASSWORD_RULE, regenerateRecoveryCode, setInactivityMinutes } from '../../lib/auth';
import { DB_NAME, DB_VERSION, idbCount, SCHEMA_VERSION, STORES } from '../../lib/db';
import { getSettings, putSettings, DEFAULT_RISK, type AppSettings } from '../../lib/repo';
import { Alert, Button, Card, FormFields, Loading, PageHeader, toast, toastError } from '../../ui/components';
import { RecoveryCodeModal } from '../auth/Auth';
import { useOnline, useTheme } from '../../app/App';

export function SettingsPage() {
  const s = getSession()!;
  const [st, setSt] = useState<AppSettings | null>(null);
  const [pw, setPw] = useState({ old: '', next: '', next2: '' });
  const [code, setCode] = useState<string | null>(null);
  const [theme, toggle] = useTheme();
  useEffect(() => { getSettings().then(setSt); }, []);
  if (!st) return <Loading />;
  const isAdmin = s.role === 'admin';
  const saveSettings = async (patch: Partial<AppSettings>) => { try { await putSettings(patch); const n = await getSettings(); setSt(n); setInactivityMinutes(n.inactivityMinutes); toast('Settings saved'); } catch (e) { toastError(e); } };
  return (
    <>
      <PageHeader title="Settings" />
      <div className="two-col">
        <Card title="Appearance & reminders">
          <div className="row gap-s"><span className="grow">Theme: <b>{theme === 'dark' ? 'Premium dark' : 'Light'}</b></span><Button onClick={toggle}>Switch to {theme === 'dark' ? 'light' : 'dark'}</Button></div>
          <label className="check mt"><input type="checkbox" checked={st.reminders} onChange={(e: any) => saveSettings({ reminders: e.target.checked })} />Session reminders while the app is open</label>
        </Card>
        <Card title="Password & recovery" sub={PASSWORD_RULE}>
          <div className="form-grid">
            <label className="field full"><span>Current password</span><input type="password" value={pw.old} onChange={(e: any) => setPw({ ...pw, old: e.target.value })} autoComplete="current-password" /></label>
            <label className="field"><span>New password</span><input type="password" value={pw.next} onChange={(e: any) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></label>
            <label className="field"><span>Confirm</span><input type="password" value={pw.next2} onChange={(e: any) => setPw({ ...pw, next2: e.target.value })} autoComplete="new-password" /></label>
          </div>
          <div className="row gap-s mt"><Button variant="primary" onClick={async () => { if (pw.next !== pw.next2) return toast('Passwords do not match', 'err'); try { setCode(await changeOwnPassword(pw.old, pw.next)); setPw({ old: '', next: '', next2: '' }); toast('Password changed'); } catch (e) { toastError(e); } }}>Change password</Button>
            <Button onClick={async () => setCode(await regenerateRecoveryCode())}>New recovery code</Button></div>
        </Card>
      </div>
      {isAdmin && <div className="two-col">
        <Card title="Security & storage (this device)">
          <FormFields value={st as any} onChange={(v) => setSt(v as AppSettings)} fields={[{ key: 'inactivityMinutes', label: 'Sign out after inactivity (minutes)', type: 'number', min: 1, max: 240 }, { key: 'maxFileMB', label: 'Max document file size (MB)', type: 'number', min: 1, max: 100 }]} />
          <Button variant="primary" className="mt" onClick={() => saveSettings({ inactivityMinutes: Number(st.inactivityMinutes) || 15, maxFileMB: Number(st.maxFileMB) || 5 })}>Save</Button>
        </Card>
        <Card title="Risk detection rules" sub="Used on the overview, comparison and notifications.">
          <FormFields value={st.risk as any} onChange={(v) => setSt({ ...st, risk: v as AppSettings['risk'] })} fields={[
            { key: 'missedTargets7d', label: 'Missed targets in 7 days', type: 'number', min: 1, max: 50 }, { key: 'inactivityDays', label: 'Days without reported activity', type: 'number', min: 1, max: 60 },
            { key: 'examWindowDays', label: 'Exam approaching (days)', type: 'number', min: 1, max: 120 }, { key: 'scholarshipWindowDays', label: 'Scholarship deadline window (days)', type: 'number', min: 1, max: 120 },
            { key: 'applicationWindowDays', label: 'Application documents window (days)', type: 'number', min: 1, max: 120 }, { key: 'staleImportDays', label: 'Imported data becomes stale after (days)', type: 'number', min: 1, max: 60 }]} />
          <div className="row gap-s mt"><Button variant="primary" onClick={() => saveSettings({ risk: Object.fromEntries(Object.entries(st.risk).map(([k, v]) => [k, Number(v)])) as unknown as AppSettings['risk'] })}>Save rules</Button><Button variant="ghost" onClick={() => saveSettings({ risk: DEFAULT_RISK })}>Reset</Button></div>
        </Card>
      </div>}
      <Card title="What the local security does — and does not — protect">
        <ul className="list">
          <li><b>Passwords</b> are never stored. Each is run through PBKDF2-SHA-256 with 600,000 iterations and a random salt; only a verifier is kept. After 5 wrong attempts the account locks for 5 minutes, doubling each time.</li>
          <li><b>Encryption at rest</b>: each account has its own random AES-256 key, wrapped with a key derived from its password (and separately with its recovery code). Journal entries and document files are encrypted with it. No universal key exists in the code.</li>
          <li><b>Role checks</b> (route guards + the data-access layer) keep students out of each other's records in normal use.</li>
          <li><b>Limits:</b> this is a browser app with no server. Someone with full access to this device and the browser's developer tools can read or change unencrypted records (targets, scores, roadmaps) and bypass role checks. Use a separate OS user account or device per person, lock the screen, and use full-disk encryption for real protection.</li>
          <li>An administrator password reset issues a new key, so that student's previously encrypted journal and files on this device can't be read. The recovery code avoids that.</li>
        </ul>
      </Card>
      {code && <RecoveryCodeModal code={code} who={s.loginId} onClose={() => setCode(null)} />}
    </>
  );
}

export function DiagnosticsPage() {
  const online = useOnline();
  const [info, setInfo] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<[string, number][]>([]);
  const run = async () => {
    const r: Record<string, string> = {};
    r['Network'] = online ? 'Online (not required)' : 'Offline';
    r['Service worker'] = 'serviceWorker' in navigator ? ((await navigator.serviceWorker.getRegistration())?.active ? 'Active — app shell cached' : 'Not active yet (reload once after first visit, or the page is not served over http(s))') : 'Not supported';
    try { const keys = await caches.keys(); const sp = keys.filter((k) => k.startsWith('scholarpath')); let n = 0; for (const k of sp) n += (await (await caches.open(k)).keys()).length; r['Offline cache'] = sp.length ? `${sp.join(', ')} · ${n} files` : 'Empty'; } catch { r['Offline cache'] = 'Unavailable'; }
    if (navigator.storage?.estimate) { const e = await navigator.storage.estimate(); r['Storage used'] = `${((e.usage || 0) / 1048576).toFixed(1)} MB of ~${((e.quota || 0) / 1048576).toFixed(0)} MB`; }
    r['Persistent storage'] = navigator.storage?.persisted ? ((await navigator.storage.persisted()) ? 'Granted — browser will not evict data' : 'Not granted — use the button below') : 'Unknown';
    r['IndexedDB'] = `${DB_NAME} v${DB_VERSION} · package schema v${SCHEMA_VERSION}`;
    r['Web Crypto'] = crypto?.subtle ? 'Available (AES-GCM, PBKDF2, SHA-256)' : 'MISSING — the app needs a secure context (https or localhost)';
    r['Installed as app'] = matchMedia('(display-mode: standalone)').matches ? 'Yes' : 'No (running in a browser tab)';
    const ext = performance.getEntriesByType('resource').filter((e) => !e.name.startsWith(location.origin) && !e.name.startsWith('blob:') && !e.name.startsWith('data:'));
    r['External requests this session'] = ext.length ? `${ext.length}: ${ext.slice(0, 3).map((e) => e.name).join(', ')}` : 'None ✓';
    setInfo(r);
    setCounts(await Promise.all(STORES.map(async (s) => [s, await idbCount(s)] as [string, number])));
  };
  useEffect(() => { run(); }, [online]);
  return (
    <>
      <PageHeader title="Offline diagnostics" actions={<><Button icon="repeat" onClick={run}>Re-run</Button><Button onClick={async () => { const ok = await navigator.storage?.persist?.(); toast(ok ? 'Persistent storage granted' : 'Browser declined — install the app to improve this', ok ? 'ok' : 'info'); run(); }}>Request persistent storage</Button></>} />
      {!online && <Alert tone="success">You are offline and the app is working — that's the point.</Alert>}
      <Card title="Checks"><div className="kv">{Object.entries(info).map(([k, v]) => [<span key={k}>{k}</span>, <b key={k + 'v'} data-testid={'diag-' + k.replace(/\W+/g, '-').toLowerCase()}>{v}</b>])}</div></Card>
      <Card title="Records per store (this device)"><div className="counts">{counts.map(([k, n]) => <div key={k}><span>{k}</span><b>{n}</b></div>)}</div></Card>
      <Card title="Testing offline"><ol className="list"><li>Open the app once while online so the service worker caches it.</li><li>Install it (browser menu → Install / Add to Home Screen).</li><li>Turn on airplane mode, close and reopen the app — sign in and use every page.</li><li>Check “External requests this session” above shows None.</li></ol></Card>
    </>
  );
}
