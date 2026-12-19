import { redirect } from 'next/navigation';
import { canManageUsers } from '@/lib/auth/rbac';
import { getSessionUser } from '@/lib/auth/session';
import { isUserActive, listUsers } from '@/lib/auth/users';
import {
  getEquipmentCatalog,
  getSystemStatus,
  listActivityLogs,
  listAllNodes,
} from '@/lib/store/repository';
import { PRN2WorkspaceApp } from '@/components/PRN2WorkspaceApp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const currentUser = await getSessionUser();
  if (!currentUser) {
    redirect('/login');
  }

  const active = await isUserActive(currentUser.id);
  if (!active) {
    redirect('/login?reason=inactive');
  }

  const [nodes, logs, initialUsers] = await Promise.all([
    listAllNodes(),
    listActivityLogs(),
    canManageUsers(currentUser.role) ? listUsers() : Promise.resolve([]),
  ]);
  const catalog = await getEquipmentCatalog(nodes);
  const status = getSystemStatus();

  return (
    <PRN2WorkspaceApp
      currentUser={currentUser}
      initialUsers={initialUsers}
      initialNodes={nodes}
      initialLogs={logs}
      initialCatalog={catalog}
      initialStatus={status}
    />
  );
}
