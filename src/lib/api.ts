import type {
  AccountingEntry,
  AccountingEntryType,
  AttendanceRecord,
  AttendanceStatus,
  BuyerInquiry,
  BuyerInquiryStatus,
  FactoryFeedPost,
  FactorySettings,
  FeedPostCategory,
  OwnerProfile,
  ProductionOrderItem,
  QualityLogItem,
  RolePermissions,
  ScheduleEventItem,
  UserAccount,
  UserRole,
  WorkerProfile,
} from '../types/factory';

export interface OverviewResponse {
  hasAdmin: boolean;
  bootstrapPasscodeRequired: boolean;
  storageMode: 'mongodb' | 'preview';
  storageWarning?: string | null;
  settings?: FactorySettings;
  metrics: {
    totalWorkersCount: number;
    activeWorkforceCount: number;
    pendingCvReviewCount: number;
    presentTodayCount: number;
    todayLoggedCount: number;
    activeOrdersCount: number;
    totalTargetPcs: number;
    totalCompletedPcs: number;
    avgEfficiencyPct: number;
  };
  schedules: ScheduleEventItem[];
  orders: Omit<ProductionOrderItem, 'merchandiser' | 'notes' | 'createdAt' | 'updatedAt'>[];
}

export interface AuthSessionResponse {
  token: string;
  user: UserAccount;
  permissions: RolePermissions;
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  const rawText = await res.text();
  let data: any = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    if (typeof data?.error === 'string' && data.error.trim()) {
      throw new Error(data.error);
    }
    if (res.status === 403) {
      throw new Error(
        'Access blocked by preview proxy (403). Reload the Preview or open the app in your mobile browser / Vercel URL and try again.'
      );
    }
    throw new Error(`Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getOverview: (retry = false) =>
    request<OverviewResponse>(`/api/overview${retry ? '?retry=1' : ''}`),

  bootstrapAdmin: (body: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    bootstrapPasscode?: string;
  }) =>
    request<AuthSessionResponse>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  recoverAdmin: (body: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    bootstrapPasscode: string;
  }) =>
    request<AuthSessionResponse>('/api/auth/recover-admin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (identifier: string, password: string) =>
    request<AuthSessionResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  requestAccess: (body: {
    username: string;
    email: string;
    fullName: string;
    designation: string;
    password: string;
  }) =>
    request<{ message: string }>('/api/auth/request-access', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getMe: (token: string) =>
    request<{ user: UserAccount; permissions: RolePermissions }>('/api/auth/me', {}, token),

  // Admin Users
  listUsers: (token: string) => request<{ users: UserAccount[] }>('/api/users', {}, token),

  createUser: (
    token: string,
    body: {
      username: string;
      email: string;
      fullName: string;
      designation: string;
      role: UserRole;
      status: 'active' | 'pending' | 'suspended';
      password: string;
    }
  ) =>
    request<{ user: UserAccount }>(
      '/api/users',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateUser: (
    token: string,
    id: string,
    patch: Partial<{
      fullName: string;
      email: string;
      designation: string;
      role: UserRole;
      status: 'active' | 'pending' | 'suspended';
      password: string;
    }>
  ) =>
    request<{ user: UserAccount }>(
      `/api/users/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(patch) },
      token
    ),

  deleteUser: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/users/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Workers
  listWorkers: (
    token: string,
    filters?: { search?: string; designation?: string; salaryCategory?: string }
  ) => {
    const params = new URLSearchParams();
    if (filters?.search) params.set('search', filters.search);
    if (filters?.designation && filters.designation !== 'All') {
      params.set('designation', filters.designation);
    }
    if (filters?.salaryCategory && filters.salaryCategory !== 'All') {
      params.set('salaryCategory', filters.salaryCategory);
    }
    const qs = params.toString();
    return request<{ workers: WorkerProfile[] }>(
      `/api/workers${qs ? `?${qs}` : ''}`,
      {},
      token
    );
  },

  createWorker: (
    token: string,
    body: Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>
  ) =>
    request<{ worker: WorkerProfile }>(
      '/api/workers',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateWorker: (
    token: string,
    id: string,
    patch: Partial<Omit<WorkerProfile, 'id' | 'createdAt' | 'updatedAt'>>
  ) =>
    request<{ worker: WorkerProfile }>(
      `/api/workers/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteWorker: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/workers/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Schedules
  listSchedules: () => request<{ schedules: ScheduleEventItem[] }>('/api/schedules'),

  createSchedule: (
    token: string,
    body: Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>
  ) =>
    request<{ schedule: ScheduleEventItem }>(
      '/api/schedules',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateSchedule: (
    token: string,
    id: string,
    patch: Partial<Omit<ScheduleEventItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) =>
    request<{ schedule: ScheduleEventItem }>(
      `/api/schedules/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteSchedule: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/schedules/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Orders
  listOrders: (token: string) =>
    request<{ orders: ProductionOrderItem[] }>('/api/orders', {}, token),

  createOrder: (
    token: string,
    body: Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>
  ) =>
    request<{ order: ProductionOrderItem }>(
      '/api/orders',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateOrder: (
    token: string,
    id: string,
    patch: Partial<Omit<ProductionOrderItem, 'id' | 'createdAt' | 'updatedAt'>>
  ) =>
    request<{ order: ProductionOrderItem }>(
      `/api/orders/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteOrder: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/orders/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Attendance & Overtime
  listAttendance: (token: string, monthKey: string) =>
    request<{ records: AttendanceRecord[] }>(
      `/api/attendance?monthKey=${encodeURIComponent(monthKey)}`,
      {},
      token
    ),

  upsertAttendance: (
    token: string,
    body: {
      workerId: string;
      employeeId: string;
      workerName: string;
      designation: string;
      salaryCategory: string;
      dateKey: string;
      status: AttendanceStatus;
      overtimeHours: number;
      notes: string;
    }
  ) =>
    request<{ record: AttendanceRecord }>(
      '/api/attendance',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  bulkUpsertAttendance: (
    token: string,
    entries: Array<{
      workerId: string;
      employeeId: string;
      workerName: string;
      designation: string;
      salaryCategory: string;
      dateKey: string;
      status: AttendanceStatus;
      overtimeHours: number;
      notes: string;
    }>
  ) =>
    request<{ records: AttendanceRecord[] }>(
      '/api/attendance/bulk',
      { method: 'POST', body: JSON.stringify({ entries }) },
      token
    ),

  deleteAttendance: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/attendance/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Company Income & Expense Accounting Ledger
  listAccounting: (
    token: string,
    filters?: {
      dateKey?: string;
      monthKey?: string;
      year?: number;
      type?: AccountingEntryType;
      category?: string;
      search?: string;
    }
  ) => {
    const params = new URLSearchParams();
    if (filters?.dateKey) params.set('dateKey', filters.dateKey);
    if (filters?.monthKey) params.set('monthKey', filters.monthKey);
    if (filters?.year) params.set('year', String(filters.year));
    if (filters?.type) params.set('type', filters.type);
    if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return request<{
      entries: AccountingEntry[];
      summary: { totalIncomeBdt: number; totalExpenseBdt: number; netBalanceBdt: number };
    }>(`/api/accounting${qs ? `?${qs}` : ''}`, {}, token);
  },

  createAccounting: (
    token: string,
    body: {
      type: AccountingEntryType;
      dateKey: string;
      title: string;
      category: string;
      amountBdt: number;
      notes: string;
    }
  ) =>
    request<{ entry: AccountingEntry }>(
      '/api/accounting',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateAccounting: (
    token: string,
    id: string,
    patch: Partial<{
      type: AccountingEntryType;
      dateKey: string;
      title: string;
      category: string;
      amountBdt: number;
      notes: string;
    }>
  ) =>
    request<{ entry: AccountingEntry }>(
      `/api/accounting/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteAccounting: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/accounting/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Factory Settings (Admin)
  getSettings: () => request<{ settings: FactorySettings }>('/api/settings'),

  updateSettings: (token: string, patch: Partial<FactorySettings>) =>
    request<{ settings: FactorySettings }>(
      '/api/settings',
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  // Quality Inspection Logs
  listQualityLogs: (token: string) =>
    request<{ logs: QualityLogItem[] }>('/api/quality-logs', {}, token),

  createQualityLog: (
    token: string,
    body: Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
  ) =>
    request<{ log: QualityLogItem }>(
      '/api/quality-logs',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateQualityLog: (
    token: string,
    id: string,
    patch: Partial<
      Omit<QualityLogItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
    >
  ) =>
    request<{ log: QualityLogItem }>(
      `/api/quality-logs/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteQualityLog: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/quality-logs/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Managing Directors / Owners
  listOwners: (token?: string | null) =>
    request<{ owners: OwnerProfile[] }>('/api/owners', {}, token ?? undefined),

  createOwner: (
    token: string,
    body: Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>
  ) =>
    request<{ owner: OwnerProfile }>(
      '/api/owners',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateOwner: (
    token: string,
    id: string,
    patch: Partial<Omit<OwnerProfile, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>
  ) =>
    request<{ owner: OwnerProfile }>(
      `/api/owners/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteOwner: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/owners/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  // Factory Feed Posts
  listFeedPosts: (category?: string, departmentTag?: string) => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.set('category', category);
    if (departmentTag && departmentTag !== 'All') params.set('departmentTag', departmentTag);
    const qs = params.toString();
    return request<{ posts: FactoryFeedPost[] }>(`/api/feed-posts${qs ? `?${qs}` : ''}`);
  },

  createFeedPost: (
    token: string,
    body: Omit<
      FactoryFeedPost,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'createdBy'
      | 'updatedBy'
      | 'likesCount'
      | 'celebrationsCount'
      | 'authorName'
      | 'authorRole'
    >
  ) =>
    request<{ post: FactoryFeedPost }>(
      '/api/feed-posts',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateFeedPost: (
    token: string,
    id: string,
    patch: Partial<Omit<FactoryFeedPost, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>>
  ) =>
    request<{ post: FactoryFeedPost }>(
      `/api/feed-posts/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteFeedPost: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/feed-posts/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),

  likeFeedPost: (id: string) =>
    request<{ likesCount: number }>(`/api/feed-posts/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    }),

  celebrateFeedPost: (id: string) =>
    request<{ celebrationsCount: number }>(`/api/feed-posts/${encodeURIComponent(id)}/celebrate`, {
      method: 'POST',
    }),

  // Confidential Buyer Inquiries & Orders
  submitBuyerInquiry: (
    body: Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber' | 'status'>
  ) =>
    request<{ ok: boolean; inquiryNumber: string; message: string }>('/api/buyer-inquiries', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listBuyerInquiries: (token: string, status?: string) => {
    const qs = status && status !== 'All' ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ inquiries: BuyerInquiry[] }>(`/api/buyer-inquiries${qs}`, {}, token);
  },

  updateBuyerInquiry: (
    token: string,
    id: string,
    patch: Partial<Omit<BuyerInquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'>>
  ) =>
    request<{ inquiry: BuyerInquiry }>(
      `/api/buyer-inquiries/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(patch) },
      token
    ),

  deleteBuyerInquiry: (token: string, id: string) =>
    request<{ deleted: boolean }>(
      `/api/buyer-inquiries/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    ),
};
