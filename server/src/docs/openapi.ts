type Operation = {
  summary: string;
  tags: string[];
  security?: { bearerAuth: never[] }[];
  parameters?: unknown[];
  requestBody?: unknown;
  responses: Record<string, { description: string }>;
};

const secured = [{ bearerAuth: [] as never[] }];
const ok = { '200': { description: 'Success' } };
const created = { '201': { description: 'Created' } };

function op(
  summary: string,
  tag: string,
  options: Partial<Operation> = {},
): Operation {
  return { summary, tags: [tag], security: secured, responses: ok, ...options };
}

function body(properties: Record<string, unknown>, required: string[] = []) {
  return {
    required: true,
    content: {
      'application/json': {
        schema: { type: 'object', properties, required },
      },
    },
  };
}

const str = { type: 'string' };
const num = { type: 'number' };

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'StayNest PG Management API',
    version: '1.0.0',
    description:
      'Multi-property PG/hostel management SaaS. Owner, Manager and Tenant roles with backend permission checks, rent billing engine, payments, complaints, reports, reminders, audit log and tenant portal.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  tags: [
    { name: 'Auth' },
    { name: 'Properties & Rooms' },
    { name: 'Tenants' },
    { name: 'Billing' },
    { name: 'Expenses & Dashboard' },
    { name: 'Community' },
    { name: 'Reports' },
    { name: 'Operations' },
    { name: 'Tenant Portal' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/api/health': {
      get: op('Health check', 'Auth', { security: [] }),
    },
    '/api/auth/register': {
      post: op('Register owner account', 'Auth', {
        security: [],
        responses: created,
        requestBody: body(
          { name: str, email: str, password: str },
          ['name', 'email', 'password'],
        ),
      }),
    },
    '/api/auth/login': {
      post: op('Login (owner / manager / tenant)', 'Auth', {
        security: [],
        requestBody: body({ email: str, password: str }, ['email', 'password']),
      }),
    },
    '/api/auth/refresh': {
      post: op('Rotate refresh token', 'Auth', {
        security: [],
        requestBody: body({ refreshToken: str }, ['refreshToken']),
      }),
    },
    '/api/auth/logout': { post: op('Logout', 'Auth') },
    '/api/auth/me': { get: op('Current user', 'Auth') },

    '/api/properties': {
      get: op('List properties with occupancy stats (owner/manager)', 'Properties & Rooms'),
      post: op('Create property (owner)', 'Properties & Rooms', {
        responses: created,
        requestBody: body(
          {
            name: str,
            city: str,
            area: str,
            rentDueDay: num,
            graceDays: num,
            lateFeePerDay: num,
            noticePeriodDays: num,
          },
          ['name', 'city', 'area'],
        ),
      }),
    },
    '/api/properties/{id}': {
      patch: op('Update property / rent rules / reminder settings (owner)', 'Properties & Rooms'),
      delete: op('Soft-delete property (owner, blocked with living tenants)', 'Properties & Rooms'),
    },
    '/api/properties/{propertyId}/rooms': {
      get: op('List rooms with beds', 'Properties & Rooms'),
      post: op('Create room, beds auto-created by capacity', 'Properties & Rooms', {
        responses: created,
        requestBody: body(
          { floor: num, roomNumber: str, capacity: num, rentPerBed: num },
          ['floor', 'roomNumber', 'capacity', 'rentPerBed'],
        ),
      }),
    },
    '/api/beds/{bedId}/status': {
      patch: op('Mark bed vacant/maintenance (occupied only via allocation)', 'Properties & Rooms'),
    },

    '/api/tenants': {
      get: op('List tenants with room/bed/rent', 'Tenants'),
      post: op('Create tenant + allocate vacant bed atomically', 'Tenants', {
        responses: created,
        requestBody: body(
          {
            name: str,
            phone: str,
            email: str,
            depositAmount: num,
            joiningDate: str,
            bedId: str,
          },
          ['name', 'phone', 'bedId'],
        ),
      }),
    },
    '/api/tenants/{id}': {
      get: op('Tenant detail + allocation history', 'Tenants'),
      patch: op('Update tenant', 'Tenants'),
    },
    '/api/tenants/{id}/notice': { post: op('Mark notice period', 'Tenants') },
    '/api/tenants/{id}/transfer': {
      post: op('Transfer tenant to another vacant bed', 'Tenants', {
        requestBody: body({ bedId: str }, ['bedId']),
      }),
    },
    '/api/tenants/{id}/move-out': {
      post: op('Move out tenant, bed becomes vacant', 'Tenants'),
    },

    '/api/billing/generate': {
      post: op('Generate monthly bills (idempotent, pro-rata)', 'Billing', {
        requestBody: body({ propertyId: str, month: str }, ['propertyId', 'month']),
      }),
    },
    '/api/billing/bills': {
      get: op('List bills with late fee/status refresh', 'Billing'),
    },
    '/api/billing/bills/{billId}/payments': {
      post: op('Record payment (partial allowed, overpayment blocked)', 'Billing', {
        responses: created,
        requestBody: body(
          { amount: num, mode: { type: 'string', enum: ['cash', 'upi', 'bank', 'online'] } },
          ['amount', 'mode'],
        ),
      }),
    },
    '/api/billing/payments': { get: op('List payments', 'Billing') },
    '/api/billing/payments/{paymentId}/reverse': {
      post: op('Reverse payment with reason (owner only)', 'Billing', {
        requestBody: body({ reason: str }, ['reason']),
      }),
    },
    '/api/billing/payments/{paymentId}/receipt': {
      get: op('Download receipt PDF (owner/manager)', 'Billing'),
    },

    '/api/expenses': {
      get: op('List expenses + category summary', 'Expenses & Dashboard'),
      post: op('Add expense', 'Expenses & Dashboard', { responses: created }),
    },
    '/api/dashboard': {
      get: op('Dashboard KPIs from real data', 'Expenses & Dashboard'),
    },

    '/api/community/complaints': {
      get: op('List complaints', 'Community'),
      post: op('Create complaint', 'Community', { responses: created }),
    },
    '/api/community/complaints/{id}': {
      patch: op('Assign / status / comment / resolve complaint', 'Community'),
    },
    '/api/community/notices': {
      get: op('List notices (pinned first, expired hidden)', 'Community'),
      post: op('Create notice (owner)', 'Community', { responses: created }),
    },
    '/api/community/mess-menu': {
      get: op('Weekly mess menu', 'Community'),
      put: op('Save weekly mess menu', 'Community'),
    },

    '/api/reports/{type}': {
      get: op(
        'Report: collection | pending-dues | occupancy | expense-profit | tenants | settlements (?format=json|csv|pdf)',
        'Reports',
      ),
    },

    '/api/operations/reminders/run': {
      post: op('Run rent reminders (before-due / on-due / overdue, deduped)', 'Operations'),
    },
    '/api/operations/notifications': {
      get: op('Reminder notification list', 'Operations'),
    },
    '/api/operations/audit-logs': {
      get: op('Audit log: who did what, when', 'Operations'),
    },
    '/api/operations/tenants/{id}/settlement': {
      get: op('Move-out settlement preview', 'Operations'),
      post: op('Complete settlement, deposit adjusts pending rent (owner)', 'Operations', {
        responses: created,
        requestBody: body({ damageCharges: num, otherCharges: num, note: str }),
      }),
    },

    '/api/portal/me': {
      get: op('Tenant portal: own rent, payments, notices, menu, complaints', 'Tenant Portal'),
    },
    '/api/portal/complaints': {
      post: op('Tenant raises complaint', 'Tenant Portal', { responses: created }),
    },
    '/api/portal/payments/{paymentId}/receipt': {
      get: op('Tenant downloads own receipt PDF', 'Tenant Portal'),
    },
    '/api/portal/tenants/{id}/login': {
      post: op('Owner creates tenant login', 'Tenant Portal', { responses: created }),
    },
    '/api/portal/managers': {
      post: op('Owner creates manager account', 'Tenant Portal', { responses: created }),
    },
  },
};
