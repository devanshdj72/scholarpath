// Editable starting points. These are planning structures, not official exam content.
import type { Priority, RoadmapTemplate } from './types';

type M = { title: string; description?: string; priority: Priority; offsetDays: number };
const m = (title: string, offsetDays: number, priority: Priority = 'medium', description?: string): M => ({ title, offsetDays, priority, description });

const profileStage = { name: 'Stage 1 · Profile assessment', description: 'Collect academic background, experience, budget and targets.', milestones: [
  m('Complete academic profile (degree, CGPA, backlogs)', 7, 'high'), m('Document projects, internships and work experience', 10),
  m('Set budget and target countries', 14, 'high'), m('Choose target intake', 14, 'high')] };
const foundation = { name: 'Stage 2 · Foundation', description: 'English, writing, maths, reasoning and research skills.', milestones: [
  m('English & academic writing baseline', 30), m('Mathematics foundation', 45, 'high'), m('Logical / critical / analytical reasoning', 60),
  m('Reading comprehension & vocabulary routine', 60), m('Communication & presentation practice', 75, 'low')] };
const success = { name: 'Stage 8 · Final success', description: 'Preparation complete vs. actual admission & funding outcomes.', milestones: [
  m('Financial readiness plan', 330, 'high'), m('Visa document readiness', 350, 'high')] };

export const ROADMAP_TEMPLATES: Omit<RoadmapTemplate, 'id' | 'createdAt' | 'updatedAt'>[] = [
  {
    name: 'MBA abroad', programme: 'MBA', description: 'GMAT/GRE + English test, leadership profile, essays and applications.', studentId: null,
    stages: [profileStage, foundation,
      { name: 'Stage 3 · Examinations', description: 'Only the exams your target programmes require.', milestones: [m('Diagnostic GMAT Focus or GRE', 50, 'high'), m('Reach target mock score', 150, 'critical'), m('Sit GMAT/GRE', 170, 'critical'), m('English test (IELTS/TOEFL/PTE) if required', 190, 'high')] },
      { name: 'Stage 4 · Profile development', milestones: [m('Leadership & professional achievements log', 120), m('Community involvement', 150, 'low'), m('Business knowledge reading plan', 120, 'low'), m('MBA CV (1 page)', 200, 'high'), m('Essays drafted', 230, 'critical'), m('LOR recommenders confirmed', 210, 'high')] },
      { name: 'Stage 5 · University research', milestones: [m('Long list of 15 programmes', 120), m('Shortlist: ambitious / target / safe', 180, 'high')] },
      { name: 'Stage 6 · Scholarship research', milestones: [m('Scholarship list with deadlines', 180, 'high'), m('Scholarship essays', 240)] },
      { name: 'Stage 7 · Applications', milestones: [m('Round 1 applications submitted', 250, 'critical'), m('Interview preparation', 280, 'high'), m('Round 2 applications submitted', 300)] },
      success],
  },
  {
    name: 'MS abroad', programme: 'MS', description: 'GRE where required, English test, research/technical profile, SOP and LORs.', studentId: null,
    stages: [profileStage, foundation,
      { name: 'Stage 3 · Examinations', description: 'GRE only where programmes require it.', milestones: [m('Check which programmes require GRE', 40, 'high'), m('GRE diagnostic (if required)', 55), m('Sit GRE (if required)', 150, 'high'), m('Sit English test', 170, 'critical'), m('Programme-specific prerequisites checked', 120)] },
      { name: 'Stage 4 · Profile development', milestones: [m('Research project / paper', 160, 'high'), m('Technical project portfolio', 140), m('Internship evidence', 120), m('Academic CV', 190, 'high'), m('SOP drafted & reviewed', 220, 'critical'), m('LORs requested', 200, 'high')] },
      { name: 'Stage 5 · University research', milestones: [m('Programme long list', 110), m('Shortlist: ambitious / target / safe', 170, 'high')] },
      { name: 'Stage 6 · Scholarship research', milestones: [m('Funding & assistantship list', 170, 'high'), m('Scholarship applications drafted', 230)] },
      { name: 'Stage 7 · Applications', milestones: [m('Applications submitted', 250, 'critical'), m('Interviews (if any)', 280)] },
      success],
  },
  {
    name: 'Other postgraduate programmes', programme: 'Other PG', description: 'Flexible template — edit to the programme\'s requirements.', studentId: null,
    stages: [profileStage, foundation,
      { name: 'Stage 3 · Examinations', milestones: [m('Identify required tests', 40, 'high'), m('Sit required tests', 170, 'high')] },
      { name: 'Stage 4 · Profile development', milestones: [m('CV', 190, 'high'), m('Personal statement', 210, 'critical'), m('Certificates & transcripts', 200)] },
      { name: 'Stage 5 · University research', milestones: [m('Shortlist programmes', 170, 'high')] },
      { name: 'Stage 6 · Scholarship research', milestones: [m('Funding list', 170)] },
      { name: 'Stage 7 · Applications', milestones: [m('Applications submitted', 250, 'critical')] },
      success],
  },
];

export const DEFAULT_SUCCESS_CONDITIONS = [
  { key: 'profile', label: 'Required academic profile complete', kind: 'preparation' as const, done: false },
  { key: 'exams', label: 'Required examinations completed', kind: 'preparation' as const, done: false },
  { key: 'submitted', label: 'Application(s) submitted', kind: 'preparation' as const, done: false },
  { key: 'offer', label: 'Admission offer received', kind: 'outcome' as const, done: false },
  { key: 'funding', label: 'Scholarship / funding target met', kind: 'outcome' as const, done: false },
  { key: 'finance', label: 'Financial readiness', kind: 'outcome' as const, done: false },
  { key: 'visa', label: 'Visa readiness', kind: 'outcome' as const, done: false },
];

export interface ExamPreset { name: string; sections: { name: string; max: number }[]; scoreMin: number; scoreMax: number; defaultTarget: number; topics: Record<string, string[]>; note?: string }
export const EXAM_PRESETS: Record<string, ExamPreset> = {
  'GMAT Focus': { name: 'GMAT Focus Edition', scoreMin: 205, scoreMax: 805, defaultTarget: 655,
    sections: [{ name: 'Quantitative Reasoning', max: 90 }, { name: 'Verbal Reasoning', max: 90 }, { name: 'Data Insights', max: 90 }],
    topics: { 'Quantitative Reasoning': ['Number properties', 'Fractions, decimals, percentages', 'Ratios & proportions', 'Linear & quadratic equations', 'Inequalities & absolute value', 'Exponents & roots', 'Functions & sequences', 'Rates, work, mixtures', 'Interest & profit', 'Statistics', 'Counting & probability'], 'Verbal Reasoning': ['RC: main idea & structure', 'RC: inference', 'RC: detail', 'CR: strengthen / weaken', 'CR: assumption', 'CR: evaluate & boldface', 'CR: explain a discrepancy'], 'Data Insights': ['Data sufficiency', 'Multi-source reasoning', 'Table analysis', 'Graphics interpretation', 'Two-part analysis'] } },
  'GRE General': { name: 'GRE General', scoreMin: 260, scoreMax: 340, defaultTarget: 320,
    sections: [{ name: 'Verbal Reasoning', max: 170 }, { name: 'Quantitative Reasoning', max: 170 }, { name: 'Analytical Writing', max: 6 }],
    topics: { 'Verbal Reasoning': ['Text completion', 'Sentence equivalence', 'Reading comprehension', 'Vocabulary'], 'Quantitative Reasoning': ['Arithmetic', 'Algebra', 'Geometry', 'Data analysis'], 'Analytical Writing': ['Analyze an issue'] } },
  'IELTS Academic': { name: 'IELTS Academic', scoreMin: 0, scoreMax: 9, defaultTarget: 7.5,
    sections: [{ name: 'Listening', max: 9 }, { name: 'Reading', max: 9 }, { name: 'Writing', max: 9 }, { name: 'Speaking', max: 9 }],
    topics: { Listening: ['Section 1–4 practice', 'Note completion'], Reading: ['Skimming & scanning', 'True/False/Not given', 'Matching headings'], Writing: ['Task 1 (data description)', 'Task 2 (essay)'], Speaking: ['Part 1', 'Part 2 cue card', 'Part 3 discussion'] } },
  'TOEFL iBT': { name: 'TOEFL iBT', scoreMin: 0, scoreMax: 120, defaultTarget: 105, note: 'Scoring scales change over time — confirm the current official scale and edit the sections if needed.',
    sections: [{ name: 'Reading', max: 30 }, { name: 'Listening', max: 30 }, { name: 'Speaking', max: 30 }, { name: 'Writing', max: 30 }],
    topics: { Reading: ['Academic passages'], Listening: ['Lectures', 'Conversations'], Speaking: ['Independent', 'Integrated'], Writing: ['Integrated', 'Academic discussion'] } },
  'TOEFL iBT (1–6 band)': { name: 'TOEFL iBT (2026 format)', scoreMin: 1, scoreMax: 6, defaultTarget: 5.5, note: 'New 1–6 band scale from 21 Jan 2026 (reports also show 0–120 until about Jan 2028).',
    sections: [{ name: 'Reading', max: 6 }, { name: 'Listening', max: 6 }, { name: 'Writing', max: 6 }, { name: 'Speaking', max: 6 }],
    topics: { Reading: ['Complete the Words', 'Read in Daily Life', 'Academic passage'], Listening: ['Choose a response', 'Conversations & announcements', 'Academic talk'], Writing: ['Build a Sentence', 'Write an Email', 'Academic Discussion'], Speaking: ['Listen and Repeat', 'Take an Interview'] } },
  'Duolingo English Test': { name: 'Duolingo English Test', scoreMin: 10, scoreMax: 160, defaultTarget: 125,
    sections: [{ name: 'Overall', max: 160 }], topics: { Overall: ['Read and select', 'Fill in the blanks', 'Listen and type', 'Read aloud', 'Write about a photo', 'Writing & speaking samples'] } },
  'PTE Academic': { name: 'PTE Academic', scoreMin: 10, scoreMax: 90, defaultTarget: 70,
    sections: [{ name: 'Speaking', max: 90 }, { name: 'Writing', max: 90 }, { name: 'Reading', max: 90 }, { name: 'Listening', max: 90 }],
    topics: { Speaking: ['Read aloud', 'Repeat sentence', 'Describe image'], Writing: ['Summarize written text', 'Essay'], Reading: ['Fill in the blanks', 'Re-order paragraphs'], Listening: ['Summarize spoken text', 'Write from dictation'] } },
  Custom: { name: 'Custom assessment', scoreMin: 0, scoreMax: 100, defaultTarget: 80, sections: [{ name: 'Overall', max: 100 }], topics: {} },
};
export const EXAM_DISCLAIMER = 'SCHOLARPATH tracks your preparation. It does not contain official examination questions — use official preparation material for practice content.';

export const DOC_CATEGORIES = ['Transcript', 'Degree certificate', 'Passport', 'CV', 'SOP', 'LOR', 'IELTS result', 'GRE result', 'GMAT result', 'TOEFL/PTE result', 'Internship certificate', 'Employment certificate', 'Research paper', 'Project', 'Financial document', 'Scholarship document', 'Other'];
