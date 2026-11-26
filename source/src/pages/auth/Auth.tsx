import { useEffect, useState } from 'react';
import { changeOwnPassword, login, passwordProblem, PASSWORD_RULE, recoverWithCode, getSession } from '../../lib/auth';
import { putSettings } from '../../lib/repo';
import { setupAdmin, setupDemo } from '../../lib/seed';
import { applyImport, fileNeedsPassphrase, parsePackage, planImport, restoreBackup } from '../../lib/transfer';
import { download } from '../../lib/util';
import { Alert, Button, Card, Modal, toast, toastError } from '../../ui/components';
import { Icon, Logo } from '../../ui/icons';

function PwInput({ value, onChange, id, label, autoComplete = 'current-password' }: { value: string; onChange: (v: string) => void; id: string; label: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="field full" htmlFor={id}><span>{label}</span>
      <div className="pw"><input id={id} type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete} onChange={(e: any) => onChange(e.target.value)} />
        <button type="button" className="pw-t" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeOff' : 'eye'} size={16} /></button></div>
    </label>
  );
}

export function RecoveryCodeModal({ code, onClose, who }: { code: string; onClose: () => void; who: string }) {
  return (
    <Modal title="Save your recovery code" onClose={onClose} small footer={<><Button icon="download" onClick={() => download(`scholarpath-recovery-${who}.txt`, `SCHOLARPATH recovery code for ${who}\n${code}\n\nKeep this offline and private. It resets your password without losing encrypted data.`, 'text/plain')}>Download</Button><Button variant="primary" onClick={onClose}>I have saved it</Button></>}>
      <p>This code lets <b>{who}</b> reset a forgotten password on this device <b>without losing encrypted data</b> (journal, document files). It is shown only once.</p>
      <div className="code-box" data-testid="recovery-code">{code}</div>
    </Modal>
  );
}

// ---------------- First-run setup ----------------
export function Setup({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'choose' | 'admin' | 'demo' | 'student' | 'restore'>('choose');
  const [name, setName] = useState('Programme Mentor');
  const [adminId, setAdminId] = useState('ADMIN001');
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ recovery: string; accounts?: { loginId: string; name: string; password: string }[] } | null>(null);
  const [file, setFile] = useState<File | null>(null); const [pass, setPass] = useState(''); const [needPass, setNeedPass] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const createAdmin = async (demo: boolean) => {
    setErr(null);
    const p = passwordProblem(pw); if (p) return setErr(p);
    if (pw !== pw2) return setErr('Passwords do not match.');
    setBusy(true);
    try {
      if (demo) { const r = await setupDemo(name, pw); setResult({ recovery: r.admin.recoveryCode, accounts: r.accounts }); }
      else { if (!/^[A-Za-z0-9_]{3,20}$/.test(adminId)) throw new Error('ID: 3–20 letters or numbers.'); const r = await setupAdmin(name, pw, 'admin', adminId); setResult({ recovery: r.recoveryCode }); }
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const importFile = async (kind: 'student' | 'restore') => {
    if (!file) return setErr('Choose a file first.');
    setErr(null); setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const pkg = await parsePackage(buf, pass || undefined);
      if (kind === 'student' && pkg.kind !== 'onboarding') throw new Error(`This is a "${pkg.kind}" package. Ask your mentor for an onboarding package.`);
      if (kind === 'restore' && pkg.kind !== 'backup') throw new Error(`This is a "${pkg.kind}" package, not a backup.`);
      const plan = await planImport(pkg, { setup: true });
      if (kind === 'student') await applyImport(plan, 'keep-local', file.name); else await restoreBackup(plan, 'merge', file.name);
      await putSettings({ deviceMode: kind === 'student' ? 'student' : (pkg.studentId ? 'student' : 'admin'), setupComplete: true });
      toast(kind === 'student' ? `Device set up for ${pkg.studentLoginId}. Sign in with your temporary password.` : 'Backup restored. Sign in.');
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  useEffect(() => { if (file) file.arrayBuffer().then(fileNeedsPassphrase).then(setNeedPass); }, [file]);
  // Built-in workspace: if the site ships preload.json, restore it automatically on first run.
  const [preloading, setPreloading] = useState(true);
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch('./preload.json', { cache: 'no-store' });
        if (!r.ok) throw new Error('none');
        const pkg = await parsePackage(await r.arrayBuffer());
        if (pkg.kind !== 'backup') throw new Error('not a backup');
        const plan = await planImport(pkg, { setup: true });
        await restoreBackup(plan, 'merge', 'preload.json');
        await putSettings({ deviceMode: 'admin', setupComplete: true });
        toast('Workspace loaded. Sign in with your ID and password.');
        onDone();
      } catch { setPreloading(false); }
    })();
  }, []);
  if (preloading) return <div className="auth-wrap"><div className="auth-card"><div className="auth-logo"><Logo size={40} /><div><h1>SCHOLARPATH</h1><p className="muted">Preparing your workspace…</p></div></div></div></div>;

  if (result) {
    return (
      <div className="auth-wrap"><div className="auth-card wide">
        <div className="auth-logo"><Logo size={40} /><div><h1>Setup complete</h1><p className="muted">Store these credentials safely — they are not shown again.</p></div></div>
        <Alert tone="warning">Administrator recovery code: <b className="mono" data-testid="admin-recovery">{result.recovery}</b></Alert>
        {result.accounts && <>
          <h3 className="mt">Demo student accounts</h3>
          <p className="muted small">Randomly generated for this device — nothing is hard-coded in the app. Labelled demo data has been created for each student.</p>
          <div className="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Temporary password</th></tr></thead>
            <tbody>{result.accounts.map((a) => <tr key={a.loginId}><td className="mono">{a.loginId}</td><td>{a.name}</td><td className="mono" data-testid={`pw-${a.loginId}`}>{a.password}</td></tr>)}</tbody></table></div>
        </>}
        <div className="row gap-s mt">
          <Button icon="download" onClick={() => download('scholarpath-setup-credentials.txt', `SCHOLARPATH setup\nADMIN001 recovery code: ${result.recovery}\n` + (result.accounts || []).map((a) => `${a.loginId}  ${a.name}  ${a.password}`).join('\n'), 'text/plain')}>Download credentials</Button>
          <Button variant="primary" onClick={onDone} data-testid="setup-continue">Continue to sign in</Button>
        </div>
      </div></div>
    );
  }

  return (
    <div className="auth-wrap"><div className="auth-card wide">
      <div className="auth-logo"><Logo size={40} /><div><h1>Welcome to SCHOLARPATH</h1><p className="muted">Offline academic, admissions & scholarship planner. Set up this device.</p></div></div>
      {err && <Alert tone="danger">{err}</Alert>}
      {mode === 'choose' && <div className="choice-grid">
        <button className="choice" onClick={() => setMode('admin')} data-testid="setup-admin"><Icon name="shield" size={22} /><b>Administrator device</b><span>Mentor's device. Create student accounts later and exchange packages with them.</span></button>
        <button className="choice" onClick={() => setMode('student')}><Icon name="user" size={22} /><b>Student device</b><span>Import the onboarding package your mentor gave you.</span></button>
        <button className="choice" onClick={() => setMode('demo')} data-testid="setup-demo"><Icon name="users" size={22} /><b>Demo — all six accounts here</b><span>Admin + STU001–STU005 with labelled demo data, for evaluation.</span></button>
        <button className="choice" onClick={() => setMode('restore')}><Icon name="database" size={22} /><b>Restore a backup</b><span>Rebuild this device from a SCHOLARPATH backup file.</span></button>
      </div>}
      {(mode === 'admin' || mode === 'demo') && <form onSubmit={(e: any) => { e.preventDefault(); createAdmin(mode === 'demo'); }}>
        <p className="muted">{PASSWORD_RULE}</p>
        <div className="form-grid">
          {mode === 'admin' && <label className="field full"><span>Administrator ID</span><input id="admin-id" value={adminId} onChange={(e: any) => setAdminId(e.target.value.toUpperCase())} /></label>}
          <label className="field full"><span>Administrator name</span><input value={name} onChange={(e: any) => setName(e.target.value)} /></label>
          <PwInput id="pw1" label="Password" value={pw} onChange={setPw} autoComplete="new-password" />
          <PwInput id="pw2" label="Confirm password" value={pw2} onChange={setPw2} autoComplete="new-password" />
        </div>
        <div className="row gap-s mt"><Button variant="ghost" onClick={() => setMode('choose')}>Back</Button><Button variant="primary" type="submit" disabled={busy} data-testid="setup-submit">{busy ? 'Creating secure accounts…' : mode === 'demo' ? 'Create demo workspace' : 'Create administrator'}</Button></div>
        {busy && <p className="muted small mt">Deriving keys with 600,000 PBKDF2 iterations per account — this takes a few seconds.</p>}
      </form>}
      {(mode === 'student' || mode === 'restore') && <div>
        <p className="muted">{mode === 'student' ? 'Choose the onboarding file (.spx / .zip / .json) from your mentor.' : 'Choose a SCHOLARPATH backup file.'}</p>
        <input type="file" accept=".spx,.zip,.json" onChange={(e: any) => setFile(e.target.files?.[0] || null)} aria-label="Package file" />
        {needPass && <PwInput id="pp" label="Package passphrase" value={pass} onChange={setPass} />}
        <div className="row gap-s mt"><Button variant="ghost" onClick={() => setMode('choose')}>Back</Button><Button variant="primary" disabled={busy || !file} onClick={() => importFile(mode)}>{busy ? 'Verifying…' : 'Verify & import'}</Button></div>
      </div>}
    </div></div>
  );
}

// ---------------- Login ----------------
export function Login({ onLogin }: { onLogin: () => void }) {
  const remembered = localStorage.getItem('sp_remember') || '';
  const [id, setId] = useState(remembered);
  const [pw, setPw] = useState('');
  const [remember, setRemember] = useState(!!remembered);
  const [err, setErr] = useState<string | null>(sessionStorage.getItem('sp_timeout') ? 'You were signed out after a period of inactivity.' : null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  useEffect(() => { sessionStorage.removeItem('sp_timeout'); }, []);
  const submit = async (e: any) => {
    e.preventDefault(); setErr(null); setBusy(true);
    const r = await login(id, pw);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    if (remember) localStorage.setItem('sp_remember', r.user.loginId); else localStorage.removeItem('sp_remember');
    onLogin();
  };
  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo"><Logo size={40} /><div><h1>SCHOLARPATH</h1><p className="muted">Sign in to your workspace</p></div></div>
        {err && <Alert tone="danger">{err}</Alert>}
        <div className="form-grid">
          <label className="field full" htmlFor="login-id"><span>Student ID / Admin ID</span><input id="login-id" value={id} autoComplete="username" placeholder="e.g. STU001" onChange={(e: any) => setId(e.target.value.toUpperCase())} autoFocus={!remembered} /></label>
          <PwInput id="login-pw" label="Password" value={pw} onChange={setPw} />
          <label className="check full"><input type="checkbox" checked={remember} onChange={(e: any) => setRemember(e.target.checked)} />Remember this device (stores your ID only — never your password)</label>
        </div>
        <Button variant="primary" type="submit" className="w-full mt" disabled={busy || !id || !pw} data-testid="login-submit">{busy ? 'Verifying…' : 'Sign in'}</Button>
        <button type="button" className="link mt" onClick={() => setForgot(true)}>Forgot password?</button>
        <p className="muted small mt"><Icon name="wifiOff" size={12} /> Works fully offline. Accounts are stored on this device only.</p>
      </form>
      {forgot && <ForgotModal onClose={() => setForgot(false)} />}
    </div>
  );
}

function ForgotModal({ onClose }: { onClose: () => void }) {
  const [id, setId] = useState(''); const [code, setCode] = useState(''); const [pw, setPw] = useState('');
  const [newCode, setNewCode] = useState<string | null>(null);
  if (newCode) return <RecoveryCodeModal code={newCode} who={id} onClose={onClose} />;
  return (
    <Modal title="Forgot password" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="primary" disabled={!id || !code || !pw} onClick={async () => { try { setNewCode(await recoverWithCode(id, code, pw)); toast('Password reset. Sign in with the new password.'); } catch (e) { toastError(e); } }}>Reset with recovery code</Button></>}>
      <p>There is no online reset — SCHOLARPATH never sends data anywhere. You have two options:</p>
      <ol className="list">
        <li><b>Use your recovery code</b> (shown when your password was set). This keeps your encrypted journal and files readable.</li>
        <li><b>Ask your administrator</b> to set a temporary password from <i>Students → Manage account</i>. On a student-only device, the mentor sends you a fresh onboarding package. Encrypted journal entries and files on this device cannot be recovered that way.</li>
      </ol>
      <div className="form-grid">
        <label className="field"><span>Your ID</span><input value={id} onChange={(e: any) => setId(e.target.value.toUpperCase())} /></label>
        <label className="field"><span>Recovery code</span><input value={code} onChange={(e: any) => setCode(e.target.value.toUpperCase())} placeholder="XXXXX-XXXXX-…" /></label>
        <PwInput id="fp-new" label={`New password — ${PASSWORD_RULE}`} value={pw} onChange={setPw} autoComplete="new-password" />
      </div>
    </Modal>
  );
}

export function ForceChange({ onDone }: { onDone: () => void }) {
  const [old, setOld] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [err, setErr] = useState<string | null>(null); const [code, setCode] = useState<string | null>(null);
  const s = getSession()!;
  if (code) return <div className="auth-wrap"><RecoveryCodeModal code={code} who={s.loginId} onClose={onDone} /></div>;
  return (
    <div className="auth-wrap"><Card className="auth-card" title="Set your own password" sub={`${s.loginId} is using a temporary password. ${PASSWORD_RULE}`}>
      {err && <Alert tone="danger">{err}</Alert>}
      <div className="form-grid">
        <PwInput id="fc-old" label="Temporary password" value={old} onChange={setOld} />
        <PwInput id="fc-new" label="New password" value={pw} onChange={setPw} autoComplete="new-password" />
        <PwInput id="fc-new2" label="Confirm new password" value={pw2} onChange={setPw2} autoComplete="new-password" />
      </div>
      <Button variant="primary" className="mt" onClick={async () => { if (pw !== pw2) return setErr('Passwords do not match.'); try { setCode(await changeOwnPassword(old, pw)); } catch (e) { setErr((e as Error).message); } }}>Save password</Button>
    </Card></div>
  );
}
