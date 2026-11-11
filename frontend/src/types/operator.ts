export interface PermissionDef {
  key: string;
  group: string;
  label: string;
  description: string;
  default: boolean;
  sensitive: boolean;
}

export interface Operator {
  id: string;
  name: string;
  username: string;
  contactEmail: string | null;
  contactPhone: string | null;
  permissions: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  deactivatedAt: string | null;
  deactivationReason: string | null;
}

export interface OperatorList {
  items: Operator[];
  summary: { active: number; inactive: number };
  pagination: { page: number; limit: number; total: number; pages: number };
}

export interface OperatorCredentials {
  username: string;
  temporaryPassword: string;
}

export interface CreateOperatorInput {
  name: string;
  username: string;
  password?: string;
  contactEmail?: string;
  contactPhone?: string;
  permissions: string[];
}

export interface ActivityItem {
  _id: string;
  entityType: string;
  action: string;
  createdAt: string;
}
