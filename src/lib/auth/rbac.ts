export type UserRole = 'admin' | 'engineer' | 'technician' | 'visitor';

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  shift: string;
}

export interface UserRecord extends SessionUser {
  active: boolean;
  createdAt: string;
}

export type WorkShift = 'Shift 1' | 'Shift 2' | 'Shift 3';

/**
 * Determines factory shift automatically from Asia/Jakarta (WIB) event time:
 * - 07:00 - 14:59 WIB -> Shift 1
 * - 15:00 - 22:59 WIB -> Shift 2
 * - 23:00 - 06:59 WIB -> Shift 3
 */
export function getShiftByWibTime(date = new Date()): WorkShift {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const rawHour = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
  const hour = rawHour === 24 ? 0 : rawHour;

  if (hour >= 7 && hour < 15) return 'Shift 1';
  if (hour >= 15 && hour < 23) return 'Shift 2';
  return 'Shift 3';
}

export function formatActorLabel(
  user: Pick<SessionUser, 'displayName' | 'shift'>,
  date = new Date()
): string {
  const eventShift = getShiftByWibTime(date);
  const group = (user.shift || '').trim();
  const isGroupLabel = /^(group\s+|non-shift$)/i.test(group);
  if (isGroupLabel) {
    return `${user.displayName} (${group} • ${eventShift})`;
  }
  return `${user.displayName} (${eventShift})`;
}

export function getRoleLabel(role: UserRole): string {
  if (role === 'admin') return 'Admin';
  if (role === 'engineer') return 'Engineer';
  if (role === 'visitor') return 'Visitor';
  return 'Technician';
}

export function canCheckOutIn(role: UserRole): boolean {
  return role === 'admin' || role === 'engineer' || role === 'technician';
}

export function canRestoreVersion(role: UserRole): boolean {
  return role === 'admin' || role === 'engineer';
}

export function canCreateOrEditNode(role: UserRole): boolean {
  return role === 'admin' || role === 'engineer';
}

export function canMoveOrDeleteNode(role: UserRole): boolean {
  return role === 'admin';
}

export function canForceUnlock(role: UserRole): boolean {
  return role === 'admin';
}

export function canManageUsers(role: UserRole): boolean {
  return role === 'admin';
}

export function canCancelCheckOut(
  user: Pick<SessionUser, 'role' | 'displayName' | 'shift'>,
  checkedOutBy?: string | null
): boolean {
  if (user.role === 'admin') return true;
  if (!canCheckOutIn(user.role)) return false;
  if (!checkedOutBy) return false;
  // Match by displayName prefix so check-in/unlock still works across shift handovers (07:00, 15:00, 23:00)
  const ownerName = checkedOutBy.split(' (')[0].trim().toLowerCase();
  return ownerName === user.displayName.trim().toLowerCase();
}
