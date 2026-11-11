import api from '../utils/api';
import type {
  ActivityItem,
  CreateOperatorInput,
  Operator,
  OperatorCredentials,
  OperatorList,
  PermissionDef,
} from '../types/operator';

// Backend wraps every response as { success, data }.
const unwrap = <T,>(res: { data: { data: T } }): T => res.data.data;

export const operatorService = {
  permissions: async () => unwrap<PermissionDef[]>(await api.get('operators/permissions')),

  list: async (params: { status?: string; search?: string; page?: number; limit?: number } = {}) =>
    unwrap<OperatorList>(await api.get('operators', { params })),

  create: async (body: CreateOperatorInput) =>
    unwrap<{ operator: Operator; credentials: OperatorCredentials }>(await api.post('operators', body)),

  update: async (id: string, body: { name?: string; contactEmail?: string | null; contactPhone?: string | null }) =>
    unwrap<Operator>(await api.patch(`operators/${id}`, body)),

  setPermissions: async (id: string, permissions: string[]) =>
    unwrap<{ permissions: string[] }>(await api.put(`operators/${id}/permissions`, { permissions })),

  setStatus: async (id: string, isActive: boolean, reason?: string) =>
    unwrap<Operator>(await api.patch(`operators/${id}/status`, { isActive, reason })),

  resetPassword: async (id: string) =>
    unwrap<{ temporaryPassword: string; username: string }>(await api.post(`operators/${id}/reset-password`, {})),

  remove: async (id: string) => unwrap<{ message: string }>(await api.delete(`operators/${id}`)),

  activity: async (id: string, page = 1) =>
    unwrap<{ items: ActivityItem[]; pagination: { total: number; pages: number } }>(
      await api.get(`operators/${id}/activity`, { params: { page, limit: 15 } })
    ),
};

export const apiErrorMessage = (e: any, fallback = 'Something went wrong') =>
  e?.response?.data?.message ||
  e?.response?.data?.error?.fields?.[0]?.message ||
  e?.message ||
  fallback;
