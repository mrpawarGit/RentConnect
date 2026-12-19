'use strict';
/** OpenAPI 3 spec built from the SAME Joi validators the routes use, so docs cannot drift from validation. */
const j2s = require('joi-to-swagger');
const Joi = require('joi');
const av = require('../validators/authValidator');
const uv = require('../validators/userValidator');
const pv = require('../validators/propertyValidator');
const iv = require('../validators/invoiceValidator');
const mv = require('../validators/maintenanceValidator');
const cv = require('../validators/chatValidator');
const rv = require('../validators/reportValidator');
const { pagination, idParam } = require('../validators/common');
const { TYPES } = require('../models/Notification');

const conv = (schema) => {
  try {
    return j2s(schema).swagger;
  } catch (_) {
    return { type: 'object' };
  }
};
const A = ['admin'];
const L = ['landlord'];
const T = ['tenant'];
const AL = ['admin', 'landlord'];
const ALL = ['admin', 'landlord', 'tenant'];
const PUBLIC = null;

const params = (schema) =>
  schema ? Object.entries(conv(schema).properties || {}).map(([name, s]) => ({ name, in: 'path', required: true, schema: s })) : [];
const queries = (schema) =>
  schema ? Object.entries(conv(schema).properties || {}).map(([name, s]) => ({ name, in: 'query', schema: s })) : [];

// [method, path, tag, summary, roles, validator, extra]
const E = [
  ['post', '/auth/register', 'Auth', 'Register a TENANT account (role in body is ignored)', PUBLIC, av.register],
  ['post', '/auth/login', 'Auth', 'Log in; returns access + refresh token', PUBLIC, av.login],
  ['post', '/auth/refresh', 'Auth', 'Rotate refresh token', PUBLIC, av.refresh],
  ['post', '/auth/logout', 'Auth', 'Revoke a refresh token', PUBLIC, av.logout],
  ['post', '/auth/logout-all', 'Auth', 'Revoke every session of the caller', ALL],
  ['get', '/auth/me', 'Auth', 'Current user', ALL],
  ['post', '/auth/change-password', 'Auth', 'Change password (also clears the first-login requirement)', ALL, av.changePassword],
  ['post', '/auth/forgot-password', 'Auth', 'Start password reset (always returns the same answer)', PUBLIC, av.forgotPassword],
  ['post', '/auth/reset-password', 'Auth', 'Finish password reset with single-use token', PUBLIC, av.resetPassword],
  [
    'post',
    '/auth/owner-requests',
    'Auth',
    'Public: request a property-owner (landlord) account; an admin must approve it',
    PUBLIC,
    uv.ownerRequest,
  ],
  ['patch', '/users/me', 'Users', 'Update own profile (name, phone, contact info only)', ALL, uv.profile],

  ['get', '/admin/dashboard', 'Admin', 'Platform statistics', A],
  ['get', '/admin/users', 'Admin', 'Search/filter users', A, uv.list],
  ['post', '/admin/users', 'Admin', 'Create landlord or tenant account (never admin)', A, uv.create],
  ['get', '/admin/users/{id}', 'Admin', 'User profile, counts and activity', A, uv.id],
  ['patch', '/admin/users/{id}', 'Admin', 'Update permitted user fields', A, uv.update],
  ['patch', '/admin/users/{id}/status', 'Admin', 'Activate / suspend / deactivate (last admin protected)', A, uv.status],
  ['patch', '/admin/users/{id}/role', 'Admin', 'Change role tenant<->landlord', A, uv.role],
  ['get', '/admin/properties', 'Admin', 'All properties', A, pv.list],
  ['get', '/admin/properties/{id}', 'Admin', 'Property detail', A, pv.id],
  ['patch', '/admin/properties/{id}/status', 'Admin', 'Activate/deactivate a property (audited)', A, pv.adminStatus],
  ['get', '/admin/invoices', 'Admin', 'All invoices', A, iv.list],
  ['get', '/admin/payments', 'Admin', 'All payments', A, iv.paymentList],
  ['get', '/admin/maintenance', 'Admin', 'All maintenance requests', A, mv.list],
  ['get', '/admin/owner-requests', 'Admin', 'Pending/processed owner access requests', A, uv.ownerRequestList],
  ['post', '/admin/owner-requests/{id}/approve', 'Admin', 'Approve: creates the landlord with a one-time temporary password', A, uv.id],
  ['post', '/admin/owner-requests/{id}/reject', 'Admin', 'Reject with a reason', A, uv.ownerRequestReject],
  ['get', '/admin/audit-logs', 'Admin', 'Audit trail', A, uv.auditLogs],

  ['get', '/properties', 'Properties', 'List properties visible to the caller (scoped by role)', ALL, pv.list],
  ['post', '/properties', 'Properties', 'Create property', L, pv.create],
  ['get', '/properties/{id}', 'Properties', 'Property detail', ALL, pv.id],
  ['patch', '/properties/{id}', 'Properties', 'Update own property', L, pv.update],
  ['delete', '/properties/{id}', 'Properties', 'Delete, or archive when history exists; 409 with tenants/outstanding invoices', L, pv.id],
  ['post', '/properties/{id}/reactivate', 'Properties', 'Reactivate an archived property', L, pv.id],
  ['post', '/properties/{id}/images', 'Properties', 'Upload up to 5 images (multipart field "images")', L, pv.id, { multipart: true }],
  ['post', '/properties/{id}/tenants', 'Tenants', 'Assign an existing tenant by email', L, pv.addTenant],
  ['delete', '/properties/{id}/tenants/{tenantId}', 'Tenants', 'End a tenancy (history kept)', L, pv.removeTenant],
  ['get', '/tenants/me', 'Tenants', 'Own profile and assigned properties', T],
  ['get', '/tenants/properties', 'Tenants', 'Assigned properties with landlord contact', T],
  ['get', '/tenants', 'Tenants', 'Landlord: active tenants of own properties', AL, pv.tenantsList],
  ['get', '/tenants/{id}', 'Tenants', 'Tenant detail, tenancy and payment history (own properties only)', AL, pv.tenantId],

  ['post', '/invoices', 'Invoices', 'Create invoice for an assigned tenant', L, iv.create],
  ['get', '/invoices', 'Invoices', 'List invoices (scoped)', ALL, iv.list],
  ['get', '/invoices/{id}', 'Invoices', 'Invoice with payments', ALL, iv.id],
  ['get', '/invoices/{id}/document', 'Invoices', 'Download invoice or receipt PDF (?type=invoice|receipt)', ALL, rv.document],
  ['patch', '/invoices/{id}', 'Invoices', 'Landlord: edit open invoice. Admin: audited correction (reason required)', AL, iv.update],
  [
    'post',
    '/invoices/{id}/payment-claims',
    'Payments',
    'Tenant submits a claim (pending verification); multipart field "proof" optional',
    T,
    iv.claim,
    { multipart: true },
  ],
  ['post', '/invoices/{id}/delay-requests', 'Payments', 'Tenant requests a delay', T, iv.delayRequest],
  ['post', '/invoices/{id}/verify-payment', 'Payments', 'Verify pending claim -> invoice paid + receipt', AL, iv.verify],
  ['post', '/invoices/{id}/reject-payment', 'Payments', 'Reject pending claim (reason required)', AL, iv.reject],
  ['post', '/invoices/{id}/approve-delay', 'Payments', 'Approve delay request', L, iv.approveDelay],
  ['post', '/invoices/{id}/reject-delay', 'Payments', 'Reject delay request', L, iv.rejectDelay],
  ['get', '/payments', 'Payments', 'List payments (scoped)', ALL, iv.paymentList],
  ['get', '/payments/{id}', 'Payments', 'Payment detail', ALL, iv.id],

  ['post', '/maintenance', 'Maintenance', 'Tenant creates request (multipart, files optional)', T, mv.create, { multipart: true }],
  ['get', '/maintenance', 'Maintenance', 'List requests (scoped)', ALL, mv.list],
  ['get', '/maintenance/{id}', 'Maintenance', 'Request with timeline', ALL, mv.id],
  [
    'patch',
    '/maintenance/{id}/status',
    'Maintenance',
    'Landlord changes status; tenant may only cancel a pending one',
    ['landlord', 'tenant'],
    mv.status,
  ],
  ['post', '/maintenance/{id}/comments', 'Maintenance', 'Add comment (tenant or landlord)', ['landlord', 'tenant'], mv.comment],
  ['post', '/maintenance/{id}/assign', 'Maintenance', 'Assign maintenance task', L, mv.assign],

  [
    'get',
    '/notifications',
    'Notifications',
    'Own notifications',
    ALL,
    { query: Joi.object({ ...pagination, unread: Joi.boolean(), type: Joi.string().valid(...TYPES) }) },
  ],
  ['get', '/notifications/unread-count', 'Notifications', 'Unread count', ALL],
  ['patch', '/notifications/read-all', 'Notifications', 'Mark all as read', ALL],
  ['patch', '/notifications/{id}/read', 'Notifications', 'Mark one as read', ALL, { params: idParam }],
  ['delete', '/notifications/{id}', 'Notifications', 'Delete one', ALL, { params: idParam }],

  ['get', '/dashboard/admin', 'Dashboards', 'Admin dashboard', A],
  ['get', '/dashboard/landlord', 'Dashboards', 'Landlord dashboard', L],
  ['get', '/dashboard/tenant', 'Dashboards', 'Tenant dashboard', T],

  ['get', '/chat/threads', 'Chat', 'Own threads with unread counts', ['landlord', 'tenant']],
  ['post', '/chat/threads', 'Chat', 'Create/get thread with the other party of an active tenancy', ['landlord', 'tenant'], cv.ensure],
  ['post', '/chat/threads/ensure', 'Chat', 'Legacy alias of POST /chat/threads', ['landlord', 'tenant'], cv.ensure],
  ['get', '/chat/threads/{id}/messages', 'Chat', 'Paginated history (?before=&limit=)', ['landlord', 'tenant'], cv.messages],
  ['post', '/chat/threads/{id}/messages', 'Chat', 'Send message (sender derived from token)', ['landlord', 'tenant'], cv.send],
  ['post', '/chat/threads/{id}/read', 'Chat', 'Mark whole thread read', ['landlord', 'tenant'], cv.id],
  ['patch', '/chat/messages/{id}/read', 'Chat', 'Mark one message read (recipient only)', ['landlord', 'tenant'], cv.id],
  ['get', '/chat/unread', 'Chat', 'Unread counts', ['landlord', 'tenant']],
  ['get', '/chat/partners', 'Chat', 'People the caller may chat with', ['landlord', 'tenant']],
  ['post', '/chat/attachments', 'Chat', 'Upload chat attachments (multipart "files")', ['landlord', 'tenant'], null, { multipart: true }],

  ['get', '/reports/rent', 'Reports', 'Monthly rent collection (?format=json|csv|xlsx|pdf)', ALL, rv.report],
  ['get', '/reports/overdue', 'Reports', 'Overdue invoices', ALL, rv.report],
  ['get', '/reports/occupancy', 'Reports', 'Property occupancy', AL, rv.report],
  ['get', '/reports/maintenance', 'Reports', 'Maintenance statistics', ALL, rv.report],
  ['get', '/reports/payments', 'Reports', 'Payment history', ALL, rv.report],

  [
    'get',
    '/files/{kind}/{filename}',
    'Files',
    'Download a private upload (only parties to the record)',
    ALL,
    {
      params: Joi.object({
        kind: Joi.string().valid('maintenance', 'payment-proofs', 'chat').required(),
        filename: Joi.string().required(),
      }),
    },
  ],
];

function build() {
  const paths = {};
  for (const [method, p, tag, summary, roles, validatorIn, extra = {}] of E) {
    const validator = validatorIn || {};
    const op = {
      tags: [tag],
      summary,
      description: roles
        ? `**Roles:** ${roles.join(', ')}. Resource ownership is enforced server-side (other users' records return 404).`
        : '**Public endpoint.**',
      security: roles ? [{ bearerAuth: [] }] : [],
      parameters: [...params(validator.params), ...queries(validator.query)],
      responses: {
        200: { description: 'Success', content: { 'application/json': { schema: { $ref: '#/components/schemas/Success' } } } },
        400: { description: 'Validation failed', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        ...(roles
          ? {
              401: { description: 'Missing/invalid/expired token' },
              403: { description: 'Role not permitted, or account inactive / password change required' },
              404: { description: 'Not found, or not visible to the caller' },
            }
          : {}),
        409: { description: 'Conflict with current state' },
        429: { description: 'Rate limited' },
      },
    };
    if (validator.body)
      op.requestBody = {
        required: true,
        content: { [extra.multipart ? 'multipart/form-data' : 'application/json']: { schema: conv(validator.body) } },
      };
    else if (extra.multipart)
      op.requestBody = {
        content: {
          'multipart/form-data': {
            schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } },
          },
        },
      };
    (paths[p] = paths[p] || {})[method] = op;
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'RentConnect API',
      version: '2.0.0',
      description:
        'Tenant-landlord property management. Success: `{success, message, data, meta?}`. Error: `{success:false, message, errors[]}`. Socket.IO events: see docs/SOCKET_DOCUMENTATION.md. Legacy (pre-v1) routes under /api/* are kept for compatibility and are intentionally not listed here.',
    },
    servers: [{ url: '/api/v1' }],
    tags: [...new Set(E.map((e) => e[2]))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Success: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Operation completed successfully' },
            data: {},
            meta: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                totalPages: { type: 'integer' },
              },
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string', example: 'Validation failed' },
            errors: {
              type: 'array',
              items: {
                type: 'object',
                properties: { field: { type: 'string' }, location: { type: 'string' }, message: { type: 'string' } },
              },
            },
          },
        },
      },
    },
  };
}

module.exports = { build, endpoints: E.map(([m, p]) => `${m.toUpperCase()} ${p}`) };
