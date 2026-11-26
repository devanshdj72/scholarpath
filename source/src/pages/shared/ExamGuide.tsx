import { useState } from 'react';
import { EXAM_GUIDE, EXAM_GUIDE_CHECKED, type ExamGuide } from '../../lib/examGuide';
import { EXAM_PRESETS } from '../../lib/presets';
import type { Exam } from '../../lib/types';
import { fmtDate } from '../../lib/util';
import { Alert, Badge, Button, Card, Modal, toast, toastError } from '../../ui/components';
import { Icon } from '../../ui/icons';

const ROLE_TONE: Record<string, 'success' | 'info' | 'primary' | 'teal'> = { 'Must take': 'success', 'Alternative to GMAT': 'info', 'English test — pick one': 'primary', 'Scholarship test': 'teal' };

export function ExamGuidePanel({ exams, ro, onAdd }: { exams: Exam[]; ro: boolean; onAdd: (preset: string) => Promise<void> }) {
  const [open, setOpen] = useState<ExamGuide | null>(null);
  const has = (g: ExamGuide) => !!g.preset && exams.some((e) => e.preset === g.preset);
  const english = EXAM_GUIDE.filter((g) => g.role === 'English test — pick one');
  return (
    <>
      <Card title="Which tests does Rishita need?" sub={`Checked ${fmtDate(EXAM_GUIDE_CHECKED)} — fees and rules change, confirm on the official site before booking.`}>
        <ol className="list">
          <li><b>GMAT (Focus Edition)</b> — her main test for MBA / deferred MBA and MiM. First attempt Oct 2028, retake window to Jan 2029.</li>
          <li><b>GRE</b> — only if a diagnostic suits her better, or MS-backup programmes ask for it. Most top MBAs accept either; she does not need both.</li>
          <li><b>One English test</b> (TOEFL, IELTS, PTE or Duolingo) — only where a school requires it; many waive it if her degree was taught in English. Scores last 2 years, so a later MBA start may need a fresh one.</li>
          <li><b>Scholarship selection</b> — J N Tata aptitude test, and interviews for Rhodes, Knight-Hennessy, Chevening and MBA schools.</li>
        </ol>
      </Card>
      <Card title="English tests side by side">
        <div className="table-wrap"><table><thead><tr><th>Test</th><th>Fee (India)</th><th>Length</th><th>Scale</th><th>Results</th><th>Valid</th><th>Her target</th></tr></thead>
          <tbody>{english.map((g) => <tr key={g.key}><td><button className="link" onClick={() => setOpen(g)}>{g.name}</button></td><td>{g.fee.split('.')[0]}</td><td>{g.duration}</td><td>{g.totalScore.split('.')[0]}</td><td>{g.results}</td><td>{g.validity}</td><td>{g.target}</td></tr>)}</tbody></table></div>
      </Card>
      <div className="sch-grid">{EXAM_GUIDE.map((g) => (
        <div key={g.key} className="sch-card" data-testid={`guide-${g.key}`}>
          <div className="row gap-xs wrap"><Badge tone={ROLE_TONE[g.role]}>{g.role}</Badge>{has(g) && <Badge tone="success">In my exams</Badge>}</div>
          <h3>{g.name}</h3>
          <div className="muted small">{g.body}</div>
          <div className="kv small"><span>Length</span><b>{g.duration}</b><span>Score</span><b>{g.totalScore.split('.')[0]}</b><span>Fee</span><b>{g.fee.split('.')[0]}</b><span>Target</span><b>{g.target}</b></div>
          <div className="sch-when"><Icon name="calendar" size={13} /> {g.whenToTake}</div>
          <div className="row gap-s mt-auto"><Button size="sm" onClick={() => setOpen(g)}>Full guide</Button>
            {!ro && g.preset && !has(g) && <Button size="sm" variant="primary" icon="plus" onClick={async () => { try { await onAdd(g.preset!); toast(`${g.name} added to your exams with its syllabus`); } catch (e) { toastError(e); } }}>Add to my exams</Button>}</div>
        </div>))}</div>
      {open && <GuideModal g={open} onClose={() => setOpen(null)} canAdd={!ro && !!open.preset && !has(open)} onAdd={async () => { await onAdd(open.preset!); toast('Added to your exams'); setOpen(null); }} />}
    </>
  );
}

function L({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return <div className="sch-sec"><h4>{title}</h4><ul className="list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
}

function GuideModal({ g, onClose, canAdd, onAdd }: { g: ExamGuide; onClose: () => void; canAdd: boolean; onAdd: () => void }) {
  const preset = g.preset ? EXAM_PRESETS[g.preset] : undefined;
  return (
    <Modal title={g.name} wide onClose={onClose} footer={<><a className="btn btn-secondary" href={g.url} target="_blank" rel="noopener noreferrer"><Icon name="link" size={15} />Official site</a><div className="grow" />{canAdd && <Button variant="primary" icon="plus" onClick={onAdd}>Add to my exams</Button>}<Button onClick={onClose}>Close</Button></>}>
      <div className="row gap-xs wrap mb"><Badge tone={ROLE_TONE[g.role]}>{g.role}</Badge><Badge>{g.body}</Badge></div>
      <Alert icon="target"><b>For Rishita:</b> {g.forRishita}</Alert>
      <div className="kv">
        <span>When to take</span><b>{g.whenToTake}</b><span>Target</span><b>{g.target}</b><span>Fee</span><b>{g.fee}</b><span>Mode</span><b>{g.mode}</b>
        <span>Duration</span><b>{g.duration}</b><span>Scoring</span><b>{g.totalScore}</b><span>Valid for</span><b>{g.validity}</b><span>Results</span><b>{g.results}</b>
        <span>Retakes</span><b>{g.retake}</b><span>Sending scores</span><b>{g.scoreSending}</b>
      </div>
      <h4 className="mt">Sections</h4>
      <div className="table-wrap"><table><thead><tr><th>Section</th><th>Questions</th><th>Time</th><th>Score</th><th>What's tested</th></tr></thead>
        <tbody>{g.sections.map((s) => <tr key={s.name}><td><b>{s.name}</b></td><td>{s.questions}</td><td>{s.time}</td><td>{s.scoring}</td><td>{s.content.join(' · ')}</td></tr>)}</tbody></table></div>
      <h4 className="mt">Study plan</h4>
      <div className="table-wrap"><table><thead><tr><th>Phase</th><th>When</th><th>Focus</th></tr></thead><tbody>{g.prepPlan.map((p) => <tr key={p.phase}><td><b>{p.phase}</b></td><td>{p.weeks}</td><td>{p.focus.join(' · ')}</td></tr>)}</tbody></table></div>
      <div className="two-col mt">
        <L title="Registration" items={g.registration} /><L title="Test day" items={g.testDay} />
        <L title="Official resources" items={g.resources} /><L title="Tips" items={g.tips} /><L title="Common mistakes" items={g.mistakes} />
        {preset && <L title={`Syllabus added when you track it (${Object.values(preset.topics).flat().length} topics)`} items={Object.entries(preset.topics).map(([k, v]) => `${k}: ${v.join(', ')}`)} />}
      </div>
      <p className="muted small">Source: {g.source}. Checked {fmtDate(EXAM_GUIDE_CHECKED)}.</p>
    </Modal>
  );
}
