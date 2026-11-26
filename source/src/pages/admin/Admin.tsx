import { useState } from 'react';
import { appReadiness, assessRisk, effectiveSessionStatus, examSummary, freshnessOf, lastReportedActivity, loadStudentData, periodStats, studentOverview, type StudentData } from '../../lib/analytics';
import { adminResetPassword, createUser, passwordProblem } from '../../lib/auth';
import { idbAll, idbPut } from '../../lib/db';
import { getSettings, list, logActivity, save, type AppSettings } from '../../lib/repo';
import { verificationOf } from '../../lib/roadmap';
import { demoPassword } from '../../lib/seed';
import type { ActivityLog, RoadmapStage, RoadmapTemplate, User, Priority } from '../../lib/types';
import { PRIORITIES } from '../../lib/types';
import { addDays, ageDays, daysBetween, download, fmtDate, fmtDateTime, fmtDay, fmtHours, nowIso, pct, rangeDays, relDays, sum, toCsv, today } from '../../lib/util';
import { navigate } from '../../app/router';
import { Alert, Badge, Button, Card, confirmDialog, DataTable, Empty, FormModal, Loading, Modal, PageHeader, Progress, Seg, Stat, StatusBadge, Tabs, toast, toastError, useLive } from '../../ui/components';
import { BarChart, LineChart, Ring } from '../../ui/charts';
import { Icon } from '../../ui/icons';
import { AnalyticsPage } from '../shared/Analytics';
import { CalendarPage } from '../shared/Calendar';
import { ExamsPage } from '../shared/Exams';
import { FeedbackThread } from '../shared/Feedback';
import { GoalsPage } from '../shared/Goals';
import { PlannerPage } from '../shared/Planner';
import { ProfilePage } from '../shared/Profile';
import { ApplicationsPage, DocumentsPage, ShortlistPage } from '../shared/Records';
import { ScholarshipsPage } from '../shared/Scholarships';
import { RoadmapPage, SOURCE_LABEL } from '../shared/Roadmap';

interface Row { u: User; d: StudentData; o: ReturnType<typeof studentOverview>; risk: ReturnType<typeof assessRisk>; fresh: ReturnType<typeof freshnessOf>; last: string | null; stages: RoadmapStage[] }
async function loadAll(): Promise<{ rows: Row[]; settings: AppSettings }> {
  const settings = await getSettings();
  const users = (await idbAll<User>('users')).filter((u) => u.role === 'student' && !u.deletedAt).sort((a, b) => a.loginId.localeCompare(b.loginId));
  const stages = await list<RoadmapStage>('roadmapStages', { studentId: 'all' });
  const rows: Row[] = [];
  for (const u of users) {
    const d = await loadStudentData(u.id); const fresh = freshnessOf(d, settings.deviceMode, settings.risk);
    rows.push({ u, d, o: studentOverview(d), risk: assessRisk(d, settings.risk, fresh), fresh, last: lastReportedActivity(d), stages: stages.filter((s) => s.studentId === u.id) });
  }
  return { rows, settings };
}
const riskTone = (l: string) => (l === 'high' ? 'danger' : l === 'medium' ? 'warning' : 'success');

export function FreshnessBadge({ f }: { f: Row['fresh'] }) {
  if (f.status === 'local') return <Badge tone="info" title="Demo device: student data is on this same device, not imported">Same-device data</Badge>;
  if (f.status === 'never') return <Badge tone="danger">No import yet</Badge>;
  return <Badge tone={f.status === 'fresh' ? 'success' : 'warning'} title={fmtDateTime(f.lastImportAt)}>Imported {f.ageDays === 0 ? 'today' : `${f.ageDays}d ago`}</Badge>;
}

export function Overview() {
  const { data, loading } = useLive(loadAll, []);
  if (loading && !data) return <Loading label="Calculating student analytics…" />;
  const { rows } = data!;
  const T = today();
  const all = (f: (r: Row) => number) => sum(rows.map(f));
  const upcomingExams = rows.flatMap((r) => r.d.exams.filter((e) => e.examDate && e.examDate >= T).map((e) => ({ r, e }))).sort((a, b) => a.e.examDate!.localeCompare(b.e.examDate!));
  const upcomingSch = rows.flatMap((r) => r.d.schApps.map((sa) => ({ r, sa, sc: r.d.scholarships.find((s) => s.id === sa.scholarshipId) })).filter((x) => x.sc?.deadline && x.sc.deadline >= T && !['submitted', 'awarded', 'rejected', 'withdrawn'].includes(x.sa.status))).sort((a, b) => a.sc!.deadline!.localeCompare(b.sc!.deadline!));
  return (
    <>
      <PageHeader title="Overview" sub="All figures come from imported progress packages. They show each student's position as of their last export — not live tracking." />
      <div className="stats">
        <Stat icon="users" label="Students" value={rows.length} sub={`${rows.filter((r) => r.u.active).length} active accounts`} />
        <Stat icon="download" label="Recent reports" value={rows.filter((r) => r.fresh.status === 'fresh' || r.fresh.status === 'local').length} sub={`${rows.filter((r) => r.fresh.status === 'stale' || r.fresh.status === 'never').length} outdated / never imported`} tone="teal" />
        <Stat icon="check" label="Target completion (7d)" value={pct(rows.length ? all((r) => r.o.week.completionPct) / rows.length : 0)} sub={`${all((r) => r.o.week.missed)} missed targets`} tone="success" />
        <Stat icon="clock" label="Study hours" value={fmtHours(all((r) => r.o.week.studyMin))} sub={`week · ${fmtHours(all((r) => r.o.month.studyMin))} in 30 days`} tone="warning" />
        <Stat icon="map" label="Roadmap progress" value={pct(rows.length ? all((r) => r.o.rp.pct) / rows.length : 0)} sub="average, main roadmaps" />
      </div>
      <div className="student-grid">
        {rows.map((r) => { const stage = r.stages.find((s) => s.id === r.o.currentStageId)?.name; const p = r.d.profile; return (
          <button key={r.u.id} className="scard" onClick={() => navigate(`/a/students/${r.u.id}`)} data-testid={`scard-${r.u.loginId}`}>
            <div className="row gap-s"><div className="avatar">{r.u.name[0]}</div><div className="grow ta-l"><b>{r.u.name}</b><div className="mono small muted">{r.u.loginId}{!r.u.active && ' · deactivated'}</div></div><Badge tone={riskTone(r.risk.level)}>{r.risk.level} risk</Badge></div>
            <div className="small muted ta-l">{p?.intendedProgramme || '—'} · {p?.targetCountries || '—'} · {p?.targetIntake || '—'}</div>
            <div className="small ta-l"><Icon name="map" size={12} /> {stage || '—'}</div>
            <div className="sc-grid">
              <div><span>Today</span><b>{r.o.todayS.targets ? `${r.o.todayS.completed}/${r.o.todayS.targets} done` : '—'}</b></div><div><span>Week</span><b>{pct(r.o.week.completionPct)}</b></div>
              <div><span>Study total</span><b>{fmtHours(r.o.totalStudy)}</b></div><div><span>Mock vs target</span><b>{r.d.exams.length ? pct(r.o.examPct) : '—'}</b></div>
            </div>
            <Progress value={r.o.rp.pct} label="Roadmap" />
            <div className="small ta-l">Last activity reported: <b>{r.last ? relDays(r.last.slice(0, 10)) : 'none'}</b></div>
            <div className="row gap-xs wrap"><FreshnessBadge f={r.fresh} />{r.o.deadlines[0] && <Badge tone="neutral">Next: {r.o.deadlines[0].label.slice(0, 26)} · {relDays(r.o.deadlines[0].date)}</Badge>}</div>
            {r.risk.flags.length > 0 && <ul className="flags">{r.risk.flags.slice(0, 3).map((f) => <li key={f.key} className={`fl-${f.severity}`}>{f.label}</li>)}</ul>}
          </button>); })}
        {!rows.length && <Card><Empty icon="users" title="No students yet" action={<Button variant="primary" onClick={() => navigate('/a/students')}>Create student accounts</Button>} /></Card>}
      </div>
      <div className="two-col">
        <Card title="Upcoming examinations">{upcomingExams.length ? upcomingExams.slice(0, 8).map(({ r, e }) => <div key={e.id} className="topic"><span className="mono small">{r.u.loginId}</span><span className="grow">{e.name}</span><span className="small">{fmtDate(e.examDate)} · {relDays(e.examDate)}</span></div>) : <Empty title="None scheduled" />}</Card>
        <Card title="Upcoming scholarship deadlines">{upcomingSch.length ? upcomingSch.slice(0, 8).map(({ r, sa, sc }) => <div key={sa.id} className="topic"><span className="mono small">{r.u.loginId}</span><span className="grow">{sc!.name}</span><StatusBadge s={sa.status} /><span className="small">{relDays(sc!.deadline)}</span></div>) : <Empty title="None" />}</Card>
      </div>
    </>
  );
}

export function StudentsPage() {
  const { data, loading } = useLive(async () => (await idbAll<User>('users')).filter((u) => u.role === 'student' && !u.deletedAt), []);
  const [creating, setCreating] = useState(false);
  const [manage, setManage] = useState<User | null>(null);
  const [shown, setShown] = useState<{ loginId: string; pw: string } | null>(null);
  if (loading && !data) return <Loading />;
  const users = data!;
  const nextId = () => { let n = 1; while (users.some((u) => u.loginId === `STU${String(n).padStart(3, '0')}`)) n++; return `STU${String(n).padStart(3, '0')}`; };
  return (
    <>
      <PageHeader title="Students" sub="Manage accounts. Open a student to see their complete dashboard." actions={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>New student account</Button>} />
      <Card>
        <DataTable rows={users} search={(u) => u.loginId + u.name} onRow={(u) => navigate(`/a/students/${u.id}`)}
          cols={[{ key: 'loginId', label: 'ID', render: (u) => <span className="mono">{u.loginId}</span> }, { key: 'name', label: 'Name' }, { key: 'active', label: 'Status', render: (u) => <Badge tone={u.active ? 'success' : 'neutral'}>{u.active ? 'Active' : 'Deactivated'}</Badge> },
            { key: 'lock', label: 'Sign-in', render: (u) => (u.lockedUntil && new Date(u.lockedUntil) > new Date() ? <Badge tone="danger">Locked</Badge> : u.mustChange ? <Badge tone="warning">Temp password</Badge> : <Badge>OK</Badge>), hideSm: true },
            { key: 'lastLoginAt', label: 'Last sign-in (this device)', render: (u) => fmtDateTime(u.lastLoginAt), hideSm: true }]}
          actions={(u) => <><Button size="sm" onClick={() => navigate(`/a/students/${u.id}`)}>Open</Button><Button size="sm" variant="ghost" icon="settings" aria-label="Manage account" onClick={() => setManage(u)} /></>} />
      </Card>
      <Alert>For a student's own device: <b>Import / Export centre → Onboarding package</b>. They sign in with the temporary password and must choose their own.</Alert>
      {creating && <FormModal title="New student account" initial={{ loginId: nextId(), name: '', password: demoPassword() }} onClose={() => setCreating(false)} submitText="Create account"
        fields={[{ key: 'loginId', label: 'Student ID', required: true, help: 'Any 3–20 letters or numbers, e.g. STU006 or a first name' }, { key: 'name', label: 'Full name', required: true }, { key: 'password', label: 'Temporary password', required: true, help: 'Student must change it at first sign-in' }]}
        onSubmit={async (v) => {
          if (!/^[A-Za-z0-9_]{3,20}$/.test(v.loginId)) throw new Error('User ID: 3–20 letters, numbers or _.');
          const p = passwordProblem(v.password); if (p) throw new Error(p);
          const { user } = await createUser({ loginId: v.loginId, role: 'student', name: v.name, password: v.password, mustChange: true });
          const t = nowIso();
          await idbPut('studentProfiles', { id: crypto.randomUUID(), studentId: user.id, fullName: v.name, intendedProgramme: '', targetCountries: '', targetIntake: '', createdAt: t, updatedAt: t, createdByRole: 'admin' });
          await logActivity('Student account created', v.loginId, user.id);
          setShown({ loginId: user.loginId, pw: v.password });
        }} />}
      {shown && <Modal title="Account created" small onClose={() => setShown(null)} footer={<Button variant="primary" onClick={() => setShown(null)}>Done</Button>}><p>Give these to the student privately. The password is not shown again.</p><div className="code-box">{shown.loginId} · {shown.pw}</div></Modal>}
      {manage && <ManageAccount u={manage} onClose={() => setManage(null)} />}
    </>
  );
}

function ManageAccount({ u, onClose }: { u: User; onClose: () => void }) {
  const [name, setName] = useState(u.name);
  const [temp, setTemp] = useState<string | null>(null);
  if (temp) return <Modal title="Temporary password set" small onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}><p>Give this to <b>{u.loginId}</b> privately. They must choose a new password at their next sign-in.</p><div className="code-box">{temp}</div></Modal>;
  const upd = async (patch: Partial<User>, msg: string) => { try { await idbPut('users', { ...u, ...patch, updatedAt: nowIso() }); await logActivity(msg, u.loginId, u.id); toast(msg); onClose(); } catch (e) { toastError(e); } };
  return (
    <Modal title={`Manage ${u.loginId}`} onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Close</Button>}>
      <label className="field full"><span>Display name</span><div className="row gap-s"><input value={name} onChange={(e: any) => setName(e.target.value)} /><Button onClick={() => upd({ name }, 'Account renamed')}>Save</Button></div></label>
      <div className="col gap-s mt">
        <Button icon="lock" onClick={async () => {
          const pw = demoPassword();
          if (!(await confirmDialog({ title: 'Reset password?', body: <>New temporary password: <b className="mono">{pw}</b><br /><br />The student must change it at next sign-in. <b>Their encrypted journal entries and document files on this device become unreadable</b> — prefer the student's own recovery code if they still have it.</>, confirmText: 'Reset password', danger: true }))) return;
          try { await adminResetPassword(u.id, pw); await logActivity('Password reset by administrator', u.loginId, u.id); setTemp(pw); } catch (e) { toastError(e); }
        }}>Reset password…</Button>
        {u.lockedUntil && <Button onClick={() => upd({ lockedUntil: null, failedAttempts: 0 }, 'Account unlocked')}>Unlock sign-in</Button>}
        <Button variant={u.active ? 'danger' : 'success'} onClick={async () => { if (await confirmDialog({ title: u.active ? 'Deactivate account?' : 'Reactivate account?', body: u.active ? 'The student cannot sign in on this device. Data is kept.' : undefined, danger: u.active, confirmText: u.active ? 'Deactivate' : 'Reactivate' })) upd({ active: !u.active }, u.active ? 'Account deactivated' : 'Account reactivated'); }}>{u.active ? 'Deactivate account' : 'Reactivate account'}</Button>
      </div>
    </Modal>
  );
}

const DETAIL_TABS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' }, { id: 'profile', label: 'A · Profile', icon: 'user' }, { id: 'targets', label: 'B–E · Targets & goals', icon: 'target' },
  { id: 'timetable', label: 'F–G · Timetable & study', icon: 'calendar' }, { id: 'roadmap', label: 'H · Roadmap', icon: 'map' }, { id: 'exams', label: 'I–J · Exams & mocks', icon: 'book' },
  { id: 'universities', label: 'K · Universities', icon: 'school' }, { id: 'scholarships', label: 'L · Scholarships', icon: 'award' }, { id: 'applications', label: 'M · Applications', icon: 'send' },
  { id: 'documents', label: 'N · Documents', icon: 'file' }, { id: 'mentor', label: 'O · Mentor reviews', icon: 'message' }, { id: 'activity', label: 'P · Activity', icon: 'activity' }, { id: 'analytics', label: 'Analytics', icon: 'chart' },
];

export function StudentDetail({ sid, tab }: { sid: string; tab: string }) {
  const { data, loading } = useLive(async () => { const settings = await getSettings(); const d = await loadStudentData(sid); const u = (await idbAll<User>('users')).find((x) => x.id === sid); const fresh = freshnessOf(d, settings.deviceMode, settings.risk); return { u, d, fresh, risk: assessRisk(d, settings.risk, fresh), o: studentOverview(d) }; }, [sid]);
  const [sub, setSub] = useState<'goals' | 'targets'>('targets');
  if (loading && !data) return <Loading />;
  const { u, d, fresh, risk, o } = data!;
  if (!u) return <Empty title="Student not found" action={<Button onClick={() => navigate('/a/students')}>Back</Button>} />;
  const t = DETAIL_TABS.some((x) => x.id === tab) ? tab : 'overview';
  const P = { sid, mode: 'admin' as const };
  return (
    <>
      <div className="row gap-s mb"><Button variant="ghost" icon="chevL" onClick={() => navigate('/a/students')}>Students</Button></div>
      <Card>
        <div className="rm-head"><div className="avatar lg">{u.name[0]}</div>
          <div className="grow"><h2>{u.name} <span className="mono muted">{u.loginId}</span></h2><div className="muted small">{d.profile?.intendedProgramme} · {d.profile?.targetCountries} · {d.profile?.targetIntake}</div>
            <div className="row gap-xs wrap mt"><FreshnessBadge f={fresh} /><Badge tone={riskTone(risk.level)}>{risk.level} risk</Badge>{risk.flags.map((f) => <Badge key={f.key} tone={f.severity === 'high' ? 'danger' : f.severity === 'medium' ? 'warning' : 'neutral'}>{f.label}</Badge>)}</div>
            <p className="small muted mt">Data as of {fresh.lastImportAt ? `import on ${fmtDateTime(fresh.lastImportAt)}` : fresh.status === 'local' ? 'this device (demo)' : 'no import yet'} · last activity reported {lastReportedActivity(d) ? fmtDateTime(lastReportedActivity(d)) : '—'}</p></div>
          <Ring value={o.rp.pct} label="Roadmap" size={70} /></div>
      </Card>
      {(fresh.status === 'stale' || fresh.status === 'never') && <Alert tone="warning">This data may be out of date. Missing reports mean <b>missing data</b>, not necessarily inactivity — ask {u.loginId} for a new progress package.</Alert>}
      <Tabs tabs={DETAIL_TABS} value={t} onChange={(x) => navigate(`/a/students/${sid}/${x}`)} />
      {t === 'overview' && <StudentOverviewAdmin d={d} o={o} />}
      {t === 'profile' && <ProfilePage {...P} />}
      {t === 'targets' && <><Seg options={[{ id: 'targets', label: 'Daily / weekly / monthly / yearly targets' }, { id: 'goals', label: 'Goals' }]} value={sub} onChange={setSub} /><div className="mt">{sub === 'targets' ? <PlannerPage {...P} /> : <GoalsPage {...P} />}</div></>}
      {t === 'timetable' && <CalendarPage {...P} />}
      {t === 'roadmap' && <RoadmapPage {...P} />}
      {t === 'exams' && <ExamsPage {...P} />}
      {t === 'universities' && <ShortlistPage {...P} />}
      {t === 'scholarships' && <ScholarshipsPage {...P} />}
      {t === 'applications' && <ApplicationsPage {...P} />}
      {t === 'documents' && <DocumentsPage {...P} />}
      {t === 'mentor' && <Card title="Mentor reviews & responses"><FeedbackThread sid={sid} /></Card>}
      {t === 'activity' && <ActivityList sid={sid} />}
      {t === 'analytics' && <AnalyticsPage {...P} />}
    </>
  );
}

function StudentOverviewAdmin({ d, o }: { d: StudentData; o: ReturnType<typeof studentOverview> }) {
  const T = today(); const st = periodStats(d, addDays(T, -13), T);
  return <>
    <div className="stats">
      <Stat icon="check" label="Today" value={o.todayS.targets ? `${o.todayS.completed}/${o.todayS.targets}` : '—'} sub="targets" />
      <Stat icon="target" label="Week completion" value={pct(o.week.completionPct)} sub={`${o.week.missed} missed`} tone="success" />
      <Stat icon="clock" label="Study hours" value={fmtHours(o.week.studyMin)} sub={`7 days · ${fmtHours(o.month.studyMin)} / 30 days`} tone="teal" />
      <Stat icon="calendar" label="Timetable adherence" value={pct(o.week.sessionCompletionPct)} sub={`${o.week.sessionsDone}/${o.week.sessionsPlanned} sessions`} tone="warning" />
    </div>
    <div className="two-col">
      <Card title="Last 14 days"><BarChart ariaLabel="Study hours" labels={st.daily.map((x) => fmtDay(x.date).split(' ')[0].replace(',', ''))} series={[{ name: 'Study h', values: st.daily.map((x) => +(x.studyMin / 60).toFixed(1)) }, { name: 'Completed targets', values: st.daily.map((x) => x.completed) }]} height={180} /></Card>
      <Card title="Upcoming deadlines">{o.deadlines.slice(0, 7).map((x, i) => <div key={i} className="topic"><Badge>{x.kind}</Badge><span className="grow">{x.label}</span><span className="small">{relDays(x.date)}</span></div>)}{!o.deadlines.length && <Empty title="None" />}</Card>
    </div>
  </>;
}

function ActivityList({ sid }: { sid: string }) {
  const { data } = useLive(() => list<ActivityLog>('activityLogs', { studentId: sid }), [sid]);
  return <Card title="Activity history" sub="Actions recorded on the student's device and on this device.">
    <DataTable rows={data || []} initialSort={{ key: 'createdAt', dir: -1 }} search={(a) => a.action + (a.detail || '')}
      filters={[{ key: 'w', label: 'Who', options: [{ value: 'student', label: 'Student' }, { value: 'admin', label: 'Mentor' }], test: (a, v) => (a.createdByRole || 'student') === v }]}
      cols={[{ key: 'createdAt', label: 'When', render: (a) => fmtDateTime(a.createdAt) }, { key: 'who', label: 'By', render: (a) => <Badge tone={a.createdByRole === 'admin' ? 'primary' : 'teal'}>{a.createdByRole === 'admin' ? 'Mentor' : 'Student'}</Badge> }, { key: 'action', label: 'Action' }, { key: 'detail', label: 'Detail' }]} />
  </Card>;
}

export function ComparisonPage() {
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const { data, loading } = useLive(loadAll, []);
  if (loading && !data) return <Loading />;
  const n = Number(days); const T = today(); const from = addDays(T, -(n - 1));
  const rows = data!.rows.map((r) => ({ ...r, id: r.u.id, p: periodStats(r.d, from, T) }));
  const names = rows.map((r) => r.u.loginId);
  const csv = () => download(`scholarpath-comparison-${T}.csv`, toCsv(rows.map((r) => ({ student: r.u.loginId, name: r.u.name, days: n, studyHours: (r.p.studyMin / 60).toFixed(1), completionPct: r.p.completionPct.toFixed(1), missed: r.p.missed, adherencePct: r.p.sessionCompletionPct.toFixed(1), consistencyPct: r.p.consistencyPct.toFixed(1), roadmapPct: r.o.rp.pct.toFixed(1), examPct: r.o.examPct.toFixed(1), risk: r.risk.level, dataAsOf: r.fresh.lastImportAt || r.fresh.status }))), 'text/csv');
  return (
    <>
      <PageHeader title="Student comparison" sub="Same period, same formulas, for every student. Check data freshness before drawing conclusions."
        actions={<><Seg options={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }]} value={days} onChange={setDays} /><Button icon="download" onClick={csv}>CSV</Button></>} />
      <Card>
        <DataTable rows={rows} initialSort={{ key: 'loginId', dir: 1 }} onRow={(r) => navigate(`/a/students/${r.u.id}`)} cols={[
          { key: 'loginId', label: 'Student', render: (r) => <div><b className="mono">{r.u.loginId}</b><div className="small muted">{r.u.name}</div></div>, sort: (r) => r.u.loginId },
          { key: 'study', label: 'Study h', render: (r) => (r.p.studyMin / 60).toFixed(1), sort: (r) => r.p.studyMin },
          { key: 'comp', label: 'Targets', render: (r) => pct(r.p.completionPct), sort: (r) => r.p.completionPct },
          { key: 'missed', label: 'Missed', render: (r) => r.p.missed, sort: (r) => r.p.missed },
          { key: 'adh', label: 'Timetable', render: (r) => pct(r.p.sessionCompletionPct), sort: (r) => r.p.sessionCompletionPct, hideSm: true },
          { key: 'cons', label: 'Consistency', render: (r) => pct(r.p.consistencyPct), sort: (r) => r.p.consistencyPct, hideSm: true },
          { key: 'rm', label: 'Roadmap', render: (r) => pct(r.o.rp.pct), sort: (r) => r.o.rp.pct },
          { key: 'ex', label: 'Mock/target', render: (r) => (r.d.exams.length ? pct(r.o.examPct) : '—'), sort: (r) => r.o.examPct, hideSm: true },
          { key: 'risk', label: 'Risk', render: (r) => <Badge tone={riskTone(r.risk.level)}>{r.risk.level}</Badge>, sort: (r) => ['low', 'medium', 'high'].indexOf(r.risk.level) },
          { key: 'fresh', label: 'Data', render: (r) => <FreshnessBadge f={r.fresh} />, hideSm: true },
        ]} />
      </Card>
      <div className="two-col">
        <Card title="Study hours"><BarChart ariaLabel="Study hours per student" labels={names} series={[{ name: 'Hours', values: rows.map((r) => +(r.p.studyMin / 60).toFixed(1)) }]} unit=" h" /></Card>
        <Card title="Completion rates"><BarChart ariaLabel="Completion per student" labels={names} max={100} series={[{ name: 'Targets %', values: rows.map((r) => Math.round(r.p.completionPct)) }, { name: 'Timetable %', values: rows.map((r) => Math.round(r.p.sessionCompletionPct)) }, { name: 'Roadmap %', values: rows.map((r) => Math.round(r.o.rp.pct)) }]} unit="%" /></Card>
      </div>
      <Card title="Daily study hours by student"><LineChart ariaLabel="Daily study hours by student" labels={rangeDays(from, T).map((x) => fmtDay(x).split(' ').slice(1).join(' '))} series={rows.map((r) => ({ name: r.u.loginId, values: r.p.daily.map((x) => +(x.studyMin / 60).toFixed(1)) }))} unit=" h" /></Card>
    </>
  );
}

export function TimetableMonitoring() {
  const { data, loading } = useLive(loadAll, []);
  const [end, setEnd] = useState(today());
  if (loading && !data) return <Loading />;
  const ds = rangeDays(addDays(end, -13), end);
  return (
    <>
      <PageHeader title="Timetable monitoring" sub="Share of planned study sessions completed per day (partial counts as done). Grey = nothing scheduled." actions={<input type="date" value={end} onChange={(e: any) => setEnd(e.target.value)} aria-label="Period end" />} />
      <Card><div className="table-wrap"><table className="heat"><thead><tr><th>Student</th>{ds.map((x) => <th key={x}>{fmtDay(x).split(' ').slice(0, 2).join(' ')}</th>)}<th>Total</th></tr></thead><tbody>
        {data!.rows.map((r) => { const cells = ds.map((x) => { const ss = r.d.sessions.filter((s) => s.date === x && s.status !== 'cancelled' && !['Break', 'Exercise'].includes(s.category)); const done = ss.filter((s) => ['completed', 'partial'].includes(effectiveSessionStatus(s))).length; return { n: ss.length, done, future: x > today() }; });
          const tot = cells.filter((c) => !c.future); const all = sum(tot.map((c) => c.n)); const dn = sum(tot.map((c) => c.done));
          return <tr key={r.u.id}><td><a href={`#/a/students/${r.u.id}/timetable`} className="mono">{r.u.loginId}</a></td>{cells.map((c, i) => <td key={i} className="hc" style={{ background: c.n && !c.future ? `color-mix(in srgb, var(--success) ${Math.round((c.done / c.n) * 85) + 8}%, var(--card))` : undefined }} title={`${c.done}/${c.n}`}>{c.n ? (c.future ? c.n : `${c.done}/${c.n}`) : ''}</td>)}<td className="mono">{all ? pct((dn / all) * 100) : '—'}</td></tr>; })}
      </tbody></table></div></Card>
    </>
  );
}

function StudentPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useLive(async () => (await idbAll<User>('users')).filter((u) => u.role === 'student' && !u.deletedAt).sort((a, b) => a.loginId.localeCompare(b.loginId)), []);
  const users = data || [];
  if (!value && users[0]) setTimeout(() => onChange(users[0].id));
  return <select value={value} onChange={(e: any) => onChange(e.target.value)} aria-label="Student" className="picker">{users.map((u) => <option key={u.id} value={u.id}>{u.loginId} · {u.name}</option>)}</select>;
}

export function GoalsTargetsAdmin() {
  const [sid, setSid] = useState(''); const [t, setT] = useState<'targets' | 'goals'>('targets');
  return <><div className="row gap-s wrap mb"><StudentPicker value={sid} onChange={setSid} /><Seg options={[{ id: 'targets', label: 'Targets' }, { id: 'goals', label: 'Goals' }]} value={t} onChange={setT} /></div>
    <Alert>Items you add here are mentor-assigned. Tick “Mandatory” to stop the student removing them. They reach the student in the next mentor feedback export.</Alert>
    {sid && (t === 'targets' ? <PlannerPage sid={sid} mode="admin" /> : <GoalsPage sid={sid} mode="admin" />)}</>;
}

export function RoadmapManagement() {
  const { data, loading } = useLive(async () => ({ all: await loadAll(), templates: await list<RoadmapTemplate>('roadmapTemplates', { studentId: null }) }), []);
  const [tab, setTab] = useState<'review' | 'roadmaps' | 'templates' | 'create'>('review');
  const [sid, setSid] = useState('');
  const [tplEdit, setTplEdit] = useState<RoadmapTemplate | null>(null);
  if (loading && !data) return <Loading />;
  const { all, templates } = data!;
  const queue = all.rows.flatMap((r) => r.d.milestones.filter((m) => verificationOf(m, r.d.evidence, r.d.reviews) === 'evidence_submitted').map((m) => ({ id: m.id, r, m })));
  const rms = all.rows.flatMap((r) => r.d.roadmaps.map((rm) => ({ id: rm.id, r, rm, ms: r.d.milestones.filter((m) => m.roadmapId === rm.id) })));
  return (
    <>
      <PageHeader title="Roadmap management" sub="Review evidence, see every roadmap (template, self-created, mentor-created), create mentor roadmaps and edit templates." />
      <Tabs tabs={[{ id: 'review', label: 'Awaiting review', count: queue.length }, { id: 'roadmaps', label: 'All student roadmaps', count: rms.length }, { id: 'create', label: 'Create for a student' }, { id: 'templates', label: 'Templates', count: templates.length }]} value={tab} onChange={setTab} />
      {tab === 'review' && <Card><DataTable rows={queue} cols={[{ key: 's', label: 'Student', render: (x) => <span className="mono">{x.r.u.loginId}</span> }, { key: 'm', label: 'Milestone', render: (x) => x.m.title }, { key: 'd', label: 'Deadline', render: (x) => fmtDate(x.m.deadline) }]}
        actions={(x) => <Button size="sm" variant="primary" onClick={() => navigate(`/a/students/${x.r.u.id}/roadmap`)}>Review</Button>} empty={<Empty icon="check" title="Nothing waiting for review" />} /></Card>}
      {tab === 'roadmaps' && <Card><DataTable rows={rms} search={(x) => x.rm.title + x.r.u.loginId}
        filters={[{ key: 'src', label: 'Created by', options: [{ value: 'template', label: 'From template' }, { value: 'student', label: 'Student (self-created)' }, { value: 'mentor', label: 'Mentor' }], test: (x, v) => x.rm.source === v }]}
        cols={[{ key: 's', label: 'Student', render: (x) => <span className="mono">{x.r.u.loginId}</span>, sort: (x) => x.r.u.loginId }, { key: 't', label: 'Roadmap', render: (x) => <b>{x.rm.title}</b> }, { key: 'src', label: 'Created by', render: (x) => <Badge tone={SOURCE_LABEL[x.rm.source].tone}>{SOURCE_LABEL[x.rm.source].text}</Badge> },
          { key: 'p', label: 'Progress', render: (x) => { const p = x.ms.length ? sum(x.ms.map((m) => (m.status === 'completed' ? 100 : m.progress))) / x.ms.length : 0; return <div className="pa"><Progress value={p} /><span className="small">{Math.round(p)}%</span></div>; } },
          { key: 'o', label: 'Overdue', render: (x) => x.ms.filter((m) => m.deadline && m.deadline < today() && m.status !== 'completed').length }]}
        onRow={(x) => navigate(`/a/students/${x.r.u.id}/roadmap`)} /></Card>}
      {tab === 'create' && <><div className="row gap-s mb"><StudentPicker value={sid} onChange={setSid} /></div>{sid && <RoadmapPage sid={sid} mode="admin" />}</>}
      {tab === 'templates' && <Card actions={<Button icon="plus" onClick={() => setTplEdit({ id: '', name: 'New template', programme: 'Custom', description: '', stages: [{ name: 'Stage 1', milestones: [] }], createdAt: '', updatedAt: '' })}>New template</Button>}>
        {templates.map((t) => <div key={t.id} className="topic"><div className="grow"><b>{t.name}</b><div className="muted small">{t.programme} · {t.stages.length} stages · {sum(t.stages.map((s) => s.milestones.length))} milestones · updated {fmtDate(t.updatedAt)}</div></div><Button size="sm" icon="edit" onClick={() => setTplEdit(t)}>Edit</Button></div>)}
        <p className="muted small mt">Template edits affect new roadmaps only — existing student roadmaps are not changed.</p></Card>}
      {tplEdit && <TemplateEditor tpl={tplEdit} onClose={() => setTplEdit(null)} />}
    </>
  );
}

function TemplateEditor({ tpl, onClose }: { tpl: RoadmapTemplate; onClose: () => void }) {
  const [t, setT] = useState<RoadmapTemplate>(JSON.parse(JSON.stringify(tpl)));
  const setStage = (i: number, p: Partial<RoadmapTemplate['stages'][number]>) => setT({ ...t, stages: t.stages.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  return (
    <Modal title="Edit roadmap template" wide onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={async () => { try { if (!t.name.trim()) throw new Error('Name required'); const { id, ...rest } = t; await save('roadmapTemplates', { ...(id ? { id } : {}), ...rest, studentId: null }); toast('Template saved'); onClose(); } catch (e) { toastError(e); } }}>Save template</Button></>}>
      <div className="form-grid"><label className="field"><span>Name</span><input value={t.name} onChange={(e: any) => setT({ ...t, name: e.target.value })} /></label>
        <label className="field"><span>Programme</span><select value={t.programme} onChange={(e: any) => setT({ ...t, programme: e.target.value })}>{['MBA', 'MS', 'Other PG', 'Custom'].map((p) => <option key={p}>{p}</option>)}</select></label>
        <label className="field full"><span>Description</span><input value={t.description} onChange={(e: any) => setT({ ...t, description: e.target.value })} /></label></div>
      {t.stages.map((s, i) => (
        <div key={i} className="tpl-stage">
          <div className="row gap-s"><input className="grow" value={s.name} onChange={(e: any) => setStage(i, { name: e.target.value })} aria-label="Stage name" /><Button size="sm" variant="ghost" icon="trash" aria-label="Remove stage" onClick={() => setT({ ...t, stages: t.stages.filter((_, k) => k !== i) })} /></div>
          {s.milestones.map((m, j) => <div key={j} className="slot-row">
            <input value={m.title} onChange={(e: any) => setStage(i, { milestones: s.milestones.map((x, k) => (k === j ? { ...x, title: e.target.value } : x)) })} aria-label="Milestone" />
            <select value={m.priority} onChange={(e: any) => setStage(i, { milestones: s.milestones.map((x, k) => (k === j ? { ...x, priority: e.target.value as Priority } : x)) })} aria-label="Priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
            <input type="number" value={m.offsetDays} title="Days after roadmap start" onChange={(e: any) => setStage(i, { milestones: s.milestones.map((x, k) => (k === j ? { ...x, offsetDays: Number(e.target.value) } : x)) })} aria-label="Due (days after start)" />
            <Button size="sm" variant="ghost" icon="trash" aria-label="Remove milestone" onClick={() => setStage(i, { milestones: s.milestones.filter((_, k) => k !== j) })} />
          </div>)}
          <Button size="sm" icon="plus" onClick={() => setStage(i, { milestones: [...s.milestones, { title: '', priority: 'medium', offsetDays: 30 }] })}>Milestone</Button>
        </div>))}
      <Button icon="plus" onClick={() => setT({ ...t, stages: [...t.stages, { name: `Stage ${t.stages.length + 1}`, milestones: [] }] })}>Add stage</Button>
    </Modal>
  );
}

export function ExamMonitoring() {
  const { data, loading } = useLive(loadAll, []);
  if (loading && !data) return <Loading />;
  const rows = data!.rows.flatMap((r) => r.d.exams.map((e) => ({ id: e.id, r, e, s: examSummary(e, r.d.mocks), conf: (() => { const ts = r.d.topics.filter((t) => t.examId === e.id); return ts.length ? sum(ts.map((t) => t.confidence)) / ts.length : 0; })() })));
  return (
    <>
      <PageHeader title="Examination monitoring" sub="Latest mock against target for every student's exams." />
      <Card><DataTable rows={rows} search={(x) => x.r.u.loginId + x.e.name} initialSort={{ key: 'date', dir: 1 }} onRow={(x) => navigate(`/a/students/${x.r.u.id}/exams`)}
        filters={[{ key: 'ex', label: 'Exam', options: [...new Set(rows.map((x) => x.e.preset))].map((p) => ({ value: p, label: p })), test: (x, v) => x.e.preset === v }]}
        cols={[{ key: 's', label: 'Student', render: (x) => <span className="mono">{x.r.u.loginId}</span>, sort: (x) => x.r.u.loginId }, { key: 'e', label: 'Exam', render: (x) => x.e.name },
          { key: 'date', label: 'Exam date', render: (x) => (x.e.examDate ? `${fmtDate(x.e.examDate)} · ${relDays(x.e.examDate)}` : '—'), sort: (x) => x.e.examDate || 'z' },
          { key: 'latest', label: 'Latest / target', render: (x) => <span className={x.s.gap != null && x.s.gap > 0 ? 'warn-t' : ''}>{x.s.latest?.total ?? '—'} / {x.e.targetScore}</span>, sort: (x) => x.s.pctOfTarget },
          { key: 'n', label: 'Mocks', render: (x) => x.s.mocks.length }, { key: 'conf', label: 'Syllabus', render: (x) => <div className="pa"><Progress value={x.conf} /><span className="small">{Math.round(x.conf)}%</span></div>, sort: (x) => x.conf, hideSm: true }]} /></Card>
    </>
  );
}

export function ApplicationTracking() {
  const { data, loading } = useLive(loadAll, []);
  if (loading && !data) return <Loading />;
  const rows = data!.rows.flatMap((r) => r.d.apps.map((a) => ({ id: a.id, r, a })));
  const sch = data!.rows.flatMap((r) => r.d.schApps.map((sa) => ({ id: sa.id, r, sa, sc: r.d.scholarships.find((s) => s.id === sa.scholarshipId) })));
  return (
    <>
      <PageHeader title="Application tracking" />
      <Card title="University applications"><DataTable rows={rows} search={(x) => x.r.u.loginId + x.a.university} initialSort={{ key: 'dl', dir: 1 }} onRow={(x) => navigate(`/a/students/${x.r.u.id}/applications`)}
        filters={[{ key: 'r', label: 'Result', options: ['pending', 'admit', 'reject', 'waitlist'].map((v) => ({ value: v, label: v })), test: (x, v) => x.a.admissionResult === v }]}
        cols={[{ key: 's', label: 'Student', render: (x) => <span className="mono">{x.r.u.loginId}</span> }, { key: 'u', label: 'University', render: (x) => <div><b>{x.a.university}</b><div className="small muted">{x.a.programme} · {x.a.intake}</div></div> },
          { key: 'dl', label: 'Deadline', render: (x) => (x.a.deadline ? `${fmtDate(x.a.deadline)} · ${relDays(x.a.deadline)}` : '—'), sort: (x) => x.a.deadline || 'z' },
          { key: 'rd', label: 'Documents', render: (x) => <div className="pa"><Progress value={appReadiness(x.a)} /><span className="small">{Math.round(appReadiness(x.a))}%</span></div>, sort: (x) => appReadiness(x.a) },
          { key: 'sub', label: 'Submitted', render: (x) => <Badge tone={x.a.submitted ? 'success' : 'neutral'}>{x.a.submitted ? 'Yes' : 'No'}</Badge> }, { key: 'res', label: 'Result', render: (x) => <StatusBadge s={x.a.admissionResult} /> }]} /></Card>
      <Card title="Scholarship applications"><DataTable rows={sch} search={(x) => x.r.u.loginId + (x.sc?.name || '')}
        cols={[{ key: 's', label: 'Student', render: (x) => <span className="mono">{x.r.u.loginId}</span> }, { key: 'n', label: 'Scholarship', render: (x) => x.sc?.name || '—' }, { key: 'd', label: 'Deadline', render: (x) => (x.sc?.deadline ? `${fmtDate(x.sc.deadline)} · ${relDays(x.sc.deadline)}` : '—'), sort: (x) => x.sc?.deadline || 'z' }, { key: 'st', label: 'Status', render: (x) => <StatusBadge s={x.sa.status} /> }, { key: 'r', label: 'Result', render: (x) => x.sa.result || '—' }]} /></Card>
    </>
  );
}

export function StudentReportsAdmin() {
  const { data, loading } = useLive(loadAll, []);
  const [sid, setSid] = useState(''); const [from, setFrom] = useState(addDays(today(), -29)); const [to, setTo] = useState(today());
  if (loading && !data) return <Loading />;
  const r = data!.rows.find((x) => x.u.id === (sid || data!.rows[0]?.u.id));
  if (!r) return <Empty title="No students" />;
  const p = periodStats(r.d, from, to);
  const csv = () => download(`${r.u.loginId}-report-${from}-to-${to}.csv`, toCsv(p.daily.map((x) => ({ date: x.date, studyHours: (x.studyMin / 60).toFixed(2), plannedTargets: x.planned, completed: x.completed, missed: x.missed, plannedMin: x.plannedMin, actualMin: x.actualMin }))), 'text/csv');
  return (
    <>
      <PageHeader title="Student reports" sub="Printable period reports from imported data." actions={<><Button icon="download" onClick={csv}>CSV</Button><Button variant="primary" icon="printer" onClick={() => window.print()}>Print / save as PDF</Button></>} />
      <div className="row gap-s wrap mb no-print"><StudentPicker value={sid || r.u.id} onChange={setSid} /><input type="date" value={from} onChange={(e: any) => setFrom(e.target.value)} aria-label="From" /><input type="date" value={to} onChange={(e: any) => setTo(e.target.value)} aria-label="To" /></div>
      <div className="report">
        <Card title={`${r.u.name} (${r.u.loginId}) — ${fmtDate(from)} to ${fmtDate(to)}`} sub={`Data as of: ${r.fresh.lastImportAt ? fmtDateTime(r.fresh.lastImportAt) : r.fresh.status === 'local' ? 'this device (demo)' : 'no import'} · Generated ${fmtDateTime(nowIso())}`}>
          <div className="kv">
            <span>Programme / intake</span><b>{r.d.profile?.intendedProgramme} · {r.d.profile?.targetIntake} · {r.d.profile?.targetCountries}</b>
            <span>Study time</span><b>{fmtHours(p.studyMin)} ({(p.studyMin / 60 / Math.max(1, daysBetween(from, to) + 1)).toFixed(1)} h/day)</b>
            <span>Targets</span><b>{p.targets} planned · {p.completed} completed · {p.partial} partial · {p.missed} missed · {pct(p.completionPct)} completion</b>
            <span>Planned vs actual</span><b>{p.plannedMin} min planned · {p.actualMin} min actual</b>
            <span>Timetable adherence</span><b>{pct(p.sessionCompletionPct)} ({p.sessionsDone}/{p.sessionsPlanned})</b>
            <span>Consistency</span><b>{pct(p.consistencyPct)} ({p.activeDays} active days)</b>
            <span>Roadmap</span><b>{pct(r.o.rp.pct)} · {r.o.rp.done}/{r.o.rp.total} milestones</b>
            {r.d.exams.map((e) => { const s = examSummary(e, r.d.mocks); return [<span key={e.id}>{e.name}</span>, <b key={e.id + 'b'}>latest {s.latest?.total ?? '—'} · best {s.best?.total ?? '—'} · target {e.targetScore}{e.examDate ? ` · exam ${fmtDate(e.examDate)}` : ''}</b>]; })}
            <span>Applications</span><b>{r.d.apps.length} tracked · {r.d.apps.filter((a) => a.submitted).length} submitted · {r.d.apps.filter((a) => a.admissionResult === 'admit').length} admits</b>
            <span>Risk</span><b>{r.risk.level}{r.risk.flags.length ? ': ' + r.risk.flags.map((f) => f.label).join('; ') : ''}</b>
          </div>
        </Card>
        <Card title="Daily study hours"><BarChart ariaLabel="Daily study hours" labels={p.daily.map((x) => fmtDay(x.date).split(' ').slice(1).join(' '))} series={[{ name: 'Hours', values: p.daily.map((x) => +(x.studyMin / 60).toFixed(1)) }]} unit=" h" height={170} /></Card>
      </div>
    </>
  );
}

export function MentorFeedbackAdmin() {
  const [sid, setSid] = useState('');
  return <><PageHeader title="Mentor feedback" sub="Comments and student responses. Export a mentor feedback package to deliver new comments." actions={<Button icon="send" onClick={() => navigate('/a/transfer')}>Export feedback</Button>} />
    <div className="row gap-s mb"><StudentPicker value={sid} onChange={setSid} /></div>{sid && <Card><FeedbackThread sid={sid} /></Card>}</>;
}

