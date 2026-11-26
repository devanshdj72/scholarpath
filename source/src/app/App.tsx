import { useEffect, useState, useSyncExternalStore } from 'react';
import { getSession, logout, setInactivityMinutes, startInactivityWatch, subscribeSession } from '../lib/auth';
import { idbGet } from '../lib/db';
import { getSettings, type AppSettings } from '../lib/repo';
import type { User } from '../lib/types';
import { cls } from '../lib/util';
import { DialogHost, Loading, Toaster } from '../ui/components';
import { Icon, Logo } from '../ui/icons';
import { ForceChange, Login, Setup } from '../pages/auth/Auth';
import { navigate, useRoute } from './router';
import { ADMIN_NAV, STUDENT_NAV, renderAdmin, renderStudent } from './routes';
import { useReminders } from '../pages/shared/Notifications';
import { ErrorBoundary } from '../ui/ErrorBoundary';

export function useOnline() {
  return useSyncExternalStore((cb) => { window.addEventListener('online', cb); window.addEventListener('offline', cb); return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); }; }, () => navigator.onLine);
}
export function useTheme(): ['dark' | 'light', () => void] {
  const [t, setT] = useState<'dark' | 'light'>(() => (localStorage.getItem('sp_theme') as 'dark' | 'light') || 'dark');
  useEffect(() => { document.documentElement.dataset.theme = t; localStorage.setItem('sp_theme', t); }, [t]);
  return [t, () => setT(t === 'dark' ? 'light' : 'dark')];
}

let watchStarted = false;
export function App() {
  const session = useSyncExternalStore(subscribeSession, getSession);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [v, setV] = useState(0);
  useTheme();
  useEffect(() => { if (!watchStarted) { startInactivityWatch(); watchStarted = true; } }, []);
  useEffect(() => { getSettings().then((s) => { setSettings(s); setInactivityMinutes(s.inactivityMinutes); }); }, [v, session]);
  useEffect(() => { if (session) idbGet<User>('users', session.userId).then((u) => setUser(u || null)); else setUser(null); }, [session, v]);

  if (!settings) return <div className="auth-wrap"><Loading label="Opening local database…" /></div>;
  if (!settings.setupComplete) return <><Setup onDone={() => setV(v + 1)} /><Toaster /><DialogHost /></>;
  if (!session) return <><Login onLogin={() => setV(v + 1)} /><Toaster /><DialogHost /></>;
  if (!user) return <Loading />;
  if (user.mustChange) return <><ForceChange onDone={() => setV(v + 1)} /><Toaster /></>;
  return <><Shell settings={settings} /><Toaster /><DialogHost /></>;
}

function Shell({ settings }: { settings: AppSettings }) {
  const s = getSession()!;
  const { path, query } = useRoute();
  const online = useOnline();
  const [theme, toggle] = useTheme();
  const [open, setOpen] = useState(false);
  useReminders(s.role === 'student' ? s.userId : null, settings.reminders);
  const isAdmin = s.role === 'admin';
  const area = path[0];
  // role-based route guard
  useEffect(() => {
    if (isAdmin && area !== 'a') navigate('/a/overview');
    if (!isAdmin && area !== 's') navigate('/s/dashboard');
  }, [isAdmin, area]);
  useEffect(() => setOpen(false), [path.join('/')]);
  if ((isAdmin && area !== 'a') || (!isAdmin && area !== 's')) return <Loading />;
  const nav = isAdmin ? ADMIN_NAV : STUDENT_NAV;
  const page = path[1] || nav[0].id;
  const current = nav.find((n) => n.id === page);
  return (
    <div className={cls('shell', open && 'nav-open')}>
      <aside className="side" aria-label="Main navigation">
        <div className="brand"><Logo size={30} /><div><b>SCHOLARPATH</b><small>{isAdmin ? 'Administrator' : 'Student workspace'}</small></div></div>
        <nav>{nav.map((n) => <a key={n.id} href={`#/${area}/${n.id}`} className={cls('nav-i', page === n.id && 'active')} aria-current={page === n.id ? 'page' : undefined}><Icon name={n.icon} size={17} />{n.label}</a>)}
          <a href={`#/${area}/diagnostics`} className={cls('nav-i', page === 'diagnostics' && 'active')}><Icon name="tool" size={17} />Offline diagnostics</a>
        </nav>
        <div className="side-foot"><div className="who"><div className="avatar">{s.name.slice(0, 1)}</div><div><b>{s.name}</b><small className="mono">{s.loginId}</small></div></div>
          <button className="btn btn-ghost btn-sm w-full" onClick={() => { logout(); navigate('/'); }} data-testid="logout"><Icon name="logout" size={14} />Sign out</button></div>
      </aside>
      <div className="scrim" onClick={() => setOpen(false)} />
      <main className="main">
        <header className="top">
          <button className="btn btn-ghost btn-icon menu-btn" onClick={() => setOpen(!open)} aria-label="Open navigation"><Icon name="menu" /></button>
          <div className="crumb">{current?.label || (page === 'diagnostics' ? 'Offline diagnostics' : '')}</div>
          <div className="grow" />
          {settings.deviceMode === 'demo' && <span className="badge badge-warning" title="This device holds all six demo accounts and labelled demo data">Demo device</span>}
          <span className={cls('net', online ? 'on' : 'off')} title={online ? 'Online — the app does not need it' : 'Offline — everything still works'} data-testid="net-status"><Icon name={online ? 'wifi' : 'wifiOff'} size={14} />{online ? 'Online' : 'Offline'}</span>
          <button className="btn btn-ghost btn-icon" onClick={toggle} aria-label="Toggle light/dark theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          <a className="btn btn-ghost btn-icon" href={`#/${area}/notifications`} aria-label="Notifications"><Icon name="bell" /></a>
        </header>
        <div className="content"><ErrorBoundary resetKey={path.join('/')}>{isAdmin ? renderAdmin(page, path, query, settings) : renderStudent(page, s.userId, settings)}</ErrorBoundary></div>
      </main>
    </div>
  );
}
