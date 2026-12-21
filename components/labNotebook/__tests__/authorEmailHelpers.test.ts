import { describe, expect, it } from 'vitest';
import {
  findCitationOccurrence,
  findCitationsAtCursor,
  formatAuthorsSummary,
  parseAuthorEntries,
  tokenizeInlineCitations,
} from '../editorHelpers';

describe('Lab Notebook author email parsing and inline citations', () => {
  it('extracts inline author emails from legacy author strings', () => {
    const entries = parseAuthorEntries(
      'Cory Rohlfsen, MD <cory.rohlfsen@unmc.edu>; Samuel Smith, MD (samusmith@unmc.edu); Shuhan He, MD',
      'University of Nebraska Medical Center · Massachusetts General Hospital'
    );
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      name: 'Cory Rohlfsen, MD',
      email: 'cory.rohlfsen@unmc.edu',
      affiliation: 'University of Nebraska Medical Center',
    });
    expect(entries[1]).toMatchObject({
      name: 'Samuel Smith, MD',
      email: 'samusmith@unmc.edu',
    });
    expect(entries[2].email).toBeUndefined();
  });

  it('formats summary string cleanly without exposing emails in the public byline', () => {
    const summary = formatAuthorsSummary([
      {
        id: 'auth-1',
        name: 'Cory Rohlfsen, MD',
        affiliation: 'University of Nebraska Medical Center',
        email: 'cory.rohlfsen@unmc.edu',
      },
      {
        id: 'auth-2',
        name: 'Andrew S. Parsons, MD, MPH',
        affiliation: 'University of Virginia School of Medicine',
        email: 'asp5c@uvahealth.org',
      },
    ]);
    expect(summary.authors).toBe('Cory Rohlfsen, MD; Andrew S. Parsons, MD, MPH');
    expect(summary.school).toContain('University of Nebraska Medical Center');
    expect(summary.school).toContain('University of Virginia School of Medicine');
  });

  it('tokenizes inline citations, detects cursor citations, and locates occurrences in prose', () => {
    const prose = 'Clinical interviews shift probabilities [1,10] along the manifold [13-15,22].';
    const tokens = tokenizeInlineCitations(prose);
    expect(tokens).toEqual([
      { kind: 'text', value: 'Clinical interviews shift probabilities ' },
      { kind: 'cite', raw: '[1,10]', numbers: [1, 10] },
      { kind: 'text', value: ' along the manifold ' },
      { kind: 'cite', raw: '[13-15,22]', numbers: [13, 14, 15, 22] },
      { kind: 'text', value: '.' },
    ]);

    const atSecond = findCitationsAtCursor(prose, prose.indexOf('[13-15,22]') + 3);
    expect(atSecond?.numbers).toEqual([13, 14, 15, 22]);
    expect(findCitationsAtCursor(prose, 5)).toBeNull();

    const hit14 = findCitationOccurrence(prose, 14);
    expect(hit14).not.toBeNull();
    expect(prose.slice(hit14!.start, hit14!.end)).toBe('[13-15,22]');
  });
});
