import type { TrainingSession } from '../types/domain';

export type WeeklyActivityDay = {
  dateKey: string;
  label: string;
  shortDate: string;
  count: number;
  isToday: boolean;
};

export type CourseDistribution = {
  courseName: string;
  count: number;
};

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function getDashboardMetrics(sessions: TrainingSession[], now: Date = new Date()) {
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mondayOffset = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - mondayOffset);

  const dayCounts = new Map<string, number>();
  for (let index = 0; index < 7; index += 1) {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + index);
    dayCounts.set(dateKey(day), 0);
  }

  const courseCounts = new Map<string, number>();
  for (const session of sessions) {
    const startsAt = new Date(session.startTime);
    if (!Number.isNaN(startsAt.getTime())) {
      const key = dateKey(startsAt);
      if (dayCounts.has(key)) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }
    const course = session.courseName.trim() || 'Unspecified course';
    courseCounts.set(course, (courseCounts.get(course) ?? 0) + 1);
  }

  const weeklyActivity: WeeklyActivityDay[] = Array.from(dayCounts, ([key, count]) => {
    const [year, month, day] = key.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return {
      dateKey: key,
      label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date),
      shortDate: new Intl.DateTimeFormat(undefined, { day: 'numeric' }).format(date),
      count,
      isToday: key === dateKey(now),
    };
  });

  const courseDistribution: CourseDistribution[] = Array.from(courseCounts, ([courseName, count]) => ({ courseName, count }))
    .sort((a, b) => b.count - a.count || a.courseName.localeCompare(b.courseName));

  const startedSessions = [...sessions]
    .filter((session) => Date.parse(session.startTime) <= now.getTime())
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));
  const upcomingSessions = [...sessions]
    .filter((session) => session.status === 'SCHEDULED' && Date.parse(session.startTime) > now.getTime())
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));

  return {
    totalSessions: sessions.length,
    completedSessions: sessions.filter((session) => session.status === 'COMPLETED').length,
    activeSessions: sessions.filter((session) => session.status === 'IN_PROGRESS').length,
    upcomingSessions: upcomingSessions.length,
    weeklyActivity,
    courseDistribution,
    recentSessions: (startedSessions.length ? startedSessions : upcomingSessions).slice(0, 3),
    recentHeading: startedSessions.length ? 'Recent sessions' : 'Upcoming sessions',
  };
}
