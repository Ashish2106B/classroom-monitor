import { apiRequest, ApiError } from './apiClient';

export type ClassroomSummary = {
  id: string;
  name: string;
  roomNumber: string | null;
  capacity: number | null;
  description: string | null;
  institutionId: string;
  createdAt: string;
  updatedAt: string;
};

type ClassroomListResponse = {
  success: true;
  message: string;
  data: ClassroomSummary[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isClassroom(value: unknown): value is ClassroomSummary {
  if (!value || typeof value !== 'object') return false;
  const classroom = value as Record<string, unknown>;
  return typeof classroom.id === 'string'
    && uuidPattern.test(classroom.id)
    && typeof classroom.name === 'string'
    && (classroom.roomNumber === null || typeof classroom.roomNumber === 'string')
    && (classroom.capacity === null || (Number.isSafeInteger(classroom.capacity) && Number(classroom.capacity) >= 0))
    && (classroom.description === null || typeof classroom.description === 'string')
    && typeof classroom.institutionId === 'string'
    && uuidPattern.test(classroom.institutionId)
    && typeof classroom.createdAt === 'string'
    && !Number.isNaN(Date.parse(classroom.createdAt))
    && typeof classroom.updatedAt === 'string'
    && !Number.isNaN(Date.parse(classroom.updatedAt));
}

export async function getClassrooms(token: string, onUnauthorized?: () => void | Promise<void>): Promise<ClassroomSummary[]> {
  const payload = await apiRequest<ClassroomListResponse>('/classrooms', { token, onUnauthorized });
  if (!payload?.success || !Array.isArray(payload.data) || !payload.data.every(isClassroom)) {
    throw new ApiError('The server returned unexpected classroom data.', 'invalid-response');
  }
  return payload.data;
}
