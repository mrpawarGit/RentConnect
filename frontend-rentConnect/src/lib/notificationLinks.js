/** Where a notification should take the user. One mapping, used by the bell and the notifications page. */
export function notificationLink(n, role) {
  const id = n.relatedEntity;
  switch (n.relatedEntityType) {
    case 'RentInvoice':
    case 'Payment':
      return id ? `/app/invoices/${id}` : '/app/invoices';
    case 'MaintenanceRequest':
      return id ? `/app/maintenance/${id}` : '/app/maintenance';
    case 'Thread':
    case 'Message':
      return id ? `/app/chat?thread=${id}` : '/app/chat';
    case 'Property':
      return id && role !== 'tenant' ? `/app/properties/${id}` : '/app/properties';
    case 'User':
      return role === 'admin' && n.type === 'user_registered' ? '/app/owner-requests' : '/app';
    default:
      if (n.type === 'user_registered' && role === 'admin') return '/app/owner-requests';
      return '/app/notifications';
  }
}
