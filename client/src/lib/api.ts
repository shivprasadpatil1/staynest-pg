export type UserRole = 'owner' | 'manager' | 'tenant';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
}

export interface AuthResponse {
  success: boolean;
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

// In production the frontend (Vercel) and backend (Render) are on different
// domains, so VITE_API_URL must point at the backend, e.g.
// VITE_API_URL=https://staynest-api.onrender.com
// Locally it stays empty and the Vite proxy forwards /api to localhost:5000.
const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(apiUrl(path), {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = (await response.json().catch(() => ({}))) as {
    message?: string;
  } & T;
  if (!response.ok) {
    throw new Error(data.message ?? 'Something went wrong');
  }
  return data;
}

export function login(email: string, password: string): Promise<AuthResponse> {
  return request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function register(
  name: string,
  email: string,
  password: string,
): Promise<AuthResponse> {
  return request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
}

function accessToken(): string | null {
  try {
    const raw = localStorage.getItem('staynest-auth');
    if (!raw) return null;
    return (JSON.parse(raw) as { state?: { accessToken?: string } }).state
      ?.accessToken ?? null;
  } catch {
    return null;
  }
}

async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = accessToken();
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string } & T;
  if (!response.ok) throw new Error(data.message ?? 'Something went wrong');
  return data;
}

export interface PropertyStats {
  totalRooms: number;
  totalBeds: number;
  vacantBeds: number;
  occupiedBeds: number;
  occupancyPercent: number;
}

export interface Property {
  _id: string;
  name: string;
  city: string;
  area: string;
  address?: string;
  amenities: string[];
  rentDueDay: number;
  graceDays: number;
  lateFeePerDay: number;
  noticePeriodDays: number;
  reminderSettings: { beforeDue: boolean; onDue: boolean; overdue: boolean };
  stats?: PropertyStats;
}

export type BedStatus = 'vacant' | 'occupied' | 'maintenance';

export interface Bed {
  _id: string;
  label: string;
  status: BedStatus;
  tenantId?: string;
}

export interface Room {
  _id: string;
  propertyId: string;
  floor: number;
  roomNumber: string;
  capacity: number;
  rentPerBed: number;
  beds: Bed[];
}

export interface CreatePropertyInput {
  name: string;
  city: string;
  area: string;
  address?: string;
  amenities: string[];
}

export interface CreateRoomInput {
  floor: number;
  roomNumber: string;
  capacity: number;
  rentPerBed: number;
}

export async function listProperties(): Promise<Property[]> {
  const data = await authRequest<{ properties: Property[] }>('/api/properties');
  return data.properties;
}

export async function createProperty(input: CreatePropertyInput): Promise<Property> {
  const data = await authRequest<{ property: Property }>('/api/properties', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.property;
}

export async function listRooms(propertyId: string): Promise<Room[]> {
  const data = await authRequest<{ rooms: Room[] }>(
    `/api/properties/${propertyId}/rooms`,
  );
  return data.rooms;
}

export async function createRoom(
  propertyId: string,
  input: CreateRoomInput,
): Promise<Room> {
  const data = await authRequest<{ room: Omit<Room, 'beds'>; beds: Bed[] }>(
    `/api/properties/${propertyId}/rooms`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  return { ...data.room, beds: data.beds };
}

export async function updateBedStatus(
  bedId: string,
  status: 'vacant' | 'maintenance',
): Promise<Bed> {
  const data = await authRequest<{ bed: Bed }>(`/api/beds/${bedId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return data.bed;
}

export async function deleteRoom(propertyId: string, roomId: string): Promise<void> {
  await authRequest(`/api/properties/${propertyId}/rooms/${roomId}`, {
    method: 'DELETE',
  });
}

export type TenantStatus = 'active' | 'notice' | 'left';

export interface CurrentAllocation {
  _id: string;
  monthlyRent: number;
  startDate: string;
  roomNumber?: string;
  floor?: number;
  bedLabel?: string;
  bedId: string;
}

export interface Tenant {
  _id: string;
  propertyId: string;
  userId?: string;
  name: string;
  phone: string;
  email?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  depositAmount: number;
  joiningDate: string;
  status: TenantStatus;
  expectedLeaveDate?: string;
  currentAllocation: CurrentAllocation | null;
}

export interface CreateTenantInput {
  name: string;
  phone: string;
  email?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  depositAmount: number;
  joiningDate: string;
  bedId: string;
  monthlyRent?: number;
}

export async function listTenants(propertyId?: string): Promise<Tenant[]> {
  const query = propertyId ? `?propertyId=${propertyId}` : '';
  const data = await authRequest<{ tenants: Tenant[] }>(`/api/tenants${query}`);
  return data.tenants;
}

export async function createTenant(input: CreateTenantInput): Promise<Tenant> {
  const data = await authRequest<{ tenant: Omit<Tenant, 'currentAllocation'> }>(
    '/api/tenants',
    { method: 'POST', body: JSON.stringify(input) },
  );
  return { ...data.tenant, currentAllocation: null };
}

export async function updateTenantStatus(
  tenantId: string,
  status: 'active' | 'notice',
): Promise<void> {
  await authRequest(`/api/tenants/${tenantId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function transferTenant(tenantId: string, newBedId: string): Promise<void> {
  await authRequest(`/api/tenants/${tenantId}/transfer`, {
    method: 'POST',
    body: JSON.stringify({ newBedId, transferDate: new Date().toISOString() }),
  });
}

export async function moveOutTenant(tenantId: string): Promise<void> {
  await authRequest(`/api/tenants/${tenantId}/move-out`, {
    method: 'POST',
    body: JSON.stringify({ moveOutDate: new Date().toISOString() }),
  });
}

export type BillStatus = 'pending' | 'partial' | 'paid' | 'overdue';
export type PaymentMode = 'cash' | 'upi' | 'bank' | 'online';

export interface RentBill {
  _id: string;
  tenantId: string;
  tenantName?: string;
  tenantPhone?: string;
  roomNumber?: string;
  bedLabel?: string;
  month: string;
  dueDate: string;
  rentAmount: number;
  previousBalance: number;
  lateFee: number;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  totalPayable: number;
  status: BillStatus;
}

export interface BillingSummary {
  totalBilled: number;
  totalCollected: number;
  totalPending: number;
  totalLateFee: number;
  overdueCount: number;
  collectionPercent: number;
}

export async function generateBills(
  propertyId: string,
  month: string,
): Promise<{ created: number; skipped: number; message: string }> {
  return authRequest('/api/billing/generate', {
    method: 'POST',
    body: JSON.stringify({ propertyId, month }),
  });
}

export async function listBills(
  propertyId: string,
  month: string,
): Promise<{ bills: RentBill[]; summary: BillingSummary }> {
  return authRequest(
    `/api/billing/bills?propertyId=${propertyId}&month=${month}`,
  );
}

export async function recordPayment(
  billId: string,
  amount: number,
  mode: PaymentMode,
): Promise<{ payment: { _id: string; receiptNumber: string }; bill: RentBill }> {
  return authRequest(`/api/billing/bills/${billId}/payments`, {
    method: 'POST',
    body: JSON.stringify({ amount, mode, paidAt: new Date().toISOString() }),
  });
}

export type ExpenseCategory =
  | 'food'
  | 'staff'
  | 'electricity'
  | 'maintenance'
  | 'internet'
  | 'water'
  | 'other';

export interface Expense {
  _id: string;
  propertyId: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
}

export async function listExpenses(
  propertyId: string,
  month: string,
): Promise<{ expenses: Expense[]; summary: { total: number; byCategory: Record<string, number> } }> {
  return authRequest(`/api/expenses?propertyId=${propertyId}&month=${month}`);
}

export async function createExpense(input: {
  propertyId: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
}): Promise<Expense> {
  const data = await authRequest<{ expense: Expense }>('/api/expenses', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.expense;
}

export async function deleteExpense(expenseId: string): Promise<void> {
  await authRequest(`/api/expenses/${expenseId}`, { method: 'DELETE' });
}

export interface DashboardData {
  property: { _id: string; name: string; area: string; city: string };
  month: string;
  occupancy: {
    totalRooms: number;
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    maintenanceBeds: number;
    occupancyPercent: number;
  };
  tenants: { active: number; notice: number };
  complaints: { open: number };
  billing: {
    totalBilled: number;
    totalCollected: number;
    totalPending: number;
    overdueCount: number;
    collectionPercent: number;
  };
  expenses: { total: number; byCategory: Record<string, number> };
  profit: number;
  monthlyCollection: { month: string; amount: number }[];
  attention: { tenantName?: string; balance: number; dueDate: string }[];
}

export async function getDashboard(
  propertyId: string,
  month: string,
): Promise<DashboardData> {
  const data = await authRequest<{ dashboard: DashboardData }>(
    `/api/dashboard?propertyId=${propertyId}&month=${month}`,
  );
  return data.dashboard;
}

export type ComplaintCategory =
  | 'plumbing'
  | 'electrical'
  | 'internet'
  | 'food'
  | 'cleaning'
  | 'other';
export type ComplaintPriority = 'low' | 'medium' | 'high';
export type ComplaintStatus = 'open' | 'in_progress' | 'resolved';

export interface Complaint {
  _id: string;
  propertyId: string;
  tenantId?: string;
  tenantName?: string;
  roomNumber?: string;
  title: string;
  description?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assignedToName?: string;
  comments: { authorName: string; text: string; createdAt: string }[];
  resolutionHours: number | null;
  createdAt: string;
}

export interface ComplaintSummary {
  open: number;
  inProgress: number;
  resolved: number;
  avgResolutionHours: number | null;
}

export async function listComplaints(
  propertyId: string,
): Promise<{ complaints: Complaint[]; summary: ComplaintSummary }> {
  return authRequest(`/api/community/complaints?propertyId=${propertyId}`);
}

export async function createComplaint(input: {
  propertyId: string;
  tenantId?: string;
  title: string;
  description?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
}): Promise<Complaint> {
  const data = await authRequest<{ complaint: Complaint }>('/api/community/complaints', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.complaint;
}

export async function updateComplaintStatus(
  complaintId: string,
  status: ComplaintStatus,
): Promise<void> {
  await authRequest(`/api/community/complaints/${complaintId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function assignComplaintToMe(complaintId: string): Promise<void> {
  await authRequest(`/api/community/complaints/${complaintId}/assign-me`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function addComplaintComment(
  complaintId: string,
  text: string,
): Promise<void> {
  await authRequest(`/api/community/complaints/${complaintId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export interface Notice {
  _id: string;
  propertyId?: string;
  title: string;
  message: string;
  audience: 'all' | 'tenants' | 'managers';
  isPinned: boolean;
  expiresAt?: string;
  createdAt: string;
}

export async function listNotices(propertyId: string): Promise<Notice[]> {
  const data = await authRequest<{ notices: Notice[] }>(
    `/api/community/notices?propertyId=${propertyId}`,
  );
  return data.notices;
}

export async function createNotice(input: {
  propertyId?: string;
  title: string;
  message: string;
  isPinned: boolean;
}): Promise<Notice> {
  const data = await authRequest<{ notice: Notice }>('/api/community/notices', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.notice;
}

export async function deleteNotice(noticeId: string): Promise<void> {
  await authRequest(`/api/community/notices/${noticeId}`, { method: 'DELETE' });
}

export interface MessMenuDay {
  dayOfWeek: number;
  breakfast: string;
  lunch: string;
  dinner: string;
}

export async function getMessMenu(propertyId: string): Promise<MessMenuDay[]> {
  const data = await authRequest<{ menu: MessMenuDay[] }>(
    `/api/community/mess-menu?propertyId=${propertyId}`,
  );
  return data.menu;
}

export async function updateMessMenu(
  propertyId: string,
  menu: MessMenuDay[],
): Promise<void> {
  await authRequest('/api/community/mess-menu', {
    method: 'PUT',
    body: JSON.stringify({ propertyId, menu }),
  });
}

export interface UpdatePropertyInput {
  name?: string;
  city?: string;
  area?: string;
  address?: string;
  amenities?: string[];
  rentDueDay?: number;
  graceDays?: number;
  lateFeePerDay?: number;
  noticePeriodDays?: number;
  reminderSettings?: { beforeDue: boolean; onDue: boolean; overdue: boolean };
}

export async function updateProperty(
  propertyId: string,
  input: UpdatePropertyInput,
): Promise<Property> {
  const data = await authRequest<{ property: Property }>(
    `/api/properties/${propertyId}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
  return data.property;
}

export type ReportType =
  | 'collection'
  | 'pending-dues'
  | 'occupancy'
  | 'expense-profit'
  | 'tenants'
  | 'settlements';

export async function downloadReport(
  type: ReportType,
  propertyId: string,
  month: string,
  format: 'csv' | 'pdf',
): Promise<void> {
  const token = accessToken();
  const response = await fetch(
    apiUrl(`/api/reports/${type}?propertyId=${propertyId}&month=${month}&format=${format}`),
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message ?? 'Report download failed');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `staynest-${type}-${month}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

export interface ReminderRunResult {
  checked: number;
  created: number;
  sent: number;
  queued: number;
  skipped: number;
  duplicates: number;
}

export async function runReminders(): Promise<{
  message: string;
  result: ReminderRunResult;
}> {
  return authRequest('/api/operations/reminders/run', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export interface AppNotification {
  _id: string;
  tenantName?: string;
  type: 'before_due' | 'on_due' | 'overdue';
  subject: string;
  status: 'queued' | 'sent' | 'failed' | 'skipped';
  recipientEmail?: string;
  createdAt: string;
}

export async function listNotifications(): Promise<AppNotification[]> {
  const data = await authRequest<{ notifications: AppNotification[] }>(
    '/api/operations/notifications',
  );
  return data.notifications;
}

export interface AuditLogEntry {
  _id: string;
  actorName: string;
  action: string;
  details: string;
  createdAt: string;
}

export async function listAuditLogs(propertyId?: string): Promise<AuditLogEntry[]> {
  const query = propertyId ? `?propertyId=${propertyId}` : '';
  const data = await authRequest<{ logs: AuditLogEntry[] }>(
    `/api/operations/audit-logs${query}`,
  );
  return data.logs;
}

export interface SettlementPreview {
  tenantName: string;
  status: string;
  depositAmount: number;
  pendingRent: number;
  refundIfNoCharges: number;
  payableIfNoCharges: number;
}

export interface Settlement {
  _id: string;
  depositAmount: number;
  pendingRent: number;
  damageCharges: number;
  otherCharges: number;
  totalDeductions: number;
  refundAmount: number;
  payableAmount: number;
  status: string;
}

export async function getSettlement(
  tenantId: string,
): Promise<{ preview: SettlementPreview; settlement: Settlement | null }> {
  return authRequest(`/api/operations/tenants/${tenantId}/settlement`);
}

export async function completeSettlement(
  tenantId: string,
  damageCharges: number,
  otherCharges: number,
): Promise<{ message: string; settlement: Settlement }> {
  return authRequest(`/api/operations/tenants/${tenantId}/settlement`, {
    method: 'POST',
    body: JSON.stringify({ damageCharges, otherCharges }),
  });
}

export interface PortalData {
  tenant: {
    name: string;
    phone: string;
    email?: string;
    depositAmount: number;
    joiningDate: string;
    status: string;
  };
  property: { name: string; area: string; city: string } | null;
  room: { roomNumber: string; floor: number } | null;
  bed: { label: string } | null;
  monthlyRent: number;
  currentBill: RentBill | null;
  totalPayable: number;
  bills: RentBill[];
  payments: {
    _id: string;
    amount: number;
    mode: string;
    paidAt: string;
    receiptNumber: string;
  }[];
  complaints: Complaint[];
  notices: Notice[];
  messMenu: MessMenuDay[];
}

export async function getPortal(): Promise<PortalData> {
  const data = await authRequest<{ portal: PortalData }>('/api/portal/me');
  return data.portal;
}

export async function createPortalComplaint(input: {
  title: string;
  description?: string;
  category: ComplaintCategory;
  priority: 'low' | 'medium' | 'high';
}): Promise<Complaint> {
  const data = await authRequest<{ complaint: Complaint }>('/api/portal/complaints', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.complaint;
}

export async function createTenantLogin(
  tenantId: string,
  email: string,
  password: string,
): Promise<string> {
  const data = await authRequest<{ message: string }>(
    `/api/portal/tenants/${tenantId}/login`,
    { method: 'POST', body: JSON.stringify({ email, password }) },
  );
  return data.message;
}

export async function createManager(
  name: string,
  email: string,
  password: string,
): Promise<string> {
  const data = await authRequest<{ message: string }>('/api/portal/managers', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  return data.message;
}

export async function downloadReceipt(
  paymentId: string,
  receiptNumber: string,
  portal = false,
): Promise<void> {
  const token = accessToken();
  const path = portal
    ? `/api/portal/payments/${paymentId}/receipt`
    : `/api/billing/payments/${paymentId}/receipt`;
  const response = await fetch(apiUrl(path), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message ?? 'Receipt download failed');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `receipt-${receiptNumber}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
