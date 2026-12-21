import { describe, expect, it } from 'vitest';
import {
  cleanSpokenTranscript,
  computeAuthorVoiceFingerprint,
  PERSONALIZE_PRESETS,
  sliceBriefHighSignalSections,
  verifyBriefSourceQuotes,
  type PersonalizedWriterBrief,
} from '../personalizeAndVoiceEngine';

describe('personalizeAndVoiceEngine (Wave 1-3 Lean Deterministic Primitives)', () => {
  it('provides all 7 instant $0 starting presets including IACUC / ARRIVE 2.0 and Conjecture RFP', () => {
    expect(Object.keys(PERSONALIZE_PRESETS)).toEqual(
      expect.arrayContaining([
        'custom',
        'nih-challenge',
        'nih-grant',
        'federal-concept',
        'datathon',
        'iacuc-arrive',
        'conjecture-rfp',
      ])
    );
    expect(PERSONALIZE_PRESETS['iacuc-arrive'].defaultBrief.limits.formattingRules.join(' ')).toMatch(/formulary/i);
    expect(PERSONALIZE_PRESETS['conjecture-rfp'].defaultBrief.limits.maxPages).toBe(4);
    expect(PERSONALIZE_PRESETS['conjecture-rfp'].defaultBrief.limits.maxWords).toBe(2000);
    expect(PERSONALIZE_PRESETS['conjecture-rfp'].defaultBrief.complianceItems.join(' ')).toMatch(/CryptoSeal/i);
  });

  it('slices a long multi-page FOA down to high-signal passages and captures verbatim hard limits', () => {
    const boilerplate = Array.from(
      { length: 90 },
      (_, i) => `OMB Control Paperwork Reduction Act SAM.gov Grants.gov Registration SF424 boilerplate paragraph ${i}.`
    ).join('\n\n');
    const rawFoa = [
      'NIH NOURISH Digital Health Challenge 2027',
      boilerplate,
      'Submission Requirements\nNarratives must not exceed 6 pages and 2,500 words maximum. Deadline: May 15, 2027. Include at most 3 figures.',
      'Evaluation Criteria\n- Scientific Rigor and Validation (40%)\n- Prototype Usability and Equity (35%)\n- Feasibility and Deployment (25%)',
    ].join('\n\n');

    const sliced = sliceBriefHighSignalSections(rawFoa, 2400);
    expect(sliced.reductionPct).toBeGreaterThan(70);
    expect(sliced.slicedText).toContain('Scientific Rigor and Validation (40%)');
    expect(sliced.deterministicLimits.maxWords).toBe(2500);
    expect(sliced.deterministicLimits.maxPages).toBe(6);
    expect(sliced.deterministicLimits.maxFigures).toBe(3);
    expect(sliced.deterministicLimits.deadline).toContain('May 15, 2027');
    expect(sliced.deterministicLimits.extractedCriteriaHints.length).toBeGreaterThanOrEqual(3);
  });

  it('verifies real verbatim sourceQuotes and rejects fabricated quotes', () => {
    const raw = 'Evaluation Criteria: Feasibility and clinical impact count for 30 percent of the total score. Maximum of 5 pages.';
    const brief: PersonalizedWriterBrief = {
      ...PERSONALIZE_PRESETS.custom.defaultBrief,
      id: 'b-1',
      updatedAt: '2026-12-20T00:00:00Z',
      rubricCriteria: [
        {
          id: 'c1',
          name: 'Feasibility',
          weightPct: 30,
          maxPoints: 10,
          description: 'Feasibility',
          mustInclude: [],
          sourceQuote: 'Feasibility and clinical impact count for 30 percent',
        },
        {
          id: 'c2',
          name: 'Hallucinated Rule',
          weightPct: 50,
          maxPoints: 10,
          description: 'Fake',
          mustInclude: [],
          sourceQuote: 'Applicants must submit a 90-minute documentary film',
        },
      ],
      limits: {
        ...PERSONALIZE_PRESETS.custom.defaultBrief.limits,
        maxPages: 5,
        pageLimitQuote: 'Maximum of 5 pages',
      },
    };
    const verified = verifyBriefSourceQuotes(brief, raw);
    expect(verified.rubricCriteria[0].verifiedQuote).toBe(true);
    expect(verified.rubricCriteria[1].verifiedQuote).toBe(false);
    expect(verified.limits.verifiedLimits).toBe(true);
  });

  it('strips spoken filler words while preserving natural scientific framing', () => {
    const res = cleanSpokenTranscript(
      'Um, look, the real reason ER boarding kills patients is, you know, basically handoff fragmentation, uh, not just bed count.'
    );
    expect(res.cleanedText).not.toMatch(/\b(um|uh|basically|you know)\b/i);
    expect(res.cleanedText).toContain('handoff fragmentation');
    expect(res.framingNotes).toContain('Natural spoken framing');
  });

  it('computes deterministic AuthorVoiceProfile with sentence length burstiness and excerpts', () => {
    const sample = [
      'Boarding hurts patients. Emergency departments lose diagnostic velocity when hallway patients wait twelve hours for an inpatient telemetry bed across multiple shift handoffs and fragmented nursing teams.',
      'We measured door-to-antibiotic delay across 14,200 sepsis encounters in three urban hospitals. Delays rose sharply. Every two-hour increase in ED boarding corresponded to a 4.1% absolute rise in 30-day mortality after adjusting for baseline SOFA score and lactate.',
    ].join('\n\n');

    const profile = computeAuthorVoiceFingerprint([sample], {
      name: 'Shuhan Direct Clinical',
      cadenceDial: 'terse',
      registerDial: 'plain-clinical',
    });
    expect(profile.name).toBe('Shuhan Direct Clinical');
    expect(profile.avgSentenceWords).toBeGreaterThan(8);
    expect(profile.sentenceLengthStdDev).toBeGreaterThan(5);
    expect(profile.firstPersonMode).toBe('we');
    expect(profile.signatureExcerpts.length).toBeGreaterThan(0);
  });
});
