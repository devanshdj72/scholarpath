import { useState } from 'react';
import { effectiveSessionStatus, sessionActualMin, sessionPlannedMin } from '../../lib/analytics';
import { list, logActivity, remove, save } from '../../lib/repo';
import { createSeries, expandRule, overlaps, seriesConflicts } from '../../lib/schedule';
import type { Session } from '../../lib/types';
import { addDays, addMonths, cls, fmtDate, fmtDay, fromMin, monthStart, parseYmd, rangeDays, toMin, today, weekStart } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, Empty, FormModal, Loading, PageHeader, Seg, StatusBadge, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { catOpts, prioOpts, relations, type PP } from './common';

const DAY_START = 5 * 60, DAY_END = 24 * 60, HOUR_PX = 44;
const CAT_COLOR: Record<string, string> = { GMAT: '#7C83FF', GRE: '#7C83FF', IELTS: '#38BDF8', TOEFL: '#38BDF8', PTE: '#38BDF8', Mathematics: '#A78BFA', Research: '#27C5A8', Reading: '#F59E0B', SOP: '#EF6F9A', CV: '#EF6F9A', LOR: '#EF6F9A', Exercise: '#22C55E', Break: '#64748B' };
const colorOf = (c: string) => CAT_COLOR[c] || '#8B93B8';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type View = 'day' | 'week' | 'month' | 'agenda' | 'range';

export function CalendarPage({ sid, mode }: PP) {
  const [view, setView] = useState<View>(() => (window.innerWidth < 760 ? 'day' : 'week'));
  const [date, setDate] = useState(today());
  const [range, setRange] = useState({ from: today(), to: addDays(today(), 13) });
  const [edit, setEdit] = useState<Partial<Session> & { repeat?: string } | null>(null);
  const { data, loading } = useLive(async () => ({ sessions: await list<Session>('scheduleSessions', { studentId: sid }), rel: await relations(sid) }), [sid]);
  if (loading && !data) return <Loading />;
  const { sessions, rel } = data!;
  const ro = mode === 'admin';
  const days = view === 'day' ? [date] : view === 'week' ? rangeDays(weekStart(date), addDays(weekStart(date), 6)) : [];
  const shift = (n: number) => setDate(view === 'day' ? addDays(date, n) : view === 'week' ? addDays(date, 7 * n) : addMonths(date, n));

  const fields: FieldDef[] = [
    { key: 'title', label: 'Title', required: true, full: true },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'date', label: 'Date', type: 'date', required: true },
    { key: 'category', label: 'Category', type: 'select', options: catOpts, required: true },
    { key: 'start', label: 'Start time', type: 'time', required: true },
    { key: 'end', label: 'End time', type: 'time', required: true },
    { key: 'priority', label: 'Priority', type: 'select', options: prioOpts, required: true },
    { key: 'reminderMin', label: 'Reminder (minutes before)', type: 'number', min: 0, max: 1440 },
    { key: 'goalId', label: 'Related goal', type: 'select', options: rel.goalOpts },
    { key: 'milestoneId', label: 'Related roadmap stage / milestone', type: 'select', options: rel.msOpts },
    ...(edit?.id ? [
      { key: 'status', label: 'Completion status', type: 'select' as const, options: ['planned', 'completed', 'partial', 'missed', 'cancelled'], required: true },
      { key: 'actualStart', label: 'Actual start', type: 'time' as const },
      { key: 'actualEnd', label: 'Actual end', type: 'time' as const },
      { key: 'completionPct', label: 'Completion %', type: 'number' as const, min: 0, max: 100, show: (v: any) => v.status === 'partial' },
      { key: 'notes', label: 'Session notes', type: 'textarea' as const },
    ] : [
      { key: 'repeat', label: 'Repeat', type: 'select' as const, options: [{ value: 'none', label: 'Does not repeat' }, { value: 'daily', label: 'Every day' }, { value: 'weekly', label: 'Weekly on chosen days' }, { value: 'interval', label: 'Every N days' }, { value: 'monthly', label: 'Monthly (same date)' }], required: true },
      { key: 'weekdays', label: 'Days', type: 'multiselect' as const, options: WEEKDAYS.map((w, i) => ({ value: String(i), label: w })), show: (v: any) => v.repeat === 'weekly' },
      { key: 'interval', label: 'Every N days', type: 'number' as const, min: 1, max: 60, show: (v: any) => v.repeat === 'interval' },
      { key: 'until', label: 'Repeat until', type: 'date' as const, show: (v: any) => v.repeat && v.repeat !== 'none' },
    ]),
  ];

  const submit = async (v: Record<string, any>) => {
    if (toMin(v.end) <= toMin(v.start)) throw new Error('End time must be after start time.');
    const { repeat, weekdays, interval, until, ...s } = v;
    const tpl = { title: s.title, description: s.description, start: s.start, end: s.end, category: s.category, priority: s.priority, goalId: s.goalId || null, milestoneId: s.milestoneId || null, reminderMin: s.reminderMin === '' || s.reminderMin == null ? null : Number(s.reminderMin) };
    if (!s.id && repeat && repeat !== 'none') {
      if (!until) throw new Error('Choose an end date for the repetition.');
      const rule = { freq: repeat, interval: Number(interval) || 1, weekdays: (weekdays || []).map(Number), from: s.date, until };
      const dates = expandRule(rule);
      if (!dates.length) throw new Error('This rule creates no sessions — check the days and end date.');
      const clash = await seriesConflicts(sid, tpl, dates);
      if (clash.length && !(await confirmDialog({ title: 'Overlapping sessions', body: `${clash.length} of ${dates.length} occurrences overlap existing sessions (first: ${fmtDate(clash[0])}). Create anyway?`, confirmText: 'Create anyway' }))) return;
      const r = await createSeries(sid, tpl as any, rule as any);
      await logActivity('Recurring session created', `${s.title} ×${r.count}`, sid);
      toast(`${r.count} sessions created`); return;
    }
    const clash = overlaps({ id: s.id || '', date: s.date, start: s.start, end: s.end }, sessions);
    if (clash.length && !(await confirmDialog({ title: 'Time conflict', body: `Overlaps with: ${clash.map((c) => `${c.title} (${c.start}–${c.end})`).join(', ')}. Save anyway?`, confirmText: 'Save anyway' }))) return;
    await save('scheduleSessions', { ...s, ...tpl, studentId: sid, status: s.status || 'planned', completionPct: s.completionPct === '' ? undefined : s.completionPct });
    await logActivity(s.id ? 'Session updated' : 'Session created', s.title, sid);
    toast('Session saved');
  };

  const move = async (id: string, newDate: string, newStartMin: number) => {
    const s = sessions.find((x) => x.id === id); if (!s) return;
    const dur = toMin(s.end) - toMin(s.start);
    const start = Math.max(0, Math.min(DAY_END - dur, Math.round(newStartMin / 15) * 15));
    const moved = { ...s, date: newDate, start: fromMin(start), end: fromMin(start + dur) };
    const clash = overlaps(moved, sessions);
    if (clash.length && !(await confirmDialog({ title: 'Time conflict', body: `Moving here overlaps ${clash.map((c) => c.title).join(', ')}. Move anyway?`, confirmText: 'Move' }))) return;
    try { await save('scheduleSessions', { id, date: moved.date, start: moved.start, end: moved.end }); toast(`Moved to ${fmtDay(newDate)} ${moved.start}`); } catch (e) { toastError(e); }
  };
  const quickDone = async (s: Session) => { try { await save('scheduleSessions', { id: s.id, status: 'completed', actualStart: s.actualStart || s.start, actualEnd: s.actualEnd || s.end }); toast('Marked completed'); } catch (e) { toastError(e); } };
  const del = async (s: Session) => {
    const series = s.seriesId ? sessions.filter((x) => x.seriesId === s.seriesId && x.date >= s.date) : [];
    if (series.length > 1) {
      const all = await confirmDialog({ title: 'Delete recurring session', body: `Delete this and ${series.length - 1} future occurrence(s)? Choose Cancel to delete only this one.`, confirmText: 'Delete all future', danger: true });
      try { for (const x of all ? series : [s]) await remove('scheduleSessions', x.id); toast('Deleted'); } catch (e) { toastError(e); }
      return;
    }
    if (await confirmDialog({ title: 'Delete session?', body: s.title, danger: true, confirmText: 'Delete' })) { try { await remove('scheduleSessions', s.id); toast('Deleted'); } catch (e) { toastError(e); } }
  };

  const Block = ({ s }: { s: Session }) => {
    const st = effectiveSessionStatus(s);
    const top = ((toMin(s.start) - DAY_START) / 60) * HOUR_PX; const h = Math.max(18, (sessionPlannedMin(s) / 60) * HOUR_PX - 2);
    const conflict = overlaps(s, sessions).length > 0;
    return (
      <div className={cls('ev', `ev-${st}`, conflict && 'ev-conflict')} style={{ top, height: h, borderLeftColor: colorOf(s.category) }} draggable={!ro}
        onDragStart={(e: any) => { e.dataTransfer.setData('text/plain', s.id); e.dataTransfer.setData('offset', String(e.nativeEvent.offsetY)); }}
        onClick={(e: any) => { e.stopPropagation(); setEdit(s); }} title={`${s.title} ${s.start}–${s.end} · ${st}${conflict ? ' · overlaps another session' : ''}`} tabIndex={0} onKeyDown={(e: any) => e.key === 'Enter' && setEdit(s)}>
        <b>{s.title}</b><span>{s.start}–{s.end}{st !== 'planned' ? ` · ${st}` : ''}</span>
      </div>
    );
  };

  const Grid = () => (
    <div className="cal-grid" style={{ ['--cols' as any]: days.length }}>
      <div className="cal-head"><div />{days.map((d) => <div key={d} className={cls('cal-dh', d === today() && 'today')}>{fmtDay(d)}</div>)}</div>
      <div className="cal-body">
        <div className="cal-times">{Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => <div key={i} style={{ height: HOUR_PX }}>{String(5 + i).padStart(2, '0')}:00</div>)}</div>
        {days.map((d) => (
          <div key={d} className={cls('cal-col', d === today() && 'today')} style={{ height: ((DAY_END - DAY_START) / 60) * HOUR_PX }}
            onDragOver={(e: any) => !ro && e.preventDefault()}
            onDrop={(e: any) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); const off = Number(e.dataTransfer.getData('offset') || 0); const rect = e.currentTarget.getBoundingClientRect(); move(id, d, DAY_START + ((e.clientY - rect.top - off) / HOUR_PX) * 60); }}
            onDoubleClick={(e: any) => { if (ro) return; const rect = e.currentTarget.getBoundingClientRect(); const m = Math.floor((DAY_START + ((e.clientY - rect.top) / HOUR_PX) * 60) / 30) * 30; setEdit({ date: d, start: fromMin(m), end: fromMin(m + 60), category: 'Academic learning', priority: 'medium', repeat: 'none', reminderMin: 10 }); }}>
            {d === today() && <div className="now-line" style={{ top: ((new Date().getHours() * 60 + new Date().getMinutes() - DAY_START) / 60) * HOUR_PX }} />}
            {sessions.filter((s) => s.date === d).map((s) => <Block key={s.id} s={s} />)}
          </div>
        ))}
      </div>
    </div>
  );

  const Month = () => {
    const first = weekStart(monthStart(date));
    const cells = rangeDays(first, addDays(first, 41));
    return <div className="month">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w} className="m-h">{w}</div>)}
      {cells.map((d) => { const ss = sessions.filter((s) => s.date === d).sort((a, b) => a.start.localeCompare(b.start)); const done = ss.filter((s) => ['completed', 'partial'].includes(s.status)).length;
        return <button key={d} className={cls('m-c', d.slice(0, 7) !== date.slice(0, 7) && 'dim', d === today() && 'today')} onClick={() => { setDate(d); setView('day'); }}>
          <span className="m-d">{parseYmd(d).getDate()}</span>
          {ss.slice(0, 3).map((s) => <span key={s.id} className="m-e" style={{ borderLeftColor: colorOf(s.category) }}>{s.start} {s.title}</span>)}
          {ss.length > 3 && <span className="muted small">+{ss.length - 3} more</span>}
          {ss.length > 0 && d <= today() && <span className="m-done">{done}/{ss.length}</span>}
        </button>; })}
    </div>;
  };

  const Agenda = ({ from, to }: { from: string; to: string }) => {
    const ds = rangeDays(from, to).filter((d) => sessions.some((s) => s.date === d));
    if (!ds.length) return <Empty icon="calendar" title="No sessions in this range" />;
    return <div className="agenda">{ds.map((d) => <div key={d} className="ag-day"><h4>{fmtDay(d)}{d === today() && <Badge tone="primary">Today</Badge>}</h4>
      {sessions.filter((s) => s.date === d).sort((a, b) => a.start.localeCompare(b.start)).map((s) => { const st = effectiveSessionStatus(s); return (
        <div key={s.id} className="ag-row" style={{ borderLeftColor: colorOf(s.category) }}>
          <span className="mono">{s.start}–{s.end}</span><div className="grow"><b>{s.title}</b><div className="muted small">{s.category}{s.seriesId ? ' · recurring' : ''}{st !== 'planned' && sessionActualMin(s) ? ` · ${Math.round(sessionActualMin(s))} min actual` : ''}</div></div>
          <StatusBadge s={st} />
          {!ro && st === 'planned' && <Button size="sm" variant="success" icon="check" onClick={() => quickDone(s)} aria-label="Mark done" />}
          {!ro && <Button size="sm" variant="ghost" icon="edit" onClick={() => setEdit(s)} aria-label="Edit" />}
          {!ro && <Button size="sm" variant="ghost" icon="trash" onClick={() => del(s)} aria-label="Delete" />}
        </div>); })}</div>)}</div>;
  };

  return (
    <>
      <PageHeader title="Calendar" sub={ro ? 'Student timetable (read-only).' : 'Drag sessions to reschedule · double-click an empty slot to add · click a session to log actual time.'}
        actions={<>{!ro && <Button variant="primary" icon="plus" onClick={() => setEdit({ date, start: '09:00', end: '10:00', category: 'Academic learning', priority: 'medium', repeat: 'none', reminderMin: 10 })} data-testid="new-session">New session</Button>}</>} />
      <div className="row gap-s wrap mb">
        <Seg options={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'agenda', label: 'Agenda' }, { id: 'range', label: 'Range' }]} value={view} onChange={setView} />
        {view !== 'range' && view !== 'agenda' && <><Button variant="ghost" icon="chevL" onClick={() => shift(-1)} aria-label="Previous" /><Button size="sm" onClick={() => setDate(today())}>Today</Button><Button variant="ghost" icon="chevR" onClick={() => shift(1)} aria-label="Next" />
          <b>{view === 'month' ? parseYmd(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : view === 'week' ? `${fmtDate(days[0])} – ${fmtDate(days[6])}` : fmtDay(date)}</b></>}
        {view === 'range' && <><input type="date" value={range.from} onChange={(e: any) => setRange({ ...range, from: e.target.value })} aria-label="From" /><span>to</span><input type="date" value={range.to} onChange={(e: any) => setRange({ ...range, to: e.target.value })} aria-label="To" /></>}
      </div>
      {sessions.some((s) => overlaps(s, sessions).length && s.date >= today()) && view !== 'month' && <Alert tone="warning">Some upcoming sessions overlap (shown with a red outline).</Alert>}
      <Card className="cal-card">
        {(view === 'day' || view === 'week') && <Grid />}
        {view === 'month' && <Month />}
        {view === 'agenda' && <Agenda from={today()} to={addDays(today(), 13)} />}
        {view === 'range' && (range.from <= range.to ? <Agenda from={range.from} to={range.to} /> : <Alert tone="danger">Start date is after end date.</Alert>)}
      </Card>
      {edit && (ro ? <SessionView s={edit as Session} onClose={() => setEdit(null)} /> :
        <FormModal title={edit.id ? 'Session' : 'New session'} fields={fields} initial={edit} onSubmit={submit} onClose={() => setEdit(null)} wide
          extra={edit.id ? <div className="row gap-s mb wrap">{edit.seriesId && <Badge tone="info">Part of a recurring series</Badge>}<Button size="sm" variant="danger" icon="trash" onClick={() => { del(edit as Session); setEdit(null); }}>Delete</Button></div> : undefined} />)}
    </>
  );
}

function SessionView({ s, onClose }: { s: Session; onClose: () => void }) {
  return <FormModal title={s.title} fields={[]} initial={{}} onSubmit={() => undefined} onClose={onClose} submitText="Close"
    extra={<div className="kv"><span>Date</span><b>{fmtDay(s.date)}</b><span>Planned</span><b>{s.start}–{s.end}</b><span>Actual</span><b>{s.actualStart ? `${s.actualStart}–${s.actualEnd}` : '—'}</b><span>Status</span><b><StatusBadge s={effectiveSessionStatus(s)} /></b><span>Category</span><b>{s.category}</b><span>Notes</span><b>{s.notes || '—'}</b></div>} />;
}
