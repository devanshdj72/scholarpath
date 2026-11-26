import { useState } from 'react';
import { effectiveStatus, periodStats, taskCredit } from '../../lib/analytics';
import { logActivity, remove, save } from '../../lib/repo';
import { TASK_STATUSES, type Task, type TaskPeriod } from '../../lib/types';
import { addDays, addMonths, fmtDate, fmtDay, monthEnd, monthStart, today, weekStart } from '../../lib/util';
import { list } from '../../lib/repo';
import { Alert, Button, Card, confirmDialog, DataTable, FormModal, Loading, PageHeader, Progress, promptDialog, Stat, StatusBadge, Tabs, toast, toastError, useLive, type FieldDef, label } from '../../ui/components';
import { catOpts, MentorTag, PriorityBadge, prioOpts, relations, type PP } from './common';

function periodRange(period: TaskPeriod, d: string): [string, string] {
  if (period === 'daily') return [d, d];
  if (period === 'weekly') { const s = weekStart(d); return [s, addDays(s, 6)]; }
  if (period === 'monthly') return [monthStart(d), monthEnd(d)];
  return [d.slice(0, 4) + '-01-01', d.slice(0, 4) + '-12-31'];
}

export function PlannerPage({ sid, mode }: PP) {
  const [period, setPeriod] = useState<TaskPeriod>('daily');
  const [date, setDate] = useState(today());
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const { data, loading } = useLive(async () => ({ tasks: await list<Task>('tasks', { studentId: sid }), rel: await relations(sid) }), [sid]);
  if (loading && !data) return <Loading />;
  const { tasks, rel } = data!;
  const [from, to] = periodRange(period, date);
  const rows = tasks.filter((t) => t.period === period && t.date >= from && t.date <= to);
  const counted = rows.filter((t) => !['cancelled', 'rescheduled'].includes(t.status));
  const planned = counted.reduce((a, t) => a + (t.plannedMinutes || 0), 0);
  const actual = counted.reduce((a, t) => a + (t.actualMinutes || 0), 0);
  const credit = counted.length ? (counted.reduce((a, t) => a + taskCredit(t), 0) / counted.length) * 100 : 0;
  const st = period === 'daily' ? periodStats({ tasks, sessions: [] }, from, to) : null;
  const shift = (n: number) => setDate(period === 'daily' ? addDays(date, n) : period === 'weekly' ? addDays(date, 7 * n) : period === 'monthly' ? addMonths(date, n) : addMonths(date, 12 * n));
  const fields: FieldDef[] = [
    { key: 'title', label: 'Target', required: true, full: true },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'category', label: 'Category', type: 'select', options: catOpts, required: true },
    { key: 'priority', label: 'Priority', type: 'select', options: prioOpts, required: true },
    { key: 'period', label: 'Type', type: 'select', options: ['daily', 'weekly', 'monthly', 'yearly'], required: true },
    { key: 'date', label: 'For (day / week / month start)', type: 'date', required: true },
    { key: 'deadline', label: 'Deadline', type: 'date', required: true },
    { key: 'plannedMinutes', label: 'Estimated duration (min)', type: 'number', min: 0, max: 100000, required: true },
    { key: 'actualMinutes', label: 'Actual time spent (min)', type: 'number', min: 0, max: 100000 },
    { key: 'status', label: 'Status', type: 'select', options: TASK_STATUSES.map((s) => ({ value: s, label: label(s) })), required: true },
    { key: 'completionPct', label: 'Completion % (for partial)', type: 'number', min: 0, max: 100, show: (v) => v.status === 'partial' },
    { key: 'goalId', label: 'Related goal', type: 'select', options: rel.goalOpts },
    { key: 'milestoneId', label: 'Related roadmap stage / milestone', type: 'select', options: rel.msOpts },
    { key: 'evidence', label: 'Completion evidence', placeholder: 'Link, score, file name…', full: true },
    { key: 'notes', label: 'Notes', type: 'textarea' },
    ...(mode === 'admin' ? [{ key: 'mandatory', label: 'Mandatory — student cannot remove it', type: 'checkbox' as const }] : []),
  ];
  const submit = async (v: Record<string, any>) => {
    if (v.deadline < v.date) throw new Error('Deadline is before the start date.');
    await save('tasks', { ...v, studentId: sid, plannedMinutes: Number(v.plannedMinutes) || 0, actualMinutes: Number(v.actualMinutes) || 0, completionPct: v.completionPct === '' ? undefined : v.completionPct });
    await logActivity(v.id ? 'Target updated' : mode === 'admin' ? 'Target assigned' : 'Target created', v.title, sid);
    toast('Target saved');
  };
  const quick = async (t: Task, status: Task['status']) => {
    try {
      let actualMinutes = t.actualMinutes;
      if (status === 'completed' && !actualMinutes) {
        const v = await promptDialog({ title: 'Actual time spent', input: { label: 'Minutes', type: 'number', placeholder: String(t.plannedMinutes) } });
        if (v === null) return; actualMinutes = Number(v || t.plannedMinutes) || 0;
      }
      await save('tasks', { id: t.id, status, actualMinutes }); await logActivity(`Target ${status}`, t.title, sid);
    } catch (e) { toastError(e); }
  };
  const reschedule = async (t: Task) => {
    const d = await promptDialog({ title: 'Reschedule target', body: 'The original stays in history as “rescheduled”; a copy is created on the new date.', input: { label: 'New date', type: 'date' } });
    if (!d) return;
    try {
      await save('tasks', { id: t.id, status: 'rescheduled' });
      const { id: _i, createdAt: _c, updatedAt: _u, createdBy: _b, createdByRole: _r, ...rest } = t;
      await save('tasks', { ...rest, date: d, deadline: d > t.deadline ? d : t.deadline, status: 'pending', actualMinutes: 0, notes: `${t.notes || ''}\nRescheduled from ${t.date}`.trim() });
      toast('Rescheduled');
    } catch (e) { toastError(e); }
  };
  const del = async (t: Task) => { if (await confirmDialog({ title: 'Delete target?', body: t.title, danger: true, confirmText: 'Delete' })) { try { await remove('tasks', t.id); toast('Deleted'); } catch (e) { toastError(e); } } };
  const diff = planned - actual;
  return (
    <>
      <PageHeader title={mode === 'admin' ? 'Targets' : 'Daily planner'} sub="Daily, weekly, monthly and yearly targets with planned vs actual time."
        actions={<Button variant="primary" icon="plus" onClick={() => setEdit({ period, date: from, deadline: to, priority: 'medium', category: 'Academic learning', status: 'pending', plannedMinutes: 60, actualMinutes: 0, mandatory: mode === 'admin' })} data-testid="new-target">{mode === 'admin' ? 'Assign target' : 'New target'}</Button>} />
      <Tabs tabs={[{ id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' }, { id: 'monthly', label: 'Monthly' }, { id: 'yearly', label: 'Yearly' }]} value={period} onChange={(p) => setPeriod(p as TaskPeriod)} />
      <div className="row gap-s mb wrap">
        <Button variant="ghost" icon="chevL" onClick={() => shift(-1)} aria-label="Previous" />
        <b>{period === 'daily' ? fmtDay(from) : `${fmtDate(from)} – ${fmtDate(to)}`}</b>
        <Button variant="ghost" icon="chevR" onClick={() => shift(1)} aria-label="Next" />
        <Button size="sm" onClick={() => setDate(today())}>Today</Button>
        <input type="date" value={date} onChange={(e: any) => e.target.value && setDate(e.target.value)} aria-label="Pick date" />
      </div>
      <div className="stats">
        <Stat icon="target" label="Targets" value={counted.length} sub={st ? `${st.completed} done · ${st.partial} partial · ${st.missed} missed` : `${counted.filter((t) => t.status === 'completed').length} completed`} />
        <Stat icon="clock" label="Planned" value={`${planned} min`} tone="teal" />
        <Stat icon="activity" label="Actual" value={`${actual} min`} sub={planned ? `Difference: ${Math.abs(diff)} min ${diff >= 0 ? 'under' : 'over'}` : undefined} tone="warning" />
        <Stat icon="check" label="Completion" value={`${planned ? ((Math.min(actual, planned) / planned) * 100).toFixed(1) : '0'}% time · ${Math.round(credit)}% targets`} title="Time completion = actual ÷ planned (capped). Target completion credits partial targets by their %." tone="success" />
      </div>
      {rows.some((t) => effectiveStatus(t) === 'missed' && t.status !== 'missed') && <Alert tone="warning">Targets still pending after their deadline are counted as <b>missed</b>. Mark them completed, partial or reschedule them.</Alert>}
      <Card>
        <DataTable rows={rows} search={(t) => t.title + ' ' + t.category}
          filters={[{ key: 'st', label: 'Status', options: TASK_STATUSES.map((s) => ({ value: s, label: label(s) })), test: (t, v) => effectiveStatus(t) === v },
            { key: 'cat', label: 'Category', options: [...new Set(rows.map((r) => r.category))].map((c) => ({ value: c, label: c })), test: (t, v) => t.category === v }]}
          cols={[
            { key: 'title', label: 'Target', render: (t) => <div><div className="row gap-xs wrap"><b>{t.title}</b><MentorTag r={t} /></div><div className="muted small">{t.category}{t.evidence ? ` · Evidence: ${t.evidence}` : ''}</div></div> },
            { key: 'priority', label: 'Priority', render: (t) => <PriorityBadge p={t.priority} />, sort: (t) => ['low', 'medium', 'high', 'critical'].indexOf(t.priority), hideSm: true },
            { key: 'plan', label: 'Planned → actual', render: (t) => <div className="pa"><span className="mono">{t.plannedMinutes}→{t.actualMinutes || 0}m</span><Progress value={t.plannedMinutes ? (t.actualMinutes / t.plannedMinutes) * 100 : 0} /></div>, sort: (t) => t.actualMinutes },
            { key: 'deadline', label: 'Deadline', render: (t) => fmtDate(t.deadline), hideSm: true },
            { key: 'status', label: 'Status', render: (t) => <StatusBadge s={effectiveStatus(t)} />, sort: (t) => effectiveStatus(t) },
          ]}
          actions={(t) => <>
            {mode === 'student' && !['completed', 'cancelled', 'rescheduled'].includes(t.status) && <Button size="sm" variant="success" icon="check" onClick={() => quick(t, 'completed')} aria-label="Mark completed" title="Mark completed" />}
            {mode === 'student' && t.status === 'pending' && <Button size="sm" variant="ghost" onClick={() => quick(t, 'in_progress')}>Start</Button>}
            {!['completed', 'cancelled', 'rescheduled'].includes(t.status) && <Button size="sm" variant="ghost" icon="repeat" onClick={() => reschedule(t)} aria-label="Reschedule" title="Reschedule" />}
            <Button size="sm" variant="ghost" icon="edit" onClick={() => setEdit(t)} aria-label="Edit" />
            <Button size="sm" variant="ghost" icon="trash" onClick={() => del(t)} aria-label="Delete" />
          </>}
          empty={<div className="empty"><h4>No {period} targets</h4><p className="muted">Add targets for this {period === 'daily' ? 'day' : period.replace('ly', '')}.</p></div>} />
      </Card>
      {edit && <FormModal title={edit.id ? 'Edit target' : 'New target'} fields={fields} initial={edit} onSubmit={submit} onClose={() => setEdit(null)} wide />}
    </>
  );
}
