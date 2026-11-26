import { useEffect, useState } from 'react';
import { list, logActivity, save } from '../../lib/repo';
import type { StudentProfile } from '../../lib/types';
import { Alert, Button, Card, FormFields, Loading, PageHeader, toast, toastError, useLive, buildSchema, type FieldDef } from '../../ui/components';
import type { PP } from './common';

const FIELDS: FieldDef[] = [
  { key: 'fullName', label: 'Full name', required: true },
  { key: 'intendedProgramme', label: 'Intended programme', type: 'select', options: ['MBA', 'MS', 'Other PG'], required: true },
  { key: 'programmeDetail', label: 'Programme / specialisation', placeholder: 'e.g. MS Data Science' },
  { key: 'targetCountries', label: 'Target countries', placeholder: 'Comma separated' },
  { key: 'targetIntake', label: 'Target intake', placeholder: 'e.g. Fall 2027' },
  { key: 'preferredUniversities', label: 'Preferred universities' },
  { key: 'undergradDegree', label: 'Undergraduate degree' },
  { key: 'cgpa', label: 'CGPA / percentage' },
  { key: 'graduationYear', label: 'Graduation year' },
  { key: 'backlogs', label: 'Backlogs' },
  { key: 'budget', label: 'Financial budget' },
  { key: 'workExperience', label: 'Work experience', type: 'textarea' },
  { key: 'internships', label: 'Internships', type: 'textarea' },
  { key: 'projects', label: 'Projects', type: 'textarea' },
  { key: 'researchExperience', label: 'Research experience', type: 'textarea' },
  { key: 'publications', label: 'Publications', type: 'textarea' },
  { key: 'achievements', label: 'Achievements', type: 'textarea' },
  { key: 'extracurriculars', label: 'Extracurricular activities', type: 'textarea' },
  { key: 'leadership', label: 'Leadership', type: 'textarea' },
];

export function ProfilePage({ sid, mode }: PP) {
  const { data, loading } = useLive(() => list<StudentProfile>('studentProfiles', { studentId: sid }), [sid]);
  const [v, setV] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setV(data[0] || { fullName: '', intendedProgramme: 'MS', studentId: sid }); }, [data, sid]);
  if (loading && !data) return <Loading />;
  const ro = mode === 'admin';
  const fields = FIELDS.map((f) => ({ ...f, disabled: ro }));
  const filled = FIELDS.filter((f) => String(v[f.key] || '').trim()).length;
  const onSave = async () => {
    const r = buildSchema(FIELDS).safeParse(v);
    if (!r.success) { const e: Record<string, string> = {}; r.error.issues.forEach((i) => (e[String(i.path[0])] = i.message)); setErrors(e); return; }
    try { await save('studentProfiles', { ...v, studentId: sid }); await logActivity('Profile updated'); setErrors({}); toast('Profile saved'); } catch (e) { toastError(e); }
  };
  return (
    <>
      <PageHeader title={ro ? 'Academic profile' : 'My profile'} sub={`Stage 1 · Profile assessment — ${filled}/${FIELDS.length} fields completed`} actions={!ro && <Button variant="primary" icon="check" onClick={onSave}>Save profile</Button>} />
      {ro && <Alert>Read-only: the student maintains this profile. Changes arrive with their next progress package.</Alert>}
      <Card><FormFields fields={fields} value={v} onChange={setV} errors={errors} /></Card>
    </>
  );
}
