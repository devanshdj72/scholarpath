import { useEffect, useRef, useState } from 'react';
import { getSession } from '../../lib/auth';
import { list, logActivity, remove, save } from '../../lib/repo';
import { blockedBy, createRoadmap, roadmapProgress, verificationOf, VERIFICATION_LABEL, type Verification } from '../../lib/roadmap';
import type { Evidence, MentorReview, Milestone, MilestoneStatus, Roadmap, RoadmapStage, RoadmapTemplate } from '../../lib/types';
import { addDays, cls, fmtDate, relDays, today } from '../../lib/util';
import { Alert, Badge, Button, Card, confirmDialog, Empty, FormModal, Loading, Modal, PageHeader, Progress, promptDialog, Seg, StatusBadge, toast, toastError, useLive, type FieldDef } from '../../ui/components';
import { Ring } from '../../ui/charts';
import { Icon } from '../../ui/icons';
import { PriorityBadge, prioOpts, type PP } from './common';

const STATUS: MilestoneStatus[] = ['not_started', 'in_progress', 'submitted', 'completed', 'blocked'];
export const SOURCE_LABEL: Record<string, { text: string; tone: 'primary' | 'teal' | 'info' }> = {
  template: { text: 'From template', tone: 'info' }, student: { text: 'Self-created', tone: 'teal' }, mentor: { text: 'Mentor-created', tone: 'primary' },
};
const V_TONE: Record<Verification, 'neutral' | 'info' | 'teal' | 'success' | 'danger'> = { not_reported: 'neutral', student_reported: 'info', evidence_submitted: 'teal', mentor_verified: 'success', rejected: 'danger' };

export function RoadmapPage({ sid, mode }: PP) {
  const { data, loading } = useLive(async () => ({
    roadmaps: await list<Roadmap>('roadmaps', { studentId: sid }), stages: await list<RoadmapStage>('roadmapStages', { studentId: sid }),
    milestones: await list<Milestone>('roadmapMilestones', { studentId: sid }), evidence: await list<Evidence>('milestoneEvidence', { studentId: sid }),
    reviews: await list<MentorReview>('mentorReviews', { studentId: sid }), templates: await list<RoadmapTemplate>('roadmapTemplates', { studentId: null, includeGlobal: true }),
  }), [sid]);
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<'stages' | 'kanban' | 'timeline' | 'tree'>('stages');
  const [creating, setCreating] = useState(false);
  const [msEdit, setMsEdit] = useState<Partial<Milestone> | null>(null);
  const [detail, setDetail] = useState<Milestone | null>(null);
  const [rmEdit, setRmEdit] = useState<Roadmap | null>(null);
  const created = useRef<string | null>(null);
  useEffect(() => { if (data && (!active || (!data.roadmaps.some((r) => r.id === active) && active !== created.current))) setActive((data.roadmaps.find((r) => r.primary) || data.roadmaps[0])?.id || null); }, [data, active]);
  if (loading && !data) return <Loading />;
  const { roadmaps, stages, milestones, evidence, reviews, templates } = data!;
  const rm = roadmaps.find((r) => r.id === active);
  const isMentorMade = (r: Roadmap) => r.source === 'mentor' || r.createdByRole === 'admin';
  // The creator shapes the roadmap; the other side tracks / reviews it.
  const canStructure = (r?: Roadmap) => !!r && (mode === 'student' ? !isMentorMade(r) : r.createdByRole === 'admin');
  const rmStages = rm ? stages.filter((s) => s.roadmapId === rm.id).sort((a, b) => a.order - b.order) : [];
  const rmMs = rm ? milestones.filter((m) => m.roadmapId === rm.id) : [];
  const prog = roadmapProgress(rmMs);
  const verified = rmMs.filter((m) => verificationOf(m, evidence, reviews) === 'mentor_verified').length;

  const msFields: FieldDef[] = [
    { key: 'title', label: 'Milestone', required: true, full: true, disabled: !canStructure(rm) && !!msEdit?.id },
    { key: 'description', label: 'Description', type: 'textarea', disabled: !canStructure(rm) && !!msEdit?.id },
    { key: 'stageId', label: 'Stage', type: 'select', options: rmStages.map((s) => ({ value: s.id, label: s.name })), required: true, disabled: !canStructure(rm) },
    { key: 'deadline', label: 'Deadline', type: 'date', disabled: !canStructure(rm) && !!msEdit?.id },
    { key: 'priority', label: 'Priority', type: 'select', options: prioOpts, required: true, disabled: !canStructure(rm) && !!msEdit?.id },
    { key: 'dependsOn', label: 'Depends on', type: 'multiselect', options: rmMs.filter((m) => m.id !== msEdit?.id).map((m) => ({ value: m.id, label: m.title })), full: true, disabled: !canStructure(rm) },
    { key: 'progress', label: 'Progress %', type: 'range', min: 0, max: 100, step: 5, disabled: mode === 'admin' && !canStructure(rm) },
    { key: 'status', label: 'Status', type: 'select', options: STATUS.map((s) => ({ value: s, label: s.replace('_', ' ') })), required: true, disabled: mode === 'admin' && !canStructure(rm) },
  ];
  const saveMs = async (v: Record<string, any>) => {
    const status = Number(v.progress) >= 100 && v.status !== 'completed' ? 'completed' : v.status;
    await save('roadmapMilestones', canStructure(rm) ? { ...v, status, progress: status === 'completed' ? 100 : Number(v.progress) || 0, studentId: sid, roadmapId: rm!.id, dependsOn: v.dependsOn || [], locked: mode === 'admin' } : { id: v.id, status, progress: status === 'completed' ? 100 : Number(v.progress) || 0 });
    await logActivity(v.id ? 'Milestone updated' : 'Milestone added', v.title, sid); toast('Milestone saved');
  };
  const setStatus = async (m: Milestone, status: MilestoneStatus) => {
    try { await save('roadmapMilestones', { id: m.id, status, progress: status === 'completed' ? 100 : status === 'not_started' ? 0 : Math.max(m.progress, 10) }); } catch (e) { toastError(e); }
  };
  const addStage = async () => {
    const n = await promptDialog({ title: 'Add stage', input: { label: 'Stage name', placeholder: 'e.g. Stage 9 · Pre-departure' } });
    if (n?.trim()) { await save('roadmapStages', { studentId: sid, roadmapId: rm!.id, order: rmStages.length, name: n.trim() }); toast('Stage added'); }
  };
  const renameStage = async (s: RoadmapStage) => { const n = await promptDialog({ title: 'Rename stage', input: { label: 'Stage name', placeholder: s.name } }); if (n?.trim()) await save('roadmapStages', { id: s.id, name: n.trim() }); };
  const delStage = async (s: RoadmapStage) => {
    const n = rmMs.filter((m) => m.stageId === s.id).length;
    if (!(await confirmDialog({ title: 'Delete stage?', body: n ? `Its ${n} milestone(s) are deleted too.` : undefined, danger: true, confirmText: 'Delete' }))) return;
    try { for (const m of rmMs.filter((m) => m.stageId === s.id)) await remove('roadmapMilestones', m.id); await remove('roadmapStages', s.id); } catch (e) { toastError(e); }
  };
  const moveStage = async (s: RoadmapStage, dir: -1 | 1) => {
    const i = rmStages.findIndex((x) => x.id === s.id); const o = rmStages[i + dir]; if (!o) return;
    await save('roadmapStages', { id: s.id, order: o.order }); await save('roadmapStages', { id: o.id, order: s.order });
  };
  const delRoadmap = async (r: Roadmap) => {
    if (!(await confirmDialog({ title: 'Delete roadmap?', body: `“${r.title}” with all its stages and milestones.`, danger: true, confirmText: 'Delete roadmap' }))) return;
    try {
      for (const m of milestones.filter((m) => m.roadmapId === r.id)) await remove('roadmapMilestones', m.id);
      for (const s of stages.filter((s) => s.roadmapId === r.id)) await remove('roadmapStages', s.id);
      await remove('roadmaps', r.id); toast('Roadmap deleted');
    } catch (e) { toastError(e); }
  };
  const makePrimary = async (r: Roadmap) => { try { for (const x of roadmaps) if (x.primary && x.id !== r.id) await save('roadmaps', { id: x.id, primary: false }); await save('roadmaps', { id: r.id, primary: true }); toast('Set as main roadmap'); } catch (e) { toastError(e); } };

  const MsCard = ({ m, compact }: { m: Milestone; compact?: boolean }) => {
    const v = verificationOf(m, evidence, reviews); const bl = blockedBy(m, rmMs);
    const overdue = m.deadline && m.deadline < today() && m.status !== 'completed';
    return (
      <div className={cls('ms', m.status === 'completed' && 'ms-done', overdue && 'ms-over')} draggable={view === 'kanban' && (mode === 'student' || canStructure(rm))}
        onDragStart={(e: any) => e.dataTransfer.setData('text/plain', m.id)} onClick={() => setDetail(m)} tabIndex={0} onKeyDown={(e: any) => e.key === 'Enter' && setDetail(m)}>
        <div className="row gap-xs wrap"><b className="grow">{m.title}</b>{m.locked && <Icon name="lock" size={12} />}</div>
        {!compact && <div className="row gap-xs wrap"><Badge tone={V_TONE[v]}>{VERIFICATION_LABEL[v]}</Badge><PriorityBadge p={m.priority} />{view !== 'kanban' && <StatusBadge s={m.status} />}</div>}
        <div className="row gap-s"><Progress value={m.status === 'completed' ? 100 : m.progress} /><span className="mono small">{m.status === 'completed' ? 100 : m.progress}%</span></div>
        <div className={cls('small', overdue ? 'danger-t' : 'muted')}>{m.deadline ? `Due ${fmtDate(m.deadline)} · ${relDays(m.deadline)}` : 'No deadline'}</div>
        {bl.length > 0 && <div className="small warn-t"><Icon name="lock" size={11} /> After: {bl.map((b) => b.title).join(', ')}</div>}
        {view === 'kanban' && (mode === 'student' || canStructure(rm)) && <select className="ms-move" aria-label={`Move ${m.title}`} value={m.status} onClick={(e: any) => e.stopPropagation()} onChange={(e: any) => setStatus(m, e.target.value)}>{STATUS.map((st) => <option key={st} value={st}>Move to: {st.replace('_', ' ')}</option>)}</select>}
      </div>
    );
  };

  const TreeNode = ({ m, depth, seen }: { m: Milestone; depth: number; seen: Set<string> }) => {
    const kids = rmMs.filter((x) => x.dependsOn.includes(m.id));
    return <><div className="tree-n" style={{ marginLeft: depth * 26 }}><span className={cls('dot', m.status === 'completed' && 'done')} /><button className="link" onClick={() => setDetail(m)}>{m.title}</button><StatusBadge s={m.status} /></div>
      {kids.filter((k) => !seen.has(k.id)).map((k) => <TreeNode key={k.id} m={k} depth={depth + 1} seen={new Set([...seen, k.id])} />)}</>;
  };

  return (
    <>
      <PageHeader title="Roadmap" sub={mode === 'admin' ? 'Student roadmaps. You can create mentor roadmaps for this student and approve or reject milestone evidence.' : 'Follow a template roadmap, build your own, or work through a plan your mentor created for you.'}
        actions={<Button variant="primary" icon="plus" onClick={() => setCreating(true)} data-testid="new-roadmap">{mode === 'admin' ? 'Create roadmap for student' : 'New roadmap'}</Button>} />
      {roadmaps.length > 0 && <div className="rm-tabs">{roadmaps.map((r) => { const p = roadmapProgress(milestones.filter((m) => m.roadmapId === r.id)); return (
        <button key={r.id} className={cls('rm-tab', r.id === active && 'active')} onClick={() => setActive(r.id)}>
          <div className="row gap-xs"><b>{r.title}</b>{r.primary && <Icon name="target" size={13} />}</div>
          <div className="row gap-xs"><Badge tone={SOURCE_LABEL[r.source].tone}>{SOURCE_LABEL[r.source].text}</Badge><span className="mono small">{Math.round(p.pct)}%</span></div>
        </button>); })}</div>}
      {!rm ? <Card><Empty icon="map" title="No roadmap yet" action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Create a roadmap</Button>}>Start from the MBA / MS / postgraduate templates, or build a roadmap from scratch.</Empty></Card> : <>
        <Card>
          <div className="rm-head">
            <Ring value={prog.pct} size={74} label="Roadmap progress" />
            <div className="grow">
              <div className="row gap-s wrap"><h2>{rm.title}</h2><Badge tone={SOURCE_LABEL[rm.source].tone}>{SOURCE_LABEL[rm.source].text}</Badge>{rm.primary && <Badge tone="success">Main roadmap</Badge>}</div>
              {rm.description && <p className="muted">{rm.description}</p>}
              <p className="small muted">{prog.done}/{prog.total} milestones complete · <b>{verified}</b> mentor-verified · started {fmtDate(rm.startDate)}{rm.targetDate ? ` · target ${fmtDate(rm.targetDate)}` : ''}</p>
              {mode === 'student' && isMentorMade(rm) && <p className="small"><Icon name="lock" size={12} /> Created by your mentor — you update progress and submit evidence; the mentor edits its structure.</p>}
              {mode === 'admin' && !canStructure(rm) && <p className="small"><Icon name="info" size={12} /> Created by the student — you can review, approve and comment; the student edits its structure.</p>}
            </div>
            <div className="row gap-xs wrap">
              {!rm.primary && <Button size="sm" onClick={() => makePrimary(rm)}>Set as main</Button>}
              {canStructure(rm) && <Button size="sm" icon="edit" onClick={() => setRmEdit(rm)}>Edit</Button>}
              {canStructure(rm) && <Button size="sm" variant="ghost" icon="trash" onClick={() => delRoadmap(rm)} aria-label="Delete roadmap" />}
            </div>
          </div>
        </Card>
        <div className="row gap-s wrap mb">
          <Seg options={[{ id: 'stages', label: 'Stages' }, { id: 'kanban', label: 'Kanban' }, { id: 'timeline', label: 'Timeline' }, { id: 'tree', label: 'Dependencies' }]} value={view} onChange={setView} />
          <div className="grow" />
          {canStructure(rm) && <><Button icon="plus" onClick={addStage}>Stage</Button><Button variant="primary" icon="plus" disabled={!rmStages.length} onClick={() => setMsEdit({ stageId: rmStages[0]?.id, priority: 'medium', status: 'not_started', progress: 0, dependsOn: [], deadline: addDays(today(), 14) })}>Milestone</Button></>}
        </div>
        {view === 'stages' && <div className="stages">{rmStages.map((s, i) => { const ms = rmMs.filter((m) => m.stageId === s.id).sort((a, b) => (a.deadline || '').localeCompare(b.deadline || '')); const p = roadmapProgress(ms); return (
          <div key={s.id} className="stage">
            <div className="stage-h"><span className="stage-n">{i + 1}</span><div className="grow"><b>{s.name}</b>{s.description && <div className="muted small">{s.description}</div>}</div>
              <span className="mono small">{p.done}/{p.total}</span>
              {canStructure(rm) && <div className="row gap-xs"><Button size="sm" variant="ghost" icon="chevL" className="rot90" aria-label="Move up" onClick={() => moveStage(s, -1)} /><Button size="sm" variant="ghost" icon="edit" aria-label="Rename stage" onClick={() => renameStage(s)} /><Button size="sm" variant="ghost" icon="trash" aria-label="Delete stage" onClick={() => delStage(s)} /></div>}</div>
            <Progress value={p.pct} />
            <div className="ms-list">{ms.length ? ms.map((m) => <MsCard key={m.id} m={m} />) : <p className="muted small">No milestones in this stage.</p>}</div>
          </div>); })}{!rmStages.length && <Empty icon="layers" title="No stages yet" action={canStructure(rm) && <Button icon="plus" onClick={addStage}>Add a stage</Button>} />}</div>}
        {view === 'kanban' && <div className="kanban">{STATUS.map((st) => (
          <div key={st} className="kcol" onDragOver={(e: any) => e.preventDefault()} onDrop={(e: any) => { const m = rmMs.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (m && m.status !== st) setStatus(m, st); }}>
            <div className="kcol-h"><StatusBadge s={st} /><span className="muted small">{rmMs.filter((m) => m.status === st).length}</span></div>
            {rmMs.filter((m) => m.status === st).map((m) => <MsCard key={m.id} m={m} />)}
          </div>))}</div>}
        {view === 'timeline' && <Card>{(() => {
          const dated = rmMs.filter((m) => m.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
          if (!dated.length) return <Empty title="No dated milestones" />;
          const a = dated[0].deadline!, b = dated[dated.length - 1].deadline!; const span = Math.max(1, (new Date(b).getTime() - new Date(a).getTime()) / 86400000);
          const pos = (d: string) => ((new Date(d).getTime() - new Date(a).getTime()) / 86400000 / span) * 100;
          return <div className="timeline">
            <div className="tl-axis"><span>{fmtDate(a)}</span>{today() >= a && today() <= b && <span className="tl-today" style={{ left: pos(today()) + '%' }}>Today</span>}<span>{fmtDate(b)}</span></div>
            {dated.map((m) => <div key={m.id} className="tl-row"><button className="link tl-l" onClick={() => setDetail(m)}>{m.title}</button><div className="tl-track"><span className={cls('tl-dot', m.status === 'completed' ? 'done' : m.deadline! < today() ? 'over' : '')} style={{ left: pos(m.deadline!) + '%' }} title={fmtDate(m.deadline)} /></div></div>)}
          </div>;
        })()}</Card>}
        {view === 'tree' && <Card sub="Each milestone unlocks the ones indented beneath it.">{rmMs.filter((m) => !m.dependsOn.length || !m.dependsOn.some((d) => rmMs.some((x) => x.id === d))).map((m) => <TreeNode key={m.id} m={m} depth={0} seen={new Set([m.id])} />)}</Card>}
        <SuccessCard rm={rm} canEdit={mode === 'student' || canStructure(rm)} />
      </>}
      {creating && <CreateRoadmap sid={sid} mode={mode} templates={templates} onClose={() => setCreating(false)} onCreated={(id) => { created.current = id; setActive(id); setCreating(false); }} />}
      {msEdit && rm && <FormModal title={msEdit.id ? 'Milestone' : 'New milestone'} fields={msFields} initial={msEdit} onSubmit={saveMs} onClose={() => setMsEdit(null)} wide />}
      {rmEdit && <FormModal title="Edit roadmap" initial={rmEdit} onClose={() => setRmEdit(null)} onSubmit={async (v) => { await save('roadmaps', { id: v.id, title: v.title, description: v.description, targetDate: v.targetDate }); toast('Roadmap updated'); }}
        fields={[{ key: 'title', label: 'Title', required: true, full: true }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'targetDate', label: 'Target date', type: 'date' }]} />}
      {detail && <MilestoneDetail m={milestones.find((x) => x.id === detail.id) || detail} sid={sid} mode={mode} evidence={evidence} reviews={reviews} canStructure={canStructure(rm)} onEdit={() => { setMsEdit(detail); setDetail(null); }} onClose={() => setDetail(null)}
        onDelete={async () => { if (await confirmDialog({ title: 'Delete milestone?', danger: true, confirmText: 'Delete' })) { try { await remove('roadmapMilestones', detail.id); setDetail(null); } catch (e) { toastError(e); } } }} />}
    </>
  );
}

function SuccessCard({ rm, canEdit }: { rm: Roadmap; canEdit: boolean }) {
  if (!rm.successConditions?.length) return null;
  const toggle = async (k: string) => { try { await save('roadmaps', { id: rm.id, successConditions: rm.successConditions.map((c) => (c.key === k ? { ...c, done: !c.done } : c)) }); } catch (e) { toastError(e); } };
  const prep = rm.successConditions.filter((c) => c.kind === 'preparation'); const out = rm.successConditions.filter((c) => c.kind === 'outcome');
  return <Card title="Stage 8 · Final success" sub="Preparation completion is tracked separately from actual admission and funding outcomes.">
    <div className="two-col">
      <div><h4>Preparation ({prep.filter((c) => c.done).length}/{prep.length})</h4>{prep.map((c) => <label key={c.key} className="check"><input type="checkbox" checked={c.done} disabled={!canEdit} onChange={() => toggle(c.key)} />{c.label}</label>)}</div>
      <div><h4>Outcomes ({out.filter((c) => c.done).length}/{out.length})</h4>{out.map((c) => <label key={c.key} className="check"><input type="checkbox" checked={c.done} disabled={!canEdit} onChange={() => toggle(c.key)} />{c.label}</label>)}</div>
    </div>
  </Card>;
}

function CreateRoadmap({ sid, mode, templates, onClose, onCreated }: { sid: string; mode: 'student' | 'admin'; templates: RoadmapTemplate[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [kind, setKind] = useState<'template' | 'blank'>('template');
  const [tplId, setTplId] = useState(templates[0]?.id || '');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [stages, setStages] = useState('Research\nPreparation\nExecution');
  const [start, setStart] = useState(today()); const [target, setTarget] = useState(addDays(today(), 365));
  const [busy, setBusy] = useState(false);
  const tpl = templates.find((t) => t.id === tplId);
  const go = async () => {
    setBusy(true);
    try {
      const rm = await createRoadmap({ studentId: sid, title: title.trim() || (kind === 'template' && tpl ? `${tpl.name} roadmap` : 'My roadmap'), description: desc, startDate: start, targetDate: target,
        template: kind === 'template' ? tpl : null, stages: stages.split('\n').map((s) => s.trim()).filter(Boolean) });
      toast(mode === 'admin' ? 'Mentor roadmap created — export mentor feedback so the student receives it.' : 'Roadmap created');
      onCreated(rm.id);
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <Modal title={mode === 'admin' ? 'Create a roadmap for this student' : 'New roadmap'} onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go} disabled={busy || (kind === 'template' && !tpl)} data-testid="create-roadmap">{busy ? 'Creating…' : 'Create roadmap'}</Button></>}>
      <Seg options={[{ id: 'template', label: 'Start from a template' }, { id: 'blank', label: mode === 'admin' ? 'Build a custom plan' : 'Build my own' }]} value={kind} onChange={setKind} />
      {mode === 'admin' && <Alert>Roadmaps you create are marked <b>Mentor-created</b>: the student can update progress and submit evidence but cannot delete or restructure them.</Alert>}
      {mode === 'student' && kind === 'blank' && <Alert tone="success">A self-created roadmap is fully yours — add stages and milestones freely. Your mentor sees it in your progress package and can review milestones.</Alert>}
      <div className="form-grid mt">
        {kind === 'template' && <label className="field full"><span>Template</span><select value={tplId} onChange={(e: any) => setTplId(e.target.value)}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.stages.length} stages</option>)}</select>{tpl && <small className="muted">{tpl.description} Milestone deadlines are spread evenly between the start and target dates.</small>}</label>}
        <label className="field full"><span>Title</span><input value={title} placeholder={kind === 'template' && tpl ? `${tpl.name} roadmap` : 'e.g. Research portfolio plan'} onChange={(e: any) => setTitle(e.target.value)} data-testid="roadmap-title" /></label>
        <label className="field full"><span>Description</span><textarea rows={2} value={desc} onChange={(e: any) => setDesc(e.target.value)} /></label>
        <label className="field"><span>Start date</span><input type="date" value={start} onChange={(e: any) => setStart(e.target.value)} /></label>
        <label className="field"><span>Target date</span><input type="date" value={target} onChange={(e: any) => setTarget(e.target.value)} /></label>
        {kind === 'blank' && <label className="field full"><span>Stages (one per line)</span><textarea rows={4} value={stages} onChange={(e: any) => setStages(e.target.value)} /></label>}
      </div>
    </Modal>
  );
}

function MilestoneDetail({ m, sid, mode, evidence, reviews, canStructure, onEdit, onClose, onDelete }: { m: Milestone; sid: string; mode: 'student' | 'admin'; evidence: Evidence[]; reviews: MentorReview[]; canStructure: boolean; onEdit: () => void; onClose: () => void; onDelete: () => void }) {
  const [text, setText] = useState(''); const [link, setLink] = useState(''); const [comment, setComment] = useState('');
  const ev = evidence.filter((e) => e.milestoneId === m.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const rv = reviews.filter((r) => r.targetType === 'milestone' && r.targetId === m.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const v = verificationOf(m, evidence, reviews);
  const submitEvidence = async () => {
    if (!text.trim()) return toast('Describe the evidence first', 'err');
    if (link && !/^https?:\/\//i.test(link)) return toast('Link must start with http(s)://', 'err');
    try {
      await save('milestoneEvidence', { studentId: sid, milestoneId: m.id, text: text.trim(), link: link.trim() });
      if (m.status !== 'completed') await save('roadmapMilestones', { id: m.id, status: 'submitted', progress: Math.max(m.progress, 90) });
      await logActivity('Evidence submitted', m.title, sid); setText(''); setLink(''); toast('Evidence submitted for mentor review');
    } catch (e) { toastError(e); }
  };
  const review = async (decision: 'approved' | 'rejected' | 'comment') => {
    if (decision !== 'approved' && !comment.trim()) return toast('Add a comment explaining what to change', 'err');
    try {
      await save('mentorReviews', { studentId: sid, targetType: 'milestone', targetId: m.id, decision, comment: comment.trim() || 'Approved.' });
      // approval/rejection is stored as a review record (not an edit of the student's milestone) so it never conflicts with student progress
      await logActivity(`Milestone ${decision}`, m.title, sid); setComment(''); toast(decision === 'approved' ? 'Milestone verified' : decision === 'rejected' ? 'Changes requested' : 'Comment added');
    } catch (e) { toastError(e); }
  };
  const s = getSession();
  return (
    <Modal title={m.title} onClose={onClose} wide footer={<>{canStructure && <Button variant="ghost" icon="trash" onClick={onDelete}>Delete</Button>}<div className="grow" /><Button icon="edit" onClick={onEdit}>{canStructure ? 'Edit' : 'Update progress'}</Button><Button variant="primary" onClick={onClose}>Done</Button></>}>
      <div className="row gap-s wrap mb"><Badge tone={V_TONE[v]}>{VERIFICATION_LABEL[v]}</Badge><StatusBadge s={m.status} /><PriorityBadge p={m.priority} />{m.deadline && <span className="muted small">Due {fmtDate(m.deadline)} ({relDays(m.deadline)})</span>}</div>
      {m.description && <p>{m.description}</p>}
      <div className="row gap-s mb"><Progress value={m.status === 'completed' ? 100 : m.progress} /><span className="mono">{m.status === 'completed' ? 100 : m.progress}%</span></div>
      <div className="verif"><span className={cls(v !== 'not_reported' && 'on')}>Student-reported</span><Icon name="chevR" size={14} /><span className={cls(['evidence_submitted', 'mentor_verified', 'rejected'].includes(v) && 'on')}>Evidence submitted</span><Icon name="chevR" size={14} /><span className={cls(v === 'mentor_verified' && 'on')}>Mentor verified</span></div>
      <h4 className="mt">Evidence</h4>
      {ev.length ? ev.map((e) => <div key={e.id} className="evid"><div>{e.text}</div>{e.link && <a href={e.link} target="_blank" rel="noopener noreferrer" className="small">{e.link}</a>}<div className="muted small">{fmtDate(e.createdAt)}</div></div>) : <p className="muted small">No evidence submitted yet.</p>}
      {mode === 'student' && s?.role === 'student' && <div className="form-grid mt">
        <label className="field full"><span>What did you complete?</span><textarea rows={2} value={text} onChange={(e: any) => setText(e.target.value)} placeholder="e.g. Mock 4 score 655, error log attached in Documents" /></label>
        <label className="field full"><span>Link (optional)</span><input value={link} onChange={(e: any) => setLink(e.target.value)} placeholder="https://…" /></label>
        <Button variant="primary" icon="send" onClick={submitEvidence}>Submit evidence</Button>
      </div>}
      <h4 className="mt">Mentor reviews</h4>
      {rv.length ? rv.map((r) => <div key={r.id} className={cls('review', `rv-${r.decision}`)}><StatusBadge s={r.decision === 'comment' ? 'comment' : r.decision} /> {r.comment}<div className="muted small">{fmtDate(r.createdAt)}</div></div>) : <p className="muted small">No reviews yet.</p>}
      {mode === 'admin' && <div className="form-grid mt">
        <label className="field full"><span>Mentor comment</span><textarea rows={2} value={comment} onChange={(e: any) => setComment(e.target.value)} /></label>
        <div className="row gap-s"><Button variant="success" icon="check" onClick={() => review('approved')} data-testid="approve">Approve</Button><Button variant="danger" icon="x" onClick={() => review('rejected')}>Reject</Button><Button onClick={() => review('comment')}>Comment only</Button></div>
      </div>}
    </Modal>
  );
}
