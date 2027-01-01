/** What a Lab Notebook account can use in a month. */
export const NOTEBOOK_LIMITS = {
  free: { ai: 60, aiPerDay: 10, papers: 2, statistics: 5 },
  pro: { ai: 300, copyedits: 20, statistics: 50, citations: 150 },
  researcher_plus: { ai: 1000, copyedits: 40, writer: 250, statistics: 250, citations: 600, claims: 25 },
} as const;
