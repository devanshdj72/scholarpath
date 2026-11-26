// Roadmap engine: instantiate templates, create blank roadmaps (by the student or by the mentor), progress maths.
import { getSession } from './auth';
import { DEFAULT_SUCCESS_CONDITIONS } from './presets';
import { list, logActivity, save } from './repo';
import type { Evidence, MentorReview, Milestone, Roadmap, RoadmapStage, RoadmapTemplate, RoadmapSource } from './types';
import { addDays, today } from './util';

export async function createRoadmap(p: {
  studentId: string; title: string; description?: string; startDate?: string; targetDate?: string;
  template?: RoadmapTemplate | null; stages?: string[]; demoProgress?: (i: number) => number;
}): Promise<Roadmap> {
  const s = getSession()!;
  const source: RoadmapSource = p.template ? 'template' : s.role === 'admin' ? 'mentor' : 'student';
  const mentorMade = s.role === 'admin';
  const start = p.startDate || today();
  const existing = await list<Roadmap>('roadmaps', { studentId: p.studentId });
  const rm = await save<Roadmap>('roadmaps', {
    studentId: p.studentId, title: p.title, description: p.description, source: mentorMade && p.template ? 'mentor' : source,
    templateId: p.template?.id || null, startDate: start, targetDate: p.targetDate, primary: existing.length === 0,
    successConditions: DEFAULT_SUCCESS_CONDITIONS.map((c) => ({ ...c })),
  });
  const stageDefs = p.template ? p.template.stages : (p.stages?.length ? p.stages : ['Stage 1']).map((n) => ({ name: n, description: '', milestones: [] }));
  let k = 0;
  const maxOff = p.template ? Math.max(1, ...p.template.stages.flatMap((s) => s.milestones.map((m) => m.offsetDays))) : 1;
  const span = p.template && p.targetDate ? Math.max(30, Math.round((new Date(p.targetDate).getTime() - new Date(start).getTime()) / 86400000)) : maxOff;
  const scale = span / maxOff;
  for (let i = 0; i < stageDefs.length; i++) {
    const sd = stageDefs[i];
    const st = await save<RoadmapStage>('roadmapStages', { studentId: p.studentId, roadmapId: rm.id, order: i, name: sd.name, description: sd.description });
    let prev: string | null = null;
    for (const md of sd.milestones) {
      const progress = p.demoProgress ? p.demoProgress(k++) : 0;
      const ms: Milestone = await save<Milestone>('roadmapMilestones', {
        studentId: p.studentId, roadmapId: rm.id, stageId: st.id, title: md.title, description: md.description,
        deadline: addDays(start, Math.round(md.offsetDays * scale)), priority: md.priority, dependsOn: prev ? [prev] : [], progress,
        status: progress >= 100 ? 'completed' : progress > 0 ? 'in_progress' : 'not_started', locked: mentorMade,
      });
      prev = ms.id;
    }
  }
  await logActivity(`Roadmap created (${rm.source})`, rm.title, p.studentId);
  return rm;
}

export type Verification = 'not_reported' | 'student_reported' | 'evidence_submitted' | 'mentor_verified' | 'rejected';
export function verificationOf(ms: Milestone, evidence: Evidence[], reviews: MentorReview[]): Verification {
  const rv = reviews.filter((r) => r.targetType === 'milestone' && r.targetId === ms.id && r.decision !== 'comment').sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const ev = evidence.filter((e) => e.milestoneId === ms.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (rv && (!ev || rv.createdAt >= ev.createdAt)) return rv.decision === 'approved' ? 'mentor_verified' : 'rejected';
  if (ev) return 'evidence_submitted';
  if (ms.status === 'completed' || ms.progress > 0) return 'student_reported';
  return 'not_reported';
}
export const VERIFICATION_LABEL: Record<Verification, string> = {
  not_reported: 'Not started', student_reported: 'Student-reported', evidence_submitted: 'Evidence submitted', mentor_verified: 'Mentor verified', rejected: 'Changes requested',
};

export function roadmapProgress(ms: Milestone[]) {
  if (!ms.length) return { pct: 0, done: 0, total: 0 };
  const done = ms.filter((m) => m.status === 'completed').length;
  const pct = ms.reduce((a, m) => a + (m.status === 'completed' ? 100 : m.progress || 0), 0) / ms.length;
  return { pct, done, total: ms.length };
}
export function blockedBy(ms: Milestone, all: Milestone[]): Milestone[] {
  return ms.dependsOn.map((id) => all.find((x) => x.id === id)).filter((x): x is Milestone => !!x && x.status !== 'completed');
}
