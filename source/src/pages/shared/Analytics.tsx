import { useState } from 'react';
import { appReadiness, effectiveSessionStatus, effectiveStatus, examSummary, goalProgress, loadStudentData, periodStats, sessionActualMin, studentOverview } from '../../lib/analytics';
import { list } from '../../lib/repo';
import { roadmapProgress } from '../../lib/roadmap';
import type { MentorReview, RoadmapStage } from '../../lib/types';
import { NON_STUDY } from '../../lib/types';
import { addDays, daysBetween, fmtDate, fmtDay, fmtHours, monthStart, pct, rangeDays, relDays, sum, today, weekStart } from '../../lib/util';
import { Badge, Button, Card, Empty, Loading, PageHeader, Progress, Seg, Stat, StatusBadge, useLive } from '../../ui/components';
import { BarChart, LineChart, Ring } from '../../ui/charts';
import { Icon } from '../../ui/icons';
import type { PP } from './common';

export function AnalyticsPage({ sid }: PP) {
  const [range, setRange] = useState<'7' | '30' | '90' | 'custom'>('30');
  const [custom, setCustom] = useState({ from: addDays(today(), -13), to: today() });
  const { data, loading } = useLive(() => loadStudentData(sid), [sid]);
  if (loading && !data) return <Loading />;
  const d = data!;
  const to = range === 'custom' ? custom.to : today();
  const from = range === 'custom' ? custom.from : addDays(today(), -(Number(range) - 1));
  const st = periodStats(d, from, to);
  const labels = st.daily.map((x) => fmtDay(x.date).replace(/^\w+,?\s/, ''));
  // weekly buckets
  const weeks = [...new Set(rangeDays(from, to).map(weekStart))];
  const wk = weeks.map((w) => periodStats(d, w < from ? from : w, addDays(w, 6) > to ? to : addDays(w, 6)));
  const byCat: Record<string, number> = {};
  d.sessions.filter((s) => s.date >= from && s.date <= to && !NON_STUDY.includes(s.category)).forEach((s) => { byCat[s.category] = (byCat[s.category] || 0) + sessionActualMin(s); });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const rmMs = d.milestones; const rp = roadmapProgress(rmMs);
  const profileFields = d.profile ? ['undergradDegree', 'cgpa', 'graduationYear', 'workExperience', 'internships', 'projects', 'researchExperience', 'publications', 'achievements', 'extracurriculars', 'leadership', 'budget', 'targetCountries', 'targetIntake'].filter((k) => String((d.profile as any)[k] || '').trim()).length / 14 * 100 : 0;
  const readiness = d.apps.length ? sum(d.apps.map(appReadiness)) / d.apps.length : 0;
  const msDoneInRange = rmMs.filter((m) => m.status === 'completed' && m.updatedAt.slice(0, 10) >= from && m.updatedAt.slice(0, 10) <= to).length;
  return (
    <>
      <PageHeader title="Analytics" sub="Calculated from your stored records — nothing is estimated."
        actions={<><Seg options={[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }, { id: 'custom', label: 'Custom' }]} value={range} onChange={setRange} />
          {range === 'custom' && <><input type="date" value={custom.from} onChange={(e: any) => setCustom({ ...custom, from: e.target.value })} aria-label="From" /><input type="date" value={custom.to} onChange={(e: any) => setCustom({ ...custom, to: e.target.value })} aria-label="To" /></>}</>} />
      <div className="stats">
        <Stat icon="clock" label="Study time" value={fmtHours(st.studyMin)} sub={`${(st.studyMin / 60 / Math.max(1, daysBetween(from, to) + 1)).toFixed(1)} h/day average`} />
        <Stat icon="check" label="Target completion" value={pct(st.completionPct)} sub={`${st.completed} done · ${st.partial} partial · ${st.missed} missed`} tone="success" />
        <Stat icon="calendar" label="Timetable adherence" value={pct(st.sessionCompletionPct)} sub={`${st.sessionsDone}/${st.sessionsPlanned} sessions`} tone="teal" />
        <Stat icon="activity" label="Consistency" value={pct(st.consistencyPct)} sub={`${st.activeDays} active days`} tone="warning" />
      </div>
      <div className="two-col">
        <Card title="Daily study hours"><BarChart ariaLabel="Daily study hours" labels={labels} series={[{ name: 'Hours', values: st.daily.map((x) => +(x.studyMin / 60).toFixed(2)) }]} unit=" h" /></Card>
        <Card title="Targets per day"><BarChart ariaLabel="Completed and missed targets per day" stacked labels={labels} series={[{ name: 'Completed', values: st.daily.map((x) => x.completed), color: '#22C55E' }, { name: 'Missed', values: st.daily.map((x) => x.missed), color: '#EF4444' }]} /></Card>
        <Card title="Planned vs actual target time"><LineChart ariaLabel="Planned vs actual minutes" labels={labels} series={[{ name: 'Planned', values: st.daily.map((x) => x.plannedMin) }, { name: 'Actual', values: st.daily.map((x) => x.actualMin) }]} unit=" min" /></Card>
        <Card title="Weekly completion & hours"><BarChart ariaLabel="Weekly completion" labels={weeks.map((w) => fmtDate(w).replace(/,? \d{4}$/, ''))} series={[{ name: 'Completion %', values: wk.map((w) => Math.round(w.completionPct)) }, { name: 'Study hours', values: wk.map((w) => +(w.studyMin / 60).toFixed(1)) }]} /></Card>
      </div>
      <div className="two-col">
        <Card title="Study time by category">{cats.length ? cats.map(([c, m]) => <div key={c} className="topic"><span className="grow">{c}</span><Progress value={(m / cats[0][1]) * 100} tone="primary" /><span className="mono small w60">{fmtHours(m)}</span></div>) : <Empty title="No study sessions in this range" />}</Card>
        <Card title="Monthly view">
          <div className="kv"><span>Roadmap progress</span><b>{pct(rp.pct)} ({rp.done}/{rp.total}) · {msDoneInRange} completed in range</b>
            <span>Profile development</span><b>{pct(profileFields)} of profile fields</b>
            <span>Application readiness</span><b>{d.apps.length ? pct(readiness) : 'No applications'}</b>
            {d.exams.map((e) => { const s = examSummary(e, d.mocks); return [<span key={e.id + 'l'}>{e.name}</span>, <b key={e.id + 'v'}>{s.latest ? `${s.latest.total} → target ${e.targetScore} (${pct(s.pctOfTarget)})` : 'No mocks'}</b>]; })}
          </div>
        </Card>
      </div>
      <Card title="Goal progression">{d.goals.length ? d.goals.filter((g) => g.status !== 'dropped').map((g) => <div key={g.id} className="topic"><span className="grow">{g.title} <Badge tone="info">{g.level}</Badge></span><Progress value={goalProgress(g, d.goals, d.tasks)} /><span className="mono small w40">{Math.round(goalProgress(g, d.goals, d.tasks))}%</span></div>) : <Empty title="No goals" />}</Card>
    </>
  );
}

export function StudentDashboard({ sid }: PP) {
  const { data, loading } = useLive(async () => ({ d: await loadStudentData(sid), stages: await list<RoadmapStage>('roadmapStages', { studentId: sid }), reviews: await list<MentorReview>('mentorReviews', { studentId: sid }) }), [sid]);
  if (loading && !data) return <Loading />;
  const { d, stages, reviews } = data!;
  const o = studentOverview(d);
  const T = today();
  const todaySessions = d.sessions.filter((s) => s.date === T).sort((a, b) => a.start.localeCompare(b.start));
  const todayTasks = d.tasks.filter((t) => t.date === T && t.period === 'daily' && !['cancelled', 'rescheduled'].includes(t.status));
  const openWeekly = d.tasks.filter((t) => t.period !== 'daily' && t.deadline >= T && !['completed', 'cancelled', 'rescheduled'].includes(t.status));
  const latestReview = reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const stageName = stages.find((s) => s.id === o.currentStageId)?.name || (o.currentStageId === 'Complete' ? 'Complete' : '—');
  const hello = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  return (
    <>
      <PageHeader title={`${hello}, ${(d.profile?.fullName || '').split(' ')[0] || 'there'}`} sub={`${fmtDay(T)} · ${d.profile?.intendedProgramme || ''} ${d.profile?.targetIntake ? '· ' + d.profile.targetIntake : ''}`} />
      <div className="stats">
        <Stat icon="check" label="Today" value={`${o.todayS.completed}/${o.todayS.targets}`} sub="targets completed" tone="success" />
        <Stat icon="clock" label="This week" value={fmtHours(o.week.studyMin)} sub={`${pct(o.week.completionPct)} target completion`} />
        <Stat icon="map" label="Roadmap" value={pct(o.rp.pct)} sub={stageName} tone="teal" />
        <Stat icon="book" label="Exam readiness" value={d.exams.length ? pct(o.examPct) : '—'} sub="latest mock vs target" tone="warning" />
      </div>
      <div className="two-col">
        <Card title="Today's timetable" actions={<Button size="sm" variant="ghost" onClick={() => (location.hash = '#/s/calendar')}>Calendar</Button>}>
          {todaySessions.length ? todaySessions.map((s) => <div key={s.id} className="ag-row"><span className="mono">{s.start}</span><div className="grow"><b>{s.title}</b><div className="muted small">{s.category} · until {s.end}</div></div><StatusBadge s={effectiveSessionStatus(s)} /></div>) : <Empty icon="calendar" title="Nothing scheduled today" action={<Button size="sm" onClick={() => (location.hash = '#/s/calendar')}>Plan your day</Button>} />}
        </Card>
        <Card title="Today's targets" actions={<Button size="sm" variant="ghost" onClick={() => (location.hash = '#/s/planner')}>Planner</Button>}>
          {todayTasks.length ? todayTasks.map((t) => <div key={t.id} className="ag-row"><div className="grow"><b>{t.title}</b>{t.mandatory && <> <Badge tone="danger">Mandatory</Badge></>}<div className="muted small">{t.plannedMinutes} min planned · {t.actualMinutes || 0} actual</div></div><StatusBadge s={effectiveStatus(t)} /></div>) : <Empty icon="target" title="No targets for today" action={<Button size="sm" onClick={() => (location.hash = '#/s/planner')}>Add targets</Button>} />}
          {openWeekly.length > 0 && <><h4 className="mt">Open weekly & monthly targets</h4>{openWeekly.slice(0, 4).map((t) => <div key={t.id} className="topic"><span className="grow">{t.title}{t.mandatory && <> <Badge tone="danger">Mandatory</Badge></>}</span><span className="muted small">due {relDays(t.deadline)}</span></div>)}</>}
        </Card>
      </div>
      <div className="two-col">
        <Card title="Upcoming deadlines">{o.deadlines.length ? o.deadlines.slice(0, 7).map((x, i) => <div key={i} className="topic"><Badge tone={x.kind === 'exam' ? 'primary' : x.kind === 'scholarship' ? 'teal' : x.kind === 'application' ? 'warning' : 'neutral'}>{x.kind}</Badge><span className="grow">{x.label}</span><span className={daysBetween(T, x.date) <= 7 ? 'warn-t small' : 'muted small'}>{fmtDate(x.date)} · {relDays(x.date)}</span></div>) : <Empty title="No upcoming deadlines" />}</Card>
        <Card title="Roadmap & mentor">
          <div className="row gap-m"><Ring value={o.rp.pct} size={80} label="Roadmap" /><div><b>{o.primary?.title || 'No roadmap yet'}</b><div className="muted small">{o.rp.done}/{o.rp.total} milestones · current: {stageName}</div><Button size="sm" className="mt" onClick={() => (location.hash = '#/s/roadmap')}>Open roadmap</Button></div></div>
          <h4 className="mt">Latest mentor feedback</h4>
          {latestReview ? <div className="review"><Icon name="message" size={14} /> {latestReview.comment}<div className="muted small">{fmtDate(latestReview.createdAt)}</div></div> : <p className="muted small">No mentor feedback imported yet.</p>}
        </Card>
      </div>
      <Card title="Last 14 days"><BarChart ariaLabel="Study hours last 14 days" labels={periodStats(d, addDays(T, -13), T).daily.map((x) => fmtDay(x.date).split(' ')[0].replace(',', ''))} series={[{ name: 'Study hours', values: periodStats(d, addDays(T, -13), T).daily.map((x) => +(x.studyMin / 60).toFixed(1)) }]} unit=" h" height={160} /></Card>
      {d.mocks.length === 0 && d.tasks.length === 0 && <Card><Empty icon="info" title="Getting started">1. Complete <a href="#/s/profile">My profile</a> · 2. Pick a <a href="#/s/roadmap">roadmap</a> · 3. Build a <a href="#/s/timetable">timetable</a> · 4. Add <a href="#/s/exams">exams</a>.</Empty></Card>}
      <p className="muted small">Month to date: {fmtHours(sum(d.sessions.filter((s) => s.date >= monthStart(T) && s.date <= T && !NON_STUDY.includes(s.category)).map(sessionActualMin)))} studied.</p>
    </>
  );
}
