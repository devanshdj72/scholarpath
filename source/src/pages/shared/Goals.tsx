import { useState } from 'react';
import { goalProgress } from '../../lib/analytics';
import { list, logActivity, remove, save } from '../../lib/repo';
import { GOAL_LEVELS, type Goal, type Task } from '../../lib/types';
import { fmtDate, relDays, today } from '../../lib/util';
import { Badge, Button, Card, confirmDialog, Empty, FormModal, Loading, PageHeader, Progress, Seg, StatusBadge, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { Icon } from '../../ui/icons';
import { MentorTag, PriorityBadge, prioOpts, type PP } from './common';

export function GoalsPage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({ goals: await list<Goal>('goals', { studentId: sid }), tasks: await list<Task>('tasks', { studentId: sid }) }), [sid]);
  const [edit, setEdit] = useState<Partial<Goal> | null>(null);
  const [view, setView] = useState<'tree' | 'chain'>('tree');
  const [level, setLevel] = useState('');
  if (loading && !data) return <Loading />;
  const goals = data!.goals; const tasks = data!.tasks;
  const fields: FieldDef[] = [
    { key: 'title', label: 'Goal', required: true, full: true },
    { key: 'level', label: 'Level', type: 'select', options: GOAL_LEVELS, required: true },
    { key: 'priority', label: 'Priority', type: 'select', options: prioOpts, required: true },
    { key: 'specific', label: 'Specific outcome', type: 'textarea', required: true, help: 'S — what exactly will be achieved?' },
    { key: 'measurement', label: 'Measurement', required: true, help: 'M — how will progress be measured?' },
    { key: 'successCriteria', label: 'Success criteria', help: 'A/R — what makes it achieved and relevant?' },
    { key: 'startDate', label: 'Start date', type: 'date', required: true },
    { key: 'deadline', label: 'Deadline', type: 'date', required: true, help: 'T — time-bound' },
    { key: 'parentId', label: 'Subgoal of', type: 'select', options: goals.filter((g) => g.id !== edit?.id).map((g) => ({ value: g.id, label: g.title })) },
    { key: 'dependsOn', label: 'Depends on (prerequisites)', type: 'multiselect', options: goals.filter((g) => g.id !== edit?.id).map((g) => ({ value: g.id, label: g.title })), full: true },
    { key: 'manualProgress', label: 'Manual progress % (leave empty to calculate from subgoals & linked targets)', type: 'number', min: 0, max: 100 },
    { key: 'status', label: 'Status', type: 'select', options: ['active', 'achieved', 'dropped'], required: true },
    ...(mode === 'admin' ? [{ key: 'mandatory', label: 'Mandatory (student cannot remove)', type: 'checkbox' as const }] : []),
  ];
  const submit = async (v: Record<string, any>) => {
    if (v.deadline < v.startDate) throw new Error('Deadline is before the start date.');
    const cycle = (id: string, seen: Set<string>): boolean => { if (seen.has(id)) return true; seen.add(id); const g = id === v.id ? v : goals.find((x) => x.id === id); return (g?.dependsOn || []).some((d: string) => cycle(d, new Set(seen))); };
    if (v.id && cycle(v.id, new Set())) throw new Error('These dependencies would create a cycle.');
    await save('goals', { ...v, studentId: sid, dependsOn: v.dependsOn || [], manualProgress: v.manualProgress === '' || v.manualProgress == null ? null : Number(v.manualProgress), parentId: v.parentId || null });
    await logActivity(v.id ? 'Goal updated' : 'Goal created', v.title, sid); toast('Goal saved');
  };
  const del = async (g: Goal) => { if (await confirmDialog({ title: 'Delete goal?', body: `“${g.title}” will be removed. Subgoals stay.`, danger: true, confirmText: 'Delete' })) { try { await remove('goals', g.id); toast('Goal deleted'); } catch (e) { toastError(e); } } };
  const filtered = goals.filter((g) => !level || g.level === level);
  const roots = filtered.filter((g) => !g.parentId || !filtered.some((x) => x.id === g.parentId));
  const Row = ({ g, depth }: { g: Goal; depth: number }) => {
    const p = goalProgress(g, goals, tasks);
    const blockers = g.dependsOn.map((d) => goals.find((x) => x.id === d)).filter((x) => x && goalProgress(x, goals, tasks) < 100) as Goal[];
    const kids = filtered.filter((x) => x.parentId === g.id);
    return <>
      <div className="goal-row" style={{ paddingLeft: 12 + depth * 22 }}>
        <div className="goal-main">
          <div className="row gap-s wrap"><b>{g.title}</b><Badge tone="info">{g.level}</Badge><PriorityBadge p={g.priority} /><StatusBadge s={g.status} /><MentorTag r={g} /></div>
          <div className="muted small">{g.specific} · <b>Measure:</b> {g.measurement} · Due {fmtDate(g.deadline)} ({relDays(g.deadline)})</div>
          {blockers.length > 0 && <div className="small warn-t"><Icon name="lock" size={12} /> Waiting on: {blockers.map((b) => b.title).join(', ')}</div>}
        </div>
        <div className="goal-p"><Progress value={p} /><span className="mono small">{Math.round(p)}%</span></div>
        <div className="row gap-xs"><Button size="sm" variant="ghost" icon="edit" aria-label="Edit goal" onClick={() => setEdit(g)} /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete goal" onClick={() => del(g)} /></div>
      </div>
      {kids.map((k) => <Row key={k.id} g={k} depth={depth + 1} />)}
    </>;
  };
  // dependency chains: start from goals that nothing depends on… walk prerequisites
  const chains = goals.filter((g) => g.dependsOn.length && !goals.some((x) => x.dependsOn.includes(g.id))).map((end) => {
    const chain: Goal[] = []; let cur: Goal | undefined = end; const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) { seen.add(cur.id); chain.unshift(cur); cur = goals.find((x) => x.id === cur!.dependsOn[0]); }
    return chain;
  });
  return (
    <>
      <PageHeader title="Goals" sub="SMART goals from lifetime to weekly, with subgoals and dependencies. Progress is calculated from subgoals and linked targets."
        actions={<><Seg options={[{ id: 'tree', label: 'Hierarchy' }, { id: 'chain', label: 'Dependencies' }]} value={view} onChange={setView} />
          <Button variant="primary" icon="plus" onClick={() => setEdit({ level: 'monthly', priority: 'medium', status: 'active', startDate: today(), deadline: today(), dependsOn: [], mandatory: mode === 'admin' })}>{mode === 'admin' ? 'Assign goal' : 'New goal'}</Button></>} />
      {view === 'tree' ? (
        <Card actions={<select value={level} onChange={(e: any) => setLevel(e.target.value)} aria-label="Filter by level"><option value="">All levels</option>{GOAL_LEVELS.map((l) => <option key={l}>{l}</option>)}</select>}>
          {roots.length ? roots.map((g) => <Row key={g.id} g={g} depth={0} />) : <Empty icon="target" title="No goals yet" action={<Button variant="primary" icon="plus" onClick={() => setEdit({ level: 'monthly', priority: 'medium', status: 'active', startDate: today(), deadline: today(), dependsOn: [] })}>Create your first goal</Button>}>Start with a career goal, then break it into quarterly and monthly goals.</Empty>}
        </Card>
      ) : (
        <Card title="Dependency chains" sub="Each step unlocks the next.">
          {chains.length ? chains.map((c, i) => <div key={i} className="chain">{c.map((g, k) => { const p = goalProgress(g, goals, tasks); return <span key={g.id} className="row gap-xs"><span className={`chain-n ${p >= 100 ? 'done' : ''}`}>{g.title}<small>{Math.round(p)}%</small></span>{k < c.length - 1 && <Icon name="chevR" size={16} />}</span>; })}</div>)
            : <Empty icon="git" title="No dependencies yet">Edit a goal and set “Depends on” to build a chain such as Mathematics foundation → Quantitative aptitude → Mock tests → Target score.</Empty>}
        </Card>
      )}
      {edit && <FormModal title={edit.id ? 'Edit goal' : mode === 'admin' ? 'Assign goal to student' : 'New goal'} fields={fields} initial={edit} onSubmit={submit} onClose={() => setEdit(null)} wide />}
    </>
  );
}
