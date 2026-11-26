import { list } from '../../lib/repo';
import type { Goal, Milestone, Roadmap, RoadmapStage } from '../../lib/types';
import { CATEGORIES, PRIORITIES } from '../../lib/types';
import { Badge } from '../../ui/components';

export type PP = { sid: string; mode: 'student' | 'admin' };
export const catOpts = CATEGORIES.map((c) => ({ value: c, label: c }));
export const prioOpts = PRIORITIES.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }));

export async function relations(sid: string) {
  const [goals, roadmaps, stages, milestones] = await Promise.all([
    list<Goal>('goals', { studentId: sid }), list<Roadmap>('roadmaps', { studentId: sid }), list<RoadmapStage>('roadmapStages', { studentId: sid }), list<Milestone>('roadmapMilestones', { studentId: sid }),
  ]);
  const goalOpts = goals.filter((g) => g.status !== 'dropped').map((g) => ({ value: g.id, label: g.title }));
  const msOpts = milestones.filter((m) => m.status !== 'completed').map((m) => {
    const st = stages.find((s) => s.id === m.stageId); const rm = roadmaps.find((r) => r.id === m.roadmapId);
    return { value: m.id, label: `${m.title} · ${st?.name || ''}${roadmaps.length > 1 ? ` (${rm?.title})` : ''}` };
  });
  return { goals, roadmaps, stages, milestones, goalOpts, msOpts };
}

export function MentorTag({ r }: { r: { createdByRole?: string; mandatory?: boolean; locked?: boolean } }) {
  if (r.mandatory) return <Badge tone="danger" title="Assigned by your mentor — cannot be removed">Mandatory</Badge>;
  if (r.createdByRole === 'admin' || r.locked) return <Badge tone="primary" title="Created by mentor">Mentor</Badge>;
  return null;
}
export const PriorityBadge = ({ p }: { p: string }) => <Badge tone={p === 'critical' ? 'danger' : p === 'high' ? 'warning' : p === 'medium' ? 'info' : 'neutral'}>{p}</Badge>;
