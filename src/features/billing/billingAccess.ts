import type { StaffHotel } from '../../api/auth';

export function billingAccess(membership: StaffHotel | undefined) {
  const admin = membership?.role === 'admin';
  // Older reception profiles omitted the permission list. Preserve read-only
  // access for those profiles, but never infer collection rights from a role.
  const read = admin || membership?.permissions?.includes('finance.read') === true
    || (membership?.role === 'front_desk' && membership.permissions === undefined);
  return {
    read,
    collect: read && (admin || membership?.permissions?.includes('finance.collect') === true),
    incidental: read && (admin || membership?.permissions?.includes('finance.incidental') === true),
  };
}
