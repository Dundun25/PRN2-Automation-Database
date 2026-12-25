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

export function formatActorLabel(user: Pick<SessionUser, 'displayName' | 'shift'>): string {
  return user.shift ? `${user.displayName} (${user.shift})` : user.displayName;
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
  const actor = formatActorLabel(user).toLowerCase();
  return checkedOutBy.trim().toLowerCase() === actor;
}
