export const ROLES = { admin: 'Administrator', landlord: 'Property owner', tenant: 'Tenant' };
export const ROLE_HOME = '/app';

// status -> [label, tone]
export const INVOICE_STATUS = {
  unpaid: ['Unpaid', 'blue'],
  overdue: ['Overdue', 'red'],
  delayed: ['Delay requested', 'amber'],
  pending_verification: ['Awaiting verification', 'purple'],
  paid: ['Paid', 'green'],
};
export const PAYMENT_STATUS = { pending: ['Pending', 'purple'], verified: ['Verified', 'green'], rejected: ['Rejected', 'red'] };
export const MAINT_STATUS = {
  pending: ['Pending', 'amber'],
  reviewed: ['Reviewed', 'blue'],
  scheduled: ['Scheduled', 'purple'],
  in_progress: ['In progress', 'blue'],
  completed: ['Completed', 'green'],
  cancelled: ['Cancelled', 'slate'],
};
export const URGENCY = {
  low: ['Low', 'slate'],
  medium: ['Medium', 'blue'],
  high: ['High', 'amber'],
  emergency: ['Emergency', 'red'],
};
export const PROPERTY_STATUS = {
  available: ['Vacant', 'blue'],
  occupied: ['Occupied', 'green'],
  inactive: ['Inactive', 'slate'],
};
export const USER_STATUS = { active: ['Active', 'green'], suspended: ['Suspended', 'red'], inactive: ['Inactive', 'slate'] };
export const REQUEST_STATUS = { pending: ['Pending', 'amber'], approved: ['Approved', 'green'], rejected: ['Rejected', 'red'] };

export const PROPERTY_TYPES = ['apartment', 'house', 'condo', 'studio', 'room', 'commercial', 'other'];
export const MAINT_CATEGORIES = ['plumbing', 'electrical', 'hvac', 'appliances', 'general', 'structural', 'pest', 'other'];
export const MAINT_STATUSES = ['pending', 'reviewed', 'scheduled', 'in_progress', 'completed', 'cancelled'];
export const PAY_METHODS = [
  ['bank_transfer', 'Bank transfer'],
  ['upi', 'UPI / mobile payment'],
  ['cash', 'Cash'],
  ['cheque', 'Cheque'],
  ['other', 'Other'],
];

export const NOTIFICATION_META = {
  user_registered: { icon: 'user', tone: 'blue' },
  landlord_created: { icon: 'user', tone: 'green' },
  property_assigned: { icon: 'home', tone: 'green' },
  tenant_added: { icon: 'home', tone: 'green' },
  rent_invoice_created: { icon: 'receipt', tone: 'blue' },
  rent_due_reminder: { icon: 'clock', tone: 'amber' },
  rent_overdue: { icon: 'alert', tone: 'red' },
  payment_submitted: { icon: 'wallet', tone: 'purple' },
  payment_verified: { icon: 'check', tone: 'green' },
  payment_rejected: { icon: 'x', tone: 'red' },
  rent_delay_requested: { icon: 'clock', tone: 'amber' },
  rent_delay_approved: { icon: 'check', tone: 'green' },
  rent_delay_rejected: { icon: 'x', tone: 'red' },
  maintenance_created: { icon: 'wrench', tone: 'amber' },
  maintenance_updated: { icon: 'wrench', tone: 'blue' },
  maintenance_completed: { icon: 'check', tone: 'green' },
  maintenance_reminder: { icon: 'wrench', tone: 'amber' },
  new_message: { icon: 'chat', tone: 'blue' },
};
