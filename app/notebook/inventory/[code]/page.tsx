import InventoryQrLookupView from '@/components/labNotebook/InventoryQrLookupView';

export const dynamic = 'force-dynamic';

export default async function NotebookInventoryCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <InventoryQrLookupView code={decodeURIComponent(code)} />;
}
