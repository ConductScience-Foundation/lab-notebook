import { NextRequest, NextResponse } from 'next/server';
import { importElnOrCompetitorZip } from '@/lib/labNotebook/elnArchiveBridge';
import {
  putVaultBlob,
  saveVaultEntry,
  saveVaultRegistryEntities,
  verifyVaultSessionToken,
} from '@/lib/server/elnVaultEngine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    bytesBase64?: string;
    archiveName?: string;
    importerName?: string;
  };
  if (!body.bytesBase64) {
    return NextResponse.json({ error: 'Provide base64 .eln or .zip archive.' }, { status: 400 });
  }
  const sessionUser = verifyVaultSessionToken(req.cookies.get('cs_notebook_session')?.value);
  const importer = {
    account: sessionUser?.email ?? null,
    name: sessionUser?.displayName || body.importerName || 'Local Researcher',
  };

  try {
    const zipBytes = new Uint8Array(Buffer.from(body.bytesBase64, 'base64'));
    const imported = await importElnOrCompetitorZip({
      zipBytes,
      archiveName: body.archiveName || 'import.eln',
      importer,
    });

    for (const [sha, bytes] of imported.extractedBlobs.entries()) {
      putVaultBlob(bytes, {
        fileName: `${sha.slice(0, 12)}.bin`,
        mediaType: 'application/octet-stream',
        expectedSha256: sha,
      });
    }
    for (const entry of imported.entries) {
      await saveVaultEntry(entry, { allowWitnessTransition: true });
    }
    if (imported.entities.length > 0) {
      saveVaultRegistryEntities(imported.entities);
    }

    return NextResponse.json({
      ok: true,
      sourceSystem: imported.sourceSystem,
      entriesImported: imported.entries.length,
      entitiesImported: imported.entities.length,
      summary: imported.summary,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to import .eln archive.' },
      { status: 400 }
    );
  }
}
