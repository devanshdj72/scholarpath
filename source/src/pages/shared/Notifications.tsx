import { useEffect } from 'react';
import { assessRisk, effectiveStatus, freshnessOf, loadStudentData, studentOverview } from '../../lib/analytics';
import { getSession } from '../../lib/auth';
import { idbAll } from '../../lib/db';
import { getSettings, list, save } from '../../lib/repo';
import { verificationOf } from '../../lib/roadmap';
import type { NotificationRec, Session, User } from '../../lib/types';
import { addDays, daysBetween, fmtDate, fmtDateTime, relDays, toMin, today, ymd } from '../../lib/util';
import { Badge, Button, Card, Empty, Loading, PageHeader, toast, useLive } from '../../ui/components';

type Gen = { id: string; title: string; body: string; tone: 'danger' | 'warning' | 'info' | 'primary'; link?: string; date?: string };

async function studentAlerts(sid: string): Promise<Gen[]> {
  const d = await loadStudentData(sid); const T = today(); const out: Gen[] = [];
  const o = studentOverview(d);
  o.deadlines.filter((x) => daysBetween(T, x.date) <= 7).forEach((x, i) => out.push({ id: 'dl' + i, title: `${x.kind[0].toUpperCase() + x.kind.slice(1)} deadline ${relDays(x.date)}`, body: x.label, tone: daysBetween(T, x.date) <= 2 ? 'danger' : 'warning', date: x.date }));
  const yest = d.tasks.filter((t) => t.date === addDays(T, -1) && effectiveStatus(t) === 'missed');
  if (yest.length) out.push({ id: 'missed', title: `${yest.length} target(s) missed yesterday`, body: yest.map((t) => t.title).join(', '), tone: 'warning', link: '#/s/planner' });
  const overdue = d.milestones.filter((m) => m.deadline && m.deadline < T && m.status !== 'completed');
  if (overdue.length) out.push({ id: 'over', title: `${overdue.length} overdue roadmap milestone(s)`, body: overdue.slice(0, 3).map((m) => m.title).join(', '), tone: 'danger', link: '#/s/roadmap' });
  const rejected = d.milestones.filter((m) => verificationOf(m, d.evidence, d.reviews) === 'rejected');
  if (rejected.length) out.push({ id: 'rej', title: 'Mentor requested changes', body: rejected.map((m) => m.title).join(', '), tone: 'primary', link: '#/s/roadmap' });
  const mand = d.tasks.filter((t) => t.mandatory && !['completed', 'cancelled'].includes(t.status));
  if (mand.length) out.push({ id: 'mand', title: `${mand.length} mandatory target(s) from your mentor`, body: mand.map((t) => `${t.title} (due ${fmtDate(t.deadline)})`).join(', '), tone: 'info', link: '#/s/planner' });
  const exp = d.docs.filter((x) => x.expiryDate && daysBetween(T, x.expiryDate) < 180 && daysBetween(T, x.expiryDate) >= 0);
  if (exp.length) out.push({ id: 'exp', title: 'Documents expiring soon', body: exp.map((x) => `${x.title} (${fmtDate(x.expiryDate)})`).join(', '), tone: 'warning', link: '#/s/documents' });
  return out;
}

async function adminAlerts(): Promise<Gen[]> {
  const st = await getSettings(); const out: Gen[] = [];
  const students = (await idbAll<User>('users')).filter((u) => u.role === 'student' && !u.deletedAt && u.active);
  for (const u of students) {
    const d = await loadStudentData(u.id); const fr = freshnessOf(d, st.deviceMode, st.risk); const r = assessRisk(d, st.risk, fr);
    if (fr.status === 'stale' || fr.status === 'never') out.push({ id: 'fr' + u.id, title: `${u.loginId}: ${fr.status === 'never' ? 'no progress package imported yet' : `data is ${fr.ageDays} days old`}`, body: 'Ask the student to export a progress package. Lack of data is not the same as inactivity.', tone: 'warning', link: `#/a/students/${u.id}` });
    if (r.level === 'high') out.push({ id: 'risk' + u.id, title: `${u.loginId}: high risk`, body: r.flags.map((f) => f.label).join(' · '), tone: 'danger', link: `#/a/students/${u.id}` });
    const pending = d.milestones.filter((m) => verificationOf(m, d.evidence, d.reviews) === 'evidence_submitted');
    if (pending.length) out.push({ id: 'ev' + u.id, title: `${u.loginId}: ${pending.length} milestone(s) awaiting your review`, body: pending.map((m) => m.title).join(', '), tone: 'primary', link: `#/a/students/${u.id}/roadmap` });
  }
  return out;
}

export function NotificationsPage() {
  const s = getSession()!;
  const { data, loading } = useLive(async () => ({ gen: s.role === 'admin' ? await adminAlerts() : await studentAlerts(s.userId), stored: (await list<NotificationRec>('notifications', { studentId: s.role === 'admin' ? 'all' : s.userId })).filter((n) => n.forRole === s.role) }), [s.userId]);
  if (loading && !data) return <Loading />;
  const { gen, stored } = data!;
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  return (
    <>
      <PageHeader title="Notifications" sub="Generated from your local data each time you open this page."
        actions={perm === 'default' && <Button icon="bell" onClick={async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Session reminders enabled' : 'Reminders not allowed', p === 'granted' ? 'ok' : 'info'); }}>Enable session reminders</Button>} />
      {perm === 'unsupported' && <p className="muted small">This browser does not support local notifications; reminders appear inside the app only.</p>}
      <Card title="Needs attention">{gen.length ? gen.map((g) => <a key={g.id} className="notif" href={g.link || '#'} onClick={(e: any) => !g.link && e.preventDefault()}><Badge tone={g.tone}>{g.tone === 'danger' ? 'Urgent' : g.tone === 'warning' ? 'Soon' : 'Info'}</Badge><div className="grow"><b>{g.title}</b><div className="muted small">{g.body}</div></div></a>) : <Empty icon="check" title="All clear" />}</Card>
      <Card title="Activity messages">{stored.length ? stored.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((n) => <div key={n.id} className="notif"><Badge tone={n.read ? 'neutral' : 'primary'}>{n.read ? 'Read' : 'New'}</Badge><div className="grow"><b>{n.title}</b><div className="muted small">{n.body} · {fmtDateTime(n.createdAt)}</div></div>{!n.read && <Button size="sm" variant="ghost" onClick={() => save('notifications', { id: n.id, read: true })}>Mark read</Button>}</div>) : <Empty icon="bell" title="No messages" />}</Card>
    </>
  );
}

/** Local session reminders while the app is open (no push server — fully offline). */
export function useReminders(sid: string | null, enabled: boolean) {
  useEffect(() => {
    if (!sid || !enabled) return;
    const fired = new Set<string>(JSON.parse(sessionStorage.getItem('sp_fired') || '[]'));
    const tick = async () => {
      if (!getSession()) return;
      const now = new Date(); const d = ymd(now); const m = now.getHours() * 60 + now.getMinutes();
      const ss = (await list<Session>('scheduleSessions', { studentId: sid })).filter((s) => s.date === d && s.status === 'planned' && s.reminderMin != null);
      for (const s of ss) {
        const at = toMin(s.start) - (s.reminderMin || 0);
        if (m >= at && m < toMin(s.start) + 1 && !fired.has(s.id)) {
          fired.add(s.id); sessionStorage.setItem('sp_fired', JSON.stringify([...fired]));
          const body = `${s.title} starts at ${s.start}`;
          toast(`⏰ ${body}`, 'info');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const reg = await navigator.serviceWorker?.getRegistration();
            if (reg) reg.showNotification('SCHOLARPATH', { body, icon: './icons/icon-192.png', tag: s.id }); else new Notification('SCHOLARPATH', { body });
          }
        }
      }
    };
    tick(); const t = window.setInterval(tick, 30000);
    return () => window.clearInterval(t);
  }, [sid, enabled]);
}
