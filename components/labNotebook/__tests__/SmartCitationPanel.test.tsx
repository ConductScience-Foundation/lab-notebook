import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SmartCitationPanel } from '../SmartCitationPanel';
import type { NotebookDocument } from '../labNotebookData';

afterEach(() => vi.unstubAllGlobals());

it('says a citation was not checked when the citation service is down', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        reports: [{ id: 'c-1', status: 'not_checked', retracted: false, checkedSources: [] }],
        summary: { total: 1, verified: 0, retracted: 0, preprintUpgrades: 0, unverified: 0, notChecked: 1 },
      })
    )
  );
  const onStatus = vi.fn();
  const noop = vi.fn();
  const doc = {
    citations: [{ id: 'c-1', number: 1, title: 'A paper', doi: '10.9999/x', ama: '1. A paper.' }],
    sections: {},
    pdfSources: [],
  } as unknown as NotebookDocument;
  render(
    <SmartCitationPanel
      doc={doc}
      isPro
      isResearcherPlus
      onRequireUpgrade={noop}
      onSetCitationStyle={noop}
      onUploadPdf={async () => {}}
      onRemovePdf={noop}
      onExtractFigureFromPdf={noop}
      onRemoveCitation={noop}
      onImportCitations={noop}
      onUpgradePreprintDoi={noop}
      onAddSuggestedCitation={noop}
      onApplyClaimRewrite={noop}
      onStatus={onStatus}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /Verify All Citations/ }));

  expect(await screen.findByText('Not checked: citation service is down')).toBeInTheDocument();
  expect(screen.queryByText('Verified in Crossref/OpenAlex')).toBeNull();
  expect(onStatus).toHaveBeenLastCalledWith(expect.stringContaining('1 of 1 citations were not checked'));
});
