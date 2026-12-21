// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabNotebookStudio } from '../LabNotebookStudio';
import InventoryQrLookupView from '../InventoryQrLookupView';

describe('ConductScience Notebook 4-Mode UI & Mobile Freezer QR Integration', () => {
  beforeEach(() => {
    try {
      window.localStorage?.clear();
    } catch {
      // Ignore storage errors
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 404 }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('switches cleanly across Papers, Entries, Protocols, and Inventory modes and promotes signed bench entries into the manuscript', async () => {
    render(
      <LabNotebookStudio
        seed={{
          source: 'blank',
          posterCode: '',
          title: 'CA1 Synaptic Transmission Manuscript',
          track: 'Neuroscience',
          authors: 'Dr. Alice Chen',
          school: 'ConductScience',
          checklistName: 'ARRIVE',
          checklistFocus: [],
          journalSlug: 'conductscience-journal',
          doi: '',
          claimToken: '',
          background: '',
          methods: '',
          results: '',
          conclusions: '',
          structuredAbstract: '',
          question: '',
          specialty: '',
          datasetName: '',
          isSignedIn: false,
        }}
      />
    );

    // 1. Default mode is Papers with the 4-segment mode bar present
    expect(screen.getByRole('tab', { name: 'Entries' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Protocols' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Inventory' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Papers' })).toHaveAttribute('aria-selected', 'true');

    // 2. Switch to Entries -> starter CA1 experiment loads, sign it, and promote to paper
    fireEvent.click(screen.getByRole('tab', { name: 'Entries' }));
    expect(screen.getByRole('tab', { name: 'Entries' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByDisplayValue(/CA1 Whole-Cell AMPA\/NMDA EPSC Run 01/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign entry \(v1\)/i }));
    await waitFor(() => {
      expect(screen.getAllByText(/v1 Signed/i).length).toBeGreaterThan(0);
    });

    // 3. Switch to Protocols -> inspect SOP batch calculator
    fireEvent.click(screen.getByRole('tab', { name: 'Protocols' }));
    expect(screen.getByRole('heading', { name: /Whole-Cell Hippocampal Slice Patch-Clamp/i })).toBeInTheDocument();

    // 4. Switch to Inventory -> inspect registered entities and cryobox
    fireEvent.click(screen.getByRole('tab', { name: 'Inventory' }));
    expect(screen.getByText(/Lab Inventory & Cryobox Registry/i)).toBeInTheDocument();
    expect(screen.getAllByText(/PLAS-0001/i).length).toBeGreaterThan(0);

    // 5. Switch back to Entries and click Add to paper -> switches to Papers with SHA-256 provenance in Methods
    fireEvent.click(screen.getByRole('tab', { name: 'Entries' }));
    fireEvent.click(screen.getByRole('button', { name: /Add to paper/i }));
    expect(screen.getByRole('tab', { name: 'Papers' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/Added 1 bench entry into Methods and Results/i)).toBeInTheDocument();
  });

  it('renders mobile freezer QR lookup for SAMP-0001 and logs aliquot deductions and cryobox moves', () => {
    render(<InventoryQrLookupView code='SAMP-0001' />);
    expect(
      screen.getByRole('heading', { name: /Right Dorsal CA1 Hippocampal Slice Prep/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/4 slices remaining/i)).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/Quantity used/i) as HTMLInputElement;
    fireEvent.change(qtyInput, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Deduct 1 slices from SAMP-0001/i }));

    expect(screen.getByText(/3 slices remaining/i)).toBeInTheDocument();
    expect(screen.getByText(/Stock Movement Log \(1\)/i)).toBeInTheDocument();
  });
});
