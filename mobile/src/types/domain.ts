export type UserRole = 'ADMIN' | 'INSTITUTION_MANAGER' | 'MONITOR';

export type TrainingSessionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type SessionImage = {
  id: string;
  originalName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileSizeBytes: number;
  uploadedAt: string;
  sessionId: string;
};

export type AnalysisStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type SessionAnalysis = {
  id: string;
  status: AnalysisStatus;
  peopleCount: number | null;
  imageQualityScore: number | null;
  results: unknown;
  summary: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
  imageId: string;
  image: SessionImage;
};

export type TrainingSession = {
  id: string;
  title: string;
  courseName: string;
  jobRole: string | null;
  trainerName: string | null;
  startTime: string;
  endTime: string;
  status: TrainingSessionStatus;
  classroomId: string;
  createdAt: string;
  updatedAt: string;
};

const trainingSessionStatuses = new Set<TrainingSessionStatus>([
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
]);
const analysisStatuses = new Set<AnalysisStatus>(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED']);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSessionImage(value: unknown): value is SessionImage {
  if (!value || typeof value !== 'object') return false;
  const image = value as Record<string, unknown>;
  return typeof image.id === 'string'
    && uuidPattern.test(image.id)
    && typeof image.originalName === 'string'
    && ['image/jpeg', 'image/png', 'image/webp'].includes(String(image.mimeType))
    && typeof image.fileSizeBytes === 'number'
    && Number.isSafeInteger(image.fileSizeBytes)
    && image.fileSizeBytes > 0
    && typeof image.uploadedAt === 'string'
    && !Number.isNaN(Date.parse(image.uploadedAt))
    && typeof image.sessionId === 'string'
    && uuidPattern.test(image.sessionId);
}

export function isSessionAnalysis(value: unknown): value is SessionAnalysis {
  if (!value || typeof value !== 'object') return false;
  const analysis = value as Record<string, unknown>;
  return typeof analysis.id === 'string'
    && uuidPattern.test(analysis.id)
    && typeof analysis.status === 'string'
    && analysisStatuses.has(analysis.status as AnalysisStatus)
    && (analysis.peopleCount === null || (Number.isSafeInteger(analysis.peopleCount) && Number(analysis.peopleCount) >= 0))
    && (analysis.imageQualityScore === null || (typeof analysis.imageQualityScore === 'number' && Number.isFinite(analysis.imageQualityScore)))
    && (analysis.summary === null || typeof analysis.summary === 'string')
    && (analysis.errorMessage === null || typeof analysis.errorMessage === 'string')
    && typeof analysis.createdAt === 'string'
    && !Number.isNaN(Date.parse(analysis.createdAt))
    && (analysis.completedAt === null || (typeof analysis.completedAt === 'string' && !Number.isNaN(Date.parse(analysis.completedAt))))
    && typeof analysis.imageId === 'string'
    && uuidPattern.test(analysis.imageId)
    && isSessionImage(analysis.image);
}

export function isTrainingSession(value: unknown): value is TrainingSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Record<string, unknown>;
  return typeof session.id === 'string'
    && uuidPattern.test(session.id)
    && typeof session.title === 'string'
    && typeof session.courseName === 'string'
    && (typeof session.jobRole === 'string' || session.jobRole === null)
    && (typeof session.trainerName === 'string' || session.trainerName === null)
    && typeof session.startTime === 'string'
    && !Number.isNaN(Date.parse(session.startTime))
    && typeof session.endTime === 'string'
    && !Number.isNaN(Date.parse(session.endTime))
    && typeof session.status === 'string'
    && trainingSessionStatuses.has(session.status as TrainingSessionStatus)
    && typeof session.classroomId === 'string'
    && uuidPattern.test(session.classroomId)
    && typeof session.createdAt === 'string'
    && typeof session.updatedAt === 'string';
}

export type AuthenticatedUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  institutionId: string | null;
};

export type LoginResponse = {
  success: true;
  message: string;
  token: string;
  data: AuthenticatedUser;
};

export type CurrentUserResponse = {
  success: true;
  message: string;
  data: AuthenticatedUser;
};

export type AuthState =
  | { status: 'initializing'; user: null; token: null; message: null }
  | { status: 'unauthenticated'; user: null; token: null; message: string | null }
  | { status: 'authenticated'; user: AuthenticatedUser; token: string; message: null };
