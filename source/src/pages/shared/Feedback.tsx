import { useState } from 'react';
import { getSession } from '../../lib/auth';
import { list, logActivity, save } from '../../lib/repo';
import type { Feedback, MentorReview } from '../../lib/types';
import { cls, fmtDateTime } from '../../lib/util';
import { Button, Empty, Loading, StatusBadge, toast, useLive } from '../../ui/components';

/** Mentor reviews + student responses for one student, as a single thread. */
export function FeedbackThread({ sid }: { sid: string }) {
  const s = getSession()!;
  const { data, loading } = useLive(async () => ({ reviews: await list<MentorReview>('mentorReviews', { studentId: sid }), fb: await list<Feedback>('feedback', { studentId: sid }) }), [sid]);
  const [msg, setMsg] = useState(''); const [replyTo, setReplyTo] = useState<string | null>(null);
  if (loading && !data) return <Loading />;
  const items = [
    ...data!.reviews.map((r) => ({ id: r.id, at: r.createdAt, who: 'admin' as const, text: r.comment, decision: r.decision, kind: r.targetType, reviewId: null as string | null })),
    ...data!.fb.map((f) => ({ id: f.id, at: f.createdAt, who: f.fromRole, text: f.message, decision: undefined, kind: 'message', reviewId: f.reviewId || null })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const send = async () => {
    if (!msg.trim()) return;
    if (s.role === 'admin') await save('mentorReviews', { studentId: sid, targetType: 'general', targetId: null, decision: 'comment', comment: msg.trim() });
    else await save('feedback', { studentId: sid, reviewId: replyTo, message: msg.trim(), fromRole: 'student' });
    await logActivity(s.role === 'admin' ? 'Mentor comment' : 'Response to mentor', msg.slice(0, 60), sid);
    setMsg(''); setReplyTo(null); toast(s.role === 'admin' ? 'Comment saved — include it in the next feedback export' : 'Response saved — it goes to your mentor with your next progress export');
  };
  return (
    <div>
      <div className="thread">{items.length ? items.map((i) => (
        <div key={i.id} className={cls('msg', i.who === 'admin' ? 'msg-m' : 'msg-s')}>
          <div className="row gap-xs small muted"><b>{i.who === 'admin' ? 'Mentor' : 'Student'}</b>{i.kind !== 'general' && i.kind !== 'message' && <span>on {i.kind}</span>}{i.decision && i.decision !== 'comment' && <StatusBadge s={i.decision} />}<span>· {fmtDateTime(i.at)}</span></div>
          <div>{i.reviewId && <span className="muted small">↪ reply · </span>}{i.text}</div>
          {s.role === 'student' && i.who === 'admin' && <button className="link small" onClick={() => setReplyTo(i.id)}>Reply</button>}
        </div>)) : <Empty icon="message" title="No feedback yet" />}</div>
      <div className="compose">
        {replyTo && <div className="small muted">Replying to a mentor comment · <button className="link" onClick={() => setReplyTo(null)}>cancel</button></div>}
        <textarea rows={2} value={msg} placeholder={s.role === 'admin' ? 'Write a mentor comment…' : 'Write a response to your mentor…'} onChange={(e: any) => setMsg(e.target.value)} aria-label="Message" />
        <Button variant="primary" icon="send" onClick={send} disabled={!msg.trim()}>Send</Button>
      </div>
      <p className="muted small">Messages travel only inside exported packages — there is no live chat.</p>
    </div>
  );
}
