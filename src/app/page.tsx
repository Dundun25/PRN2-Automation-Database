import {
  getEquipmentCatalog,
  getSystemStatus,
  listActivityLogs,
  listAllNodes,
} from '@/lib/store/repository';
import { PRN2WorkspaceApp } from '@/components/PRN2WorkspaceApp';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [nodes, logs] = await Promise.all([listAllNodes(), listActivityLogs()]);
  const catalog = await getEquipmentCatalog(nodes);
  const status = getSystemStatus();

  return (
    <PRN2WorkspaceApp
      initialNodes={nodes}
      initialLogs={logs}
      initialCatalog={catalog}
      initialStatus={status}
    />
  );
}
