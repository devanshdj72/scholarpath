// SCHOLARPATH — core domain types
export type Role = 'admin' | 'student';
export type ID = string;

export interface Base {
  id: ID;
  studentId?: ID | null; // owner student (null = global / admin-owned)
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null; // soft delete = tombstone so deletions travel in packages
  createdBy?: ID;
  updatedByRole?: Role; // who made the latest change — lets mentor edits to student items travel back
  createdByRole?: Role;
  demo?: boolean;
}

export interface User extends Base {
  loginId: string; // ADMIN001 / STU001
  role: Role;
  name: string;
  active: boolean;
  salt: string;
  iterations: number;
  verifier: string; // PBKDF2 derived verifier (never the password)
  wrappedDek: string; // per-user data key wrapped by password-derived KEK
  recoverySalt?: string;
  wrappedDekRecovery?: string; // same key wrapped by recovery-code-derived KEK
  mustChange: boolean;
  failedAttempts: number;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
}

export type Priority = 'low' | 'medium' | 'high' | 'critical';
export const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'critical'];

export const CATEGORIES = [
  'GMAT', 'GRE', 'IELTS', 'TOEFL', 'PTE', 'Academic learning', 'Mathematics', 'English', 'Research',
  'Technical projects', 'Reading', 'SOP', 'CV', 'LOR', 'University research', 'Scholarship research',
  'Interview preparation', 'Communication', 'Exercise', 'Break', 'Personal development', 'Custom',
] as const;
export type Category = (typeof CATEGORIES)[number];
export const NON_STUDY: string[] = ['Exercise', 'Break'];

export interface StudentProfile extends Base {
  studentId: ID;
  fullName: string;
  intendedProgramme: 'MBA' | 'MS' | 'Other PG' | '';
  programmeDetail?: string;
  targetCountries: string;
  targetIntake: string;
  undergradDegree?: string;
  cgpa?: string;
  graduationYear?: string;
  backlogs?: string;
  projects?: string;
  internships?: string;
  workExperience?: string;
  researchExperience?: string;
  publications?: string;
  achievements?: string;
  extracurriculars?: string;
  leadership?: string;
  budget?: string;
  preferredUniversities?: string;
  // Final success / outcome tracking (Stage 8) — outcome is separate from preparation
  outcomes?: {
    admissionOffer?: boolean;
    fundingSecured?: boolean;
    financialReady?: boolean;
    visaReady?: boolean;
  };
}

export type GoalLevel = 'lifetime' | 'career' | 'academic' | 'annual' | 'quarterly' | 'monthly' | 'weekly';
export const GOAL_LEVELS: GoalLevel[] = ['lifetime', 'career', 'academic', 'annual', 'quarterly', 'monthly', 'weekly'];
export interface Goal extends Base {
  studentId: ID;
  title: string;
  level: GoalLevel;
  specific: string;
  measurement: string;
  successCriteria: string;
  startDate: string;
  deadline: string;
  priority: Priority;
  parentId?: ID | null; // subgoal of
  dependsOn: ID[];
  manualProgress?: number | null; // if not derived from tasks
  status: 'active' | 'achieved' | 'dropped';
  mandatory?: boolean;
}

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'partial' | 'missed' | 'rescheduled' | 'cancelled';
export const TASK_STATUSES: TaskStatus[] = ['pending', 'in_progress', 'completed', 'partial', 'missed', 'rescheduled', 'cancelled'];
export type TaskPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export interface Task extends Base {
  studentId: ID;
  title: string;
  description?: string;
  category: string;
  priority: Priority;
  period: TaskPeriod;
  date: string; // the day/week-start/month-start it belongs to
  deadline: string;
  plannedMinutes: number;
  actualMinutes: number;
  goalId?: ID | null;
  milestoneId?: ID | null;
  status: TaskStatus;
  completionPct?: number; // used for partial
  evidence?: string;
  notes?: string;
  mandatory?: boolean; // admin-assigned, protected from removal
}

export interface Session extends Base {
  studentId: ID;
  seriesId?: ID | null;
  title: string;
  description?: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM
  category: string;
  priority: Priority;
  goalId?: ID | null;
  milestoneId?: ID | null;
  reminderMin?: number | null;
  status: 'planned' | 'completed' | 'partial' | 'missed' | 'cancelled';
  actualStart?: string;
  actualEnd?: string;
  completionPct?: number;
  notes?: string;
}

export interface Series extends Base {
  studentId: ID;
  title: string;
  rule: RecurrenceRule;
  template: Omit<Session, keyof Base | 'date' | 'seriesId' | 'status'>;
}
export interface RecurrenceRule {
  freq: 'daily' | 'weekly' | 'interval' | 'monthly';
  interval?: number; // for 'interval' (every N days)
  weekdays?: number[]; // 0..6 for weekly
  from: string;
  until: string;
}

export interface TimetableTemplate extends Base {
  studentId: ID;
  name: string;
  slots: { weekday: number; start: string; end: string; title: string; category: string }[];
}

// ---------- Roadmaps ----------
export type RoadmapSource = 'template' | 'student' | 'mentor';
export interface RoadmapTemplate extends Base {
  name: string;
  programme: 'MBA' | 'MS' | 'Other PG' | 'Custom';
  description: string;
  stages: { name: string; description?: string; milestones: { title: string; description?: string; priority: Priority; offsetDays: number }[] }[];
}
export interface Roadmap extends Base {
  studentId: ID;
  title: string;
  description?: string;
  source: RoadmapSource; // who built it: applied template, self-created by student, or created by mentor
  templateId?: ID | null;
  startDate: string;
  targetDate?: string;
  primary?: boolean;
  successConditions: { key: string; label: string; kind: 'preparation' | 'outcome'; done: boolean }[];
}
export interface RoadmapStage extends Base {
  studentId: ID;
  roadmapId: ID;
  order: number;
  name: string;
  description?: string;
}
export type MilestoneStatus = 'not_started' | 'in_progress' | 'submitted' | 'completed' | 'blocked';
export interface Milestone extends Base {
  studentId: ID;
  roadmapId: ID;
  stageId: ID;
  title: string;
  description?: string;
  deadline?: string;
  priority: Priority;
  dependsOn: ID[];
  progress: number;
  status: MilestoneStatus;
  locked?: boolean; // mentor-created: student cannot delete / rename
}
export interface Evidence extends Base {
  studentId: ID;
  milestoneId: ID;
  text: string;
  link?: string;
}
export interface MentorReview extends Base {
  studentId: ID;
  targetType: 'milestone' | 'task' | 'goal' | 'general' | 'exam' | 'application';
  targetId?: ID | null;
  decision?: 'approved' | 'rejected' | 'comment';
  comment: string;
}
export interface Feedback extends Base {
  studentId: ID;
  reviewId?: ID | null; // student's response to a mentor review
  message: string;
  fromRole: Role;
}

// ---------- Exams ----------
export interface Exam extends Base {
  studentId: ID;
  name: string;
  preset: string;
  sections: { name: string; max: number }[];
  scoreMin: number;
  scoreMax: number;
  targetScore: number;
  examDate?: string;
  notes?: string;
}
export interface ExamTopic extends Base {
  studentId: ID;
  examId: ID;
  section: string;
  topic: string;
  subtopic?: string;
  status: 'not_started' | 'learning' | 'practising' | 'confident';
  confidence: number; // 0-100
  resources?: string;
  nextRevision?: string;
}
export interface MockTest extends Base {
  studentId: ID;
  examId: ID;
  date: string;
  source: string;
  total: number;
  sectionScores: Record<string, number>;
  accuracy?: number;
  minutes?: number;
  weakAreas?: string;
  notes?: string;
}

// ---------- Universities / Scholarships / Applications ----------
export interface University extends Base {
  university: string;
  country: string;
  city?: string;
  programme: string;
  degree?: string;
  duration?: string;
  tuition?: string;
  livingCosts?: string;
  entryRequirements?: string;
  examRequirements?: string;
  englishRequirements?: string;
  deadline?: string;
  scholarshipOptions?: string;
  website?: string;
  notes?: string;
}
export interface Shortlist extends Base {
  studentId: ID;
  universityId: ID;
  category: 'ambitious' | 'target' | 'safe';
  notes?: string;
}
export interface Scholarship extends Base {
  name: string;
  provider: string;
  country?: string;
  university?: string;
  eligibility?: string;
  amount?: string;
  funding: 'full' | 'partial';
  deadline?: string;
  documents?: string;
  url?: string;
  libraryKey?: string; // built-in library entry this record mirrors
}
export interface ScholarshipApp extends Base {
  studentId: ID;
  scholarshipId: ID;
  status: 'researching' | 'preparing' | 'submitted' | 'interview' | 'awarded' | 'rejected' | 'withdrawn';
  result?: string;
  notes?: string;
  checklist?: Record<string, boolean>; // tests, documents, essays, references
  targetDeadline?: string;
  submittedOn?: string;
  interviewDate?: string;
  amountAwarded?: string;
  nextStep?: string;
}
export interface UniApp extends Base {
  studentId: ID;
  universityId?: ID | null;
  university: string;
  programme: string;
  intake: string;
  deadline?: string;
  checklist: { cv: boolean; sop: boolean; lor: boolean; transcript: boolean; testScores: boolean };
  submitted: boolean;
  interview: 'none' | 'invited' | 'done';
  admissionResult: 'pending' | 'admit' | 'reject' | 'waitlist';
  scholarshipResult?: string;
  notes?: string;
}

export interface DocumentRec extends Base {
  studentId: ID;
  title: string;
  category: string;
  uploadDate: string;
  expiryDate?: string;
  verification: 'unverified' | 'self_checked' | 'mentor_verified';
  relatedUniversity?: string;
  relatedScholarship?: string;
  notes?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileEnc?: { iv: string; ct: string } | null; // encrypted with the owner's data key
}

export interface Resource extends Base {
  studentId: ID;
  title: string;
  category: string;
  url?: string;
  notes?: string;
  status: 'to_read' | 'in_progress' | 'done';
}

export interface JournalEntry extends Base {
  studentId: ID;
  date: string;
  mood: number;
  title: string;
  enc: { iv: string; ct: string }; // body encrypted with the user's data key
}

export interface NotificationRec extends Base {
  studentId?: ID | null;
  forRole: Role;
  title: string;
  body: string;
  read: boolean;
  link?: string;
}

export interface ActivityLog extends Base {
  studentId?: ID | null;
  actor: ID;
  action: string;
  detail?: string;
}

export interface ImportHistory extends Base {
  packageId: string;
  kind: string;
  studentId?: ID | null;
  fileName: string;
  exportedAt: string;
  summary: Record<string, { added: number; updated: number; unchanged: number; conflicts: number; rejected: number }>;
  conflictPolicy: string;
  importedBy: ID;
}
export interface ExportHistory extends Base {
  packageId: string;
  kind: string;
  mode: 'full' | 'incremental';
  studentId?: ID | null;
  recordCount: number;
  since?: string | null;
  version?: number;
}

export interface SettingRec extends Base {
  value: unknown;
}
