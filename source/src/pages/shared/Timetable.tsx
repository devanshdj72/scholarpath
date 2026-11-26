import { useState } from 'react';
import { list, logActivity, remove, save } from '../../lib/repo';
import { createSeries, seriesConflicts, expandRule } from '../../lib/schedule';
import type { Series, Session, TimetableTemplate } from '../../lib/types';
import { addDays, fmtDate, toMin, today } from '../../lib/util';
import { Alert, Button, Card, confirmDialog, DataTable, Empty, FormModal, Loading, Modal, PageHeader, toast, toastError, useLive } from '../../ui/components';
import { catOpts, type PP } from './common';
import { CATEGORIES } from '../../lib/types';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
type Slot = TimetableTemplate['slots'][number];

export function TimetablePage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({ tpls: await list<TimetableTemplate>('timetableTemplates', { studentId: sid }), series: await list<Series>('schedules', { studentId: sid }), sessions: await list<Session>('scheduleSessions', { studentId: sid }) }), [sid]);
  const [editTpl, setEditTpl] = useState<TimetableTemplate | { name: string; slots: Slot[] } | null>(null);
  const [apply, setApply] = useState<TimetableTemplate | null>(null);
  if (loading && !data) return <Loading />;
  const ro = mode === 'admin';
  const { tpls, series, sessions } = data!;
  const removeSeries = async (s: Series) => {
    const future = sessions.filter((x) => x.seriesId === s.id && x.date >= today());
    if (!(await confirmDialog({ title: 'End recurring series?', body: `Removes ${future.length} future occurrence(s) of “${s.title}”. Past sessions stay in your history.`, danger: true, confirmText: 'Remove future' }))) return;
    try { for (const f of future) await remove('scheduleSessions', f.id); await remove('schedules', s.id); toast('Series ended'); } catch (e) { toastError(e); }
  };
  return (
    <>
      <PageHeader title="Timetable" sub="Build your own weekly templates and apply them to any date range. Nothing is fixed — edit any single session in the calendar afterwards."
        actions={!ro && <Button variant="primary" icon="plus" onClick={() => setEditTpl({ name: 'My weekday routine', slots: [{ weekday: 1, start: '07:00', end: '08:30', title: 'Exam practice', category: 'GRE' }] })}>New template</Button>} />
      <Card title="Timetable templates">
        {tpls.length ? <div className="tpl-grid">{tpls.map((t) => (
          <div key={t.id} className="tpl">
            <div className="row"><b className="grow">{t.name}</b>{!ro && <><Button size="sm" variant="ghost" icon="edit" onClick={() => setEditTpl(t)} aria-label="Edit template" /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete template" onClick={async () => { if (await confirmDialog({ title: 'Delete template?', danger: true, confirmText: 'Delete' })) await remove('timetableTemplates', t.id); }} /></>}</div>
            <div className="week-mini">{[1, 2, 3, 4, 5, 6, 0].map((w) => <div key={w}><small>{WD[w]}</small>{t.slots.filter((s) => s.weekday === w).sort((a, b) => a.start.localeCompare(b.start)).map((s, i) => <span key={i} title={`${s.title} ${s.start}–${s.end}`}>{s.start} {s.title}</span>)}</div>)}</div>
            {!ro && <Button size="sm" variant="primary" icon="calendar" onClick={() => setApply(t)}>Apply to dates…</Button>}
          </div>))}</div> : <Empty icon="layers" title="No templates yet">Create a weekly routine (e.g. weekday mornings for exam practice, evenings for SOP) and apply it to the next few weeks.</Empty>}
      </Card>
      <Card title="Recurring series">
        <DataTable rows={series} cols={[
          { key: 'title', label: 'Series' },
          { key: 'rule', label: 'Repeats', render: (s) => s.rule.freq === 'weekly' ? `Weekly: ${(s.rule.weekdays || []).map((w) => WD[w]).join(', ')}` : s.rule.freq === 'interval' ? `Every ${s.rule.interval} days` : s.rule.freq },
          { key: 'time', label: 'Time', render: (s) => `${s.template.start}–${s.template.end}` },
          { key: 'until', label: 'Until', render: (s) => fmtDate(s.rule.until) },
          { key: 'n', label: 'Upcoming', render: (s) => sessions.filter((x) => x.seriesId === s.id && x.date >= today()).length },
        ]} actions={ro ? undefined : (s) => <Button size="sm" variant="ghost" icon="trash" onClick={() => removeSeries(s)}>End</Button>} empty={<Empty icon="repeat" title="No recurring sessions">Create one from the calendar using “Repeat”.</Empty>} />
      </Card>
      {editTpl && <TemplateEditor sid={sid} tpl={editTpl} onClose={() => setEditTpl(null)} />}
      {apply && <FormModal title={`Apply “${apply.name}”`} initial={{ from: today(), until: addDays(today(), 27) }} onClose={() => setApply(null)} submitText="Create sessions"
        fields={[{ key: 'from', label: 'From', type: 'date', required: true }, { key: 'until', label: 'Until', type: 'date', required: true }]}
        extra={<Alert>Each slot becomes a recurring series. You can still move, complete or delete individual sessions.</Alert>}
        onSubmit={async (v) => {
          if (v.until < v.from) throw new Error('End date is before start date.');
          let total = 0, clashes = 0;
          for (const s of apply.slots) {
            const rule = { freq: 'weekly' as const, weekdays: [s.weekday], from: v.from, until: v.until };
            clashes += (await seriesConflicts(sid, s, expandRule(rule))).length;
          }
          if (clashes && !(await confirmDialog({ title: 'Overlaps found', body: `${clashes} new session(s) overlap existing ones. Continue?`, confirmText: 'Continue' }))) return;
          for (const s of apply.slots) {
            const r = await createSeries(sid, { title: s.title, start: s.start, end: s.end, category: s.category, priority: 'medium', reminderMin: 10 } as any, { freq: 'weekly', weekdays: [s.weekday], from: v.from, until: v.until });
            total += r.count;
          }
          await logActivity('Timetable template applied', `${apply.name}: ${total} sessions`, sid);
          toast(`${total} sessions created`);
        }} />}
    </>
  );
}

function TemplateEditor({ sid, tpl, onClose }: { sid: string; tpl: TimetableTemplate | { name: string; slots: Slot[] }; onClose: () => void }) {
  const [name, setName] = useState(tpl.name);
  const [slots, setSlots] = useState<Slot[]>(tpl.slots);
  const up = (i: number, p: Partial<Slot>) => setSlots(slots.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const saveIt = async () => {
    try {
      if (!name.trim()) throw new Error('Name the template.');
      for (const s of slots) { if (!s.title.trim()) throw new Error('Every slot needs a title.'); if (toMin(s.end) <= toMin(s.start)) throw new Error(`“${s.title}”: end must be after start.`); }
      for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i], b = slots[j];
        if (a.weekday === b.weekday && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) throw new Error(`“${a.title}” and “${b.title}” overlap on ${WD[a.weekday]}.`);
      }
      await save('timetableTemplates', { ...('id' in tpl ? { id: tpl.id } : {}), studentId: sid, name, slots });
      toast('Template saved'); onClose();
    } catch (e) { toastError(e); }
  };
  return (
    <Modal title="Timetable template" onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={saveIt}>Save template</Button></>}>
      <label className="field full"><span>Template name</span><input value={name} onChange={(e: any) => setName(e.target.value)} /></label>
      <div className="slots">
        {slots.map((s, i) => (
          <div key={i} className="slot-row">
            <select value={s.weekday} onChange={(e: any) => up(i, { weekday: Number(e.target.value) })} aria-label="Weekday">{WD.map((w, k) => <option key={k} value={k}>{w}</option>)}</select>
            <input type="time" value={s.start} onChange={(e: any) => up(i, { start: e.target.value })} aria-label="Start" />
            <input type="time" value={s.end} onChange={(e: any) => up(i, { end: e.target.value })} aria-label="End" />
            <input value={s.title} placeholder="Title" onChange={(e: any) => up(i, { title: e.target.value })} aria-label="Title" />
            <select value={s.category} onChange={(e: any) => up(i, { category: e.target.value })} aria-label="Category">{catOpts.map((c) => <option key={c.value}>{c.value}</option>)}</select>
            <Button size="sm" variant="ghost" icon="copy" aria-label="Copy to weekdays" title="Copy to Mon–Fri" onClick={() => setSlots([...slots, ...[1, 2, 3, 4, 5].filter((w) => w !== s.weekday).map((w) => ({ ...s, weekday: w }))])} />
            <Button size="sm" variant="ghost" icon="trash" aria-label="Remove slot" onClick={() => setSlots(slots.filter((_, k) => k !== i))} />
          </div>
        ))}
      </div>
      <Button icon="plus" onClick={() => setSlots([...slots, { weekday: 1, start: '18:00', end: '19:00', title: '', category: CATEGORIES[0] }])}>Add slot</Button>
    </Modal>
  );
}
