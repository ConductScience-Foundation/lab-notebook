import { NextRequest, NextResponse } from 'next/server';
import { exportProjectToElnZip } from '@/lib/labNotebook/elnArchiveBridge';
import {
  getVaultBlob,
  listVaultEntries,
  listVaultRegistryEntities,
} from '@/lib/server/elnVaultEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    projectSlug?: string;
    projectTitle?: string;
  };
  const entries = listVaultEntries();
  const entities = listVaultRegistryEntities();
  const blobMap = new Map<string, Uint8Array>();

  for (const entry of entries) {
    for (const att of entry.attachments || []) {
      const sha = att.sha256.toLowerCase();
      if (!blobMap.has(sha)) {
        const found = getVaultBlob(sha);
        if (found) blobMap.set(sha, new Uint8Array(found.bytes));
      }
    }
  }

  const { zipBytes, fileName } = await exportProjectToElnZip({
    projectSlug: body.projectSlug || 'general-lab',
    projectTitle: body.projectTitle || 'ConductScience Notebook Vault',
    entries,
    entities,
    blobBytesBySha256: blobMap,
  });

  return new NextResponse(Buffer.from(zipBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.eln+zip',
      'Content-Disposition': `attachment; filename="${fileName}"`,
    },
  });
}
