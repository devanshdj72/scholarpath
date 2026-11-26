import type { AppSettings } from '../lib/repo';
import { ApplicationTracking, ComparisonPage, ExamMonitoring, GoalsTargetsAdmin, MentorFeedbackAdmin, Overview, RoadmapManagement, StudentDetail, StudentReportsAdmin, StudentsPage, TimetableMonitoring } from '../pages/admin/Admin';
import { AnalyticsPage, StudentDashboard } from '../pages/shared/Analytics';
import { CalendarPage } from '../pages/shared/Calendar';
import { ExamsPage, MocksPage } from '../pages/shared/Exams';
import { FeedbackThread } from '../pages/shared/Feedback';
import { GoalsPage } from '../pages/shared/Goals';
import { JournalPage } from '../pages/shared/Journal';
import { NotificationsPage } from '../pages/shared/Notifications';
import { PlannerPage } from '../pages/shared/Planner';
import { ProfilePage } from '../pages/shared/Profile';
import { ApplicationsPage, DocumentsPage, ResourcesPage, ScholarshipDatabase, ShortlistPage, UniversityDatabase } from '../pages/shared/Records';
import { ScholarshipsPage } from '../pages/shared/Scholarships';
import { RoadmapPage } from '../pages/shared/Roadmap';
import { DiagnosticsPage, SettingsPage } from '../pages/shared/Settings';
import { AdminTransferPage, BackupPage, StudentReportsPage } from '../pages/shared/Transfer';
import { TimetablePage } from '../pages/shared/Timetable';
import { Card, Empty } from '../ui/components';

export type NavItem = { id: string; label: string; icon: string };
export const STUDENT_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' }, { id: 'profile', label: 'My Profile', icon: 'user' }, { id: 'goals', label: 'Goals', icon: 'target' },
  { id: 'planner', label: 'Daily Planner', icon: 'checkSquare' }, { id: 'calendar', label: 'Calendar', icon: 'calendar' }, { id: 'timetable', label: 'Timetable', icon: 'clock' },
  { id: 'roadmap', label: 'Roadmap', icon: 'map' }, { id: 'exams', label: 'Examination Preparation', icon: 'book' }, { id: 'mocks', label: 'Mock Tests', icon: 'trend' },
  { id: 'universities', label: 'University Shortlist', icon: 'school' }, { id: 'scholarships', label: 'Scholarships', icon: 'award' }, { id: 'applications', label: 'Applications', icon: 'send' },
  { id: 'documents', label: 'Documents', icon: 'file' }, { id: 'resources', label: 'Study Resources', icon: 'link' }, { id: 'journal', label: 'Journal', icon: 'pen' },
  { id: 'analytics', label: 'Analytics', icon: 'chart' }, { id: 'reports', label: 'Reports', icon: 'download' }, { id: 'notifications', label: 'Notifications', icon: 'bell' }, { id: 'settings', label: 'Settings', icon: 'settings' },
];
export const ADMIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' }, { id: 'students', label: 'Students', icon: 'users' }, { id: 'comparison', label: 'Student Comparison', icon: 'compare' },
  { id: 'timetable', label: 'Timetable Monitoring', icon: 'calendar' }, { id: 'goals', label: 'Goals and Targets', icon: 'target' }, { id: 'roadmaps', label: 'Roadmap Management', icon: 'map' },
  { id: 'exams', label: 'Examination Monitoring', icon: 'book' }, { id: 'universities', label: 'University Database', icon: 'school' }, { id: 'scholarships', label: 'Scholarship Database', icon: 'award' },
  { id: 'applications', label: 'Application Tracking', icon: 'send' }, { id: 'reports', label: 'Student Reports', icon: 'printer' }, { id: 'transfer', label: 'Import / Export Centre', icon: 'repeat' },
  { id: 'feedback', label: 'Mentor Feedback', icon: 'message' }, { id: 'notifications', label: 'Notifications', icon: 'bell' }, { id: 'settings', label: 'Settings', icon: 'settings' }, { id: 'backup', label: 'Backup and Restore', icon: 'database' },
];

const NotFound = () => <Card><Empty icon="alert" title="Page not found" /></Card>;

export function renderStudent(page: string, sid: string, _s: AppSettings) {
  const P = { sid, mode: 'student' as const };
  switch (page) {
    case 'dashboard': return <StudentDashboard {...P} />;
    case 'profile': return <ProfilePage {...P} />;
    case 'goals': return <GoalsPage {...P} />;
    case 'planner': return <PlannerPage {...P} />;
    case 'calendar': return <CalendarPage {...P} />;
    case 'timetable': return <TimetablePage {...P} />;
    case 'roadmap': return <RoadmapPage {...P} />;
    case 'exams': return <ExamsPage {...P} />;
    case 'mocks': return <MocksPage {...P} />;
    case 'universities': return <ShortlistPage {...P} />;
    case 'scholarships': return <ScholarshipsPage {...P} />;
    case 'applications': return <ApplicationsPage {...P} />;
    case 'documents': return <DocumentsPage {...P} />;
    case 'resources': return <ResourcesPage {...P} />;
    case 'journal': return <JournalPage {...P} />;
    case 'analytics': return <AnalyticsPage {...P} />;
    case 'reports': return <><StudentReportsPage sid={sid} /><Card title="Mentor feedback & my responses"><FeedbackThread sid={sid} /></Card></>;
    case 'notifications': return <NotificationsPage />;
    case 'settings': return <><SettingsPage /><BackupPage /></>;
    case 'diagnostics': return <DiagnosticsPage />;
    default: return <NotFound />;
  }
}

export function renderAdmin(page: string, path: string[], _q: URLSearchParams, _s: AppSettings) {
  switch (page) {
    case 'overview': return <Overview />;
    case 'students': return path[2] ? <StudentDetail sid={path[2]} tab={path[3] || 'overview'} /> : <StudentsPage />;
    case 'comparison': return <ComparisonPage />;
    case 'timetable': return <TimetableMonitoring />;
    case 'goals': return <GoalsTargetsAdmin />;
    case 'roadmaps': return <RoadmapManagement />;
    case 'exams': return <ExamMonitoring />;
    case 'universities': return <UniversityDatabase />;
    case 'scholarships': return <ScholarshipDatabase />;
    case 'applications': return <ApplicationTracking />;
    case 'reports': return <StudentReportsAdmin />;
    case 'transfer': return <AdminTransferPage />;
    case 'feedback': return <MentorFeedbackAdmin />;
    case 'notifications': return <NotificationsPage />;
    case 'settings': return <SettingsPage />;
    case 'backup': return <BackupPage />;
    case 'diagnostics': return <DiagnosticsPage />;
    default: return <NotFound />;
  }
}
