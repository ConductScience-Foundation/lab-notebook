import { describe, expect, it } from 'vitest';
import {
  buildCloudSyncSignature,
  hasRichMarkdownSyntax,
  parseManuscriptBlocks,
  stripClientSessionFields,
  tokenizeRichScientificText,
} from '../editorHelpers';
import {
  extractYamlFrontmatter,
  parseMarkdownOrTextToSections,
} from '@/lib/labNotebook/importManuscriptFile';
import {
  editorHtmlToMarkdown,
  markdownToEditorHtml,
} from '../markdownHtmlBridge';

describe('Lab Notebook global Markdown and rich scientific text parser', () => {
  it('parses inline code, links, bare URLs, and nested bold+code without math corruption', () => {
    const tokens = tokenizeRichScientificText(
      '**Live Prototype (`v3.0.0`):** open https://resinhealth.com/app?signals&showcase=1. CSP enforces `connect-src \'self\'` and `S50 >= 0.5` [1].'
    );

    const strongTok = tokens.find((t) => t.kind === 'strong');
    expect(strongTok?.kind).toBe('strong');
    if (strongTok?.kind === 'strong') {
      expect(strongTok.children?.some((c) => c.kind === 'code' && c.value === 'v3.0.0')).toBe(true);
    }

    const linkTok = tokens.find((t) => t.kind === 'link');
    expect(linkTok).toEqual({
      kind: 'link',
      label: 'https://resinhealth.com/app?signals&showcase=1',
      href: 'https://resinhealth.com/app?signals&showcase=1',
    });

    const codeVals = tokens.filter((t) => t.kind === 'code').map((t) => (t.kind === 'code' ? t.value : ''));
    expect(codeVals).toContain("connect-src 'self'");
    expect(codeVals).toContain('S50 >= 0.5');

    const citeTok = tokens.find((t) => t.kind === 'cite');
    expect(citeTok?.kind).toBe('cite');
  });

  it('parses ordered lists, figure callouts, markdown tables, headings, and horizontal rules', () => {
    const md = [
      '### 2. Workflow',
      '',
      '1. **Capture:** barcode scan.',
      '2. **Export:** FHIR R4 bundle.',
      '',
      '[FIGURE 1: fig1_architecture_privacy.png | Figure 1. Zero-cloud pipeline.]',
      '',
      '| Gate | Status |',
      '|---|---|',
      '| Unit tests | Passing |',
      '',
      '---',
    ].join('\n');

    const blocks = parseManuscriptBlocks(md);
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'orderedList', 'figureCallout', 'table', 'hr']);

    const ol = blocks[1];
    if (ol.kind === 'orderedList') {
      expect(ol.start).toBe(1);
      expect(ol.items).toHaveLength(2);
    }

    const fig = blocks[2];
    if (fig.kind === 'figureCallout') {
      expect(fig.label).toBe('FIGURE 1');
      expect(fig.filename).toBe('fig1_architecture_privacy.png');
      expect(fig.caption).toBe('Figure 1. Zero-cloud pipeline.');
    }
  });

  it('detects explicit Markdown syntax for auto-formatted preview without tripping on plain prose', () => {
    expect(hasRichMarkdownSyntax('Plain scientific paragraph with a citation [1] and p < 0.05.')).toBe(false);
    expect(hasRichMarkdownSyntax('1. Author A. Title. 2026.')).toBe(false);
    expect(hasRichMarkdownSyntax('**Solution thesis.** Built on `v3.0.0`.')).toBe(true);
    expect(hasRichMarkdownSyntax('### Subheading\n\nBody text.')).toBe(true);
    expect(hasRichMarkdownSyntax('| Col A | Col B |\n|---|---|\n| 1 | 2 |')).toBe(true);
  });

  it('auto-imports YAML frontmatter into flexible metaHeaders and preserves non-IMRAD proposal headings', () => {
    const proposalMd = [
      '---',
      'title: "Resin Health Signals"',
      'entrant: "ConductScience Inc."',
      'deadline: "2027-01-08 20:00 ET"',
      'prototype: "https://resinhealth.com/app#/today"',
      '---',
      '',
      '# Resin Health Signals',
      '',
      '## 1. Problem and Scope',
      'Autoimmune flare tracking.',
      '',
      '## 2. Working Prototype',
      'Offline PWA.',
      '',
      '## References',
      '1. NIH OADR Strategic Plan.',
    ].join('\n');

    const fm = extractYamlFrontmatter(proposalMd);
    expect(fm.title).toBe('Resin Health Signals');
    expect(fm.metaHeaders.map((h) => h.label)).toEqual(['Entrant', 'Deadline', 'Prototype']);
    expect(fm.metaHeaders[2]?.url).toBe('https://resinhealth.com/app#/today');

    const parsed = parseMarkdownOrTextToSections(proposalMd, 'Fallback');
    expect(parsed.documentMode).toBe('proposal');
    expect(parsed.sectionLabels?.abstract).toBe('1. Problem and Scope');
    expect(parsed.sectionLabels?.introduction).toBe('2. Working Prototype');
    expect(parsed.sections.abstract).toContain('Autoimmune flare tracking.');
    expect(parsed.sections.references).toContain('NIH OADR Strategic Plan.');
  });

  it('round-trips rich Markdown cleanly through the WYSIWYG HTML bridge', () => {
    const src = [
      '**Solution thesis.** Resin Health Signals (`v3.0.0`) runs at https://resinhealth.com/app#/today.',
      '',
      '### Core workflow',
      '',
      '1. **Capture:** barcode scan.',
      '2. **Export:** FHIR R4 bundle.',
      '',
      '| Gate | Status |',
      '|---|---|',
      '| Tests | Passing |',
    ].join('\n');

    const html = markdownToEditorHtml(src);
    expect(html).toContain('<strong>Solution thesis.</strong>');
    expect(html).toContain('<code>v3.0.0</code>');
    expect(html).toContain('<h3>Core workflow</h3>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<table>');

    const back = editorHtmlToMarkdown(html);
    expect(back).toContain('**Solution thesis.**');
    expect(back).toContain('`v3.0.0`');
    expect(back).toContain('### Core workflow');
    expect(back).toContain('1. **Capture:** barcode scan.');
    expect(back).toContain('2. **Export:** FHIR R4 bundle.');
    expect(back).toContain('| Gate | Status |');
    expect(back).toContain('| Tests | Passing |');
  });

  it('strips private collaborator session tokens and produces stable cloud sync signatures', () => {
    const base = {
      id: 'doc-1797359971182',
      title: 'OSCE Paper',
      versionRev: 12,
      shareToken: 'tok-abc',
      updatedAt: '2026-12-21T16:30:00Z',
      sections: { abstract: 'Body' },
      collaboratorInviteToken: 'secret-invite-token',
      isSharedWithMe: true,
      sharedAccessRole: 'coauthor',
    };
    const stripped = stripClientSessionFields(base);
    expect(stripped).not.toHaveProperty('collaboratorInviteToken');
    expect(stripped).not.toHaveProperty('isSharedWithMe');
    expect(stripped).not.toHaveProperty('sharedAccessRole');
    expect(stripped.title).toBe('OSCE Paper');

    const revBumped = {
      ...base,
      versionRev: 99,
      shareToken: 'tok-xyz',
      updatedAt: '2026-12-21T18:00:00Z',
      collaboratorInviteToken: 'different-token',
    };
    expect(buildCloudSyncSignature(base)).toBe(buildCloudSyncSignature(revBumped));

    const edited = { ...base, sections: { abstract: 'Edited body' } };
    expect(buildCloudSyncSignature(base)).not.toBe(buildCloudSyncSignature(edited));
  });
});
