'use strict';
/**
 * Central role -> permission matrix. Controllers/routes never hard-code roles;
 * they ask for a permission (authorize('invoice:create')) or a role list
 * (requireRole(['admin'])). Resource-level ownership is enforced in services.
 */
const ROLES = Object.freeze({ ADMIN: 'admin', LANDLORD: 'landlord', TENANT: 'tenant' });

const PERMISSIONS = {
  admin: [
    'user:manage',
    'audit:read',
    'dashboard:admin',
    'property:read:any',
    'property:status',
    'invoice:read:any',
    'invoice:correct',
    'payment:read:any',
    'payment:verify',
    'maintenance:read:any',
    'report:platform',
  ],
  landlord: [
    'property:create',
    'property:read:own',
    'property:update:own',
    'property:delete:own',
    'tenancy:manage',
    'invoice:create',
    'invoice:read:own',
    'invoice:update:own',
    'payment:verify',
    'payment:read:own',
    'delay:decide',
    'maintenance:read:own',
    'maintenance:update',
    'maintenance:assign',
    'dashboard:landlord',
    'report:landlord',
    'chat:use',
  ],
  tenant: [
    'property:read:assigned',
    'invoice:read:assigned',
    'payment:claim',
    'delay:request',
    'payment:read:own',
    'maintenance:create',
    'maintenance:read:own',
    'maintenance:comment',
    'dashboard:tenant',
    'report:tenant',
    'chat:use',
  ],
};
// Everyone authenticated gets these.
const COMMON = ['profile:manage', 'notification:own'];

function can(role, permission) {
  return COMMON.includes(permission) || (PERMISSIONS[role] || []).includes(permission);
}

module.exports = { ROLES, PERMISSIONS, COMMON, can };
