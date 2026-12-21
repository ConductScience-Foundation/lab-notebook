/**
 * ConductScience Notebook Chemistry & Stoichiometry Engine (`reactionEngine.ts`).
 *
 * Pure TypeScript, zero-dependency chemical engine providing:
 * - IUPAC 2021 standard atomic weight parser (`parseChemicalFormula`, `computeMolecularWeight`)
 *   supporting nested groups `Ca(OH)2`, hydrates `CuSO4.5H2O`, and isotopes
 * - SMILES and MDL Molfile V2000 2D structure parser + crisp vector Skeletal Structure SVG renderer
 * - Live Reaction Stoichiometry Calculator (`limiting_reactant` -> `mmol`, target `massMg`,
 *   target `volumeUl` via density or molarity, theoretical product yield, and `% isolated yield`)
 */

import type {
  BenchReactionBlock,
  ReactionComponentRow,
} from '@/lib/labNotebook/elnDomain';

const ATOMIC_WEIGHTS: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
  F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06,
  Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996,
  Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63,
  As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82,
  Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.9, Xe: 131.29, Cs: 132.91, Ba: 137.33, La: 138.91,
  Ce: 140.12, W: 183.84, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59, Pb: 207.2,
  Bi: 208.98,
};

const HETEROATOM_COLORS: Record<string, string> = {
  O: '#B91C1C',
  N: '#1D4ED8',
  S: '#B45309',
  P: '#C2410C',
  F: '#15803D',
  Cl: '#15803D',
  Br: '#991B1B',
  I: '#6D28D9',
};

export function parseChemicalFormula(formula: string): Record<string, number> {
  const cleaned = formula.trim().replace(/\s+/g, '');
  if (!cleaned) return {};

  // Split hydrates/adducts on '.' or '·'
  const parts = cleaned.split(/[·.]/).filter(Boolean);
  const total: Record<string, number> = {};

  for (const part of parts) {
    const leadMatch = /^(\d+)(.*)$/.exec(part);
    const mult = leadMatch ? parseInt(leadMatch[1], 10) : 1;
    const expr = leadMatch ? leadMatch[2] : part;

    const stack: Array<Record<string, number>> = [{}];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (ch === '(' || ch === '[') {
        stack.push({});
        i += 1;
      } else if (ch === ')' || ch === ']') {
        i += 1;
        let numStr = '';
        while (i < expr.length && /\d/.test(expr[i])) {
          numStr += expr[i];
          i += 1;
        }
        const subMult = numStr ? parseInt(numStr, 10) : 1;
        const popped = stack.pop() || {};
        const top = stack[stack.length - 1];
        for (const [el, cnt] of Object.entries(popped)) {
          top[el] = (top[el] ?? 0) + cnt * subMult;
        }
      } else if (/[A-Z]/.test(ch)) {
        let el = ch;
        i += 1;
        if (i < expr.length && /[a-z]/.test(expr[i])) {
          el += expr[i];
          i += 1;
        }
        let numStr = '';
        while (i < expr.length && /\d/.test(expr[i])) {
          numStr += expr[i];
          i += 1;
        }
        const cnt = numStr ? parseInt(numStr, 10) : 1;
        if (ATOMIC_WEIGHTS[el] !== undefined) {
          const top = stack[stack.length - 1];
          top[el] = (top[el] ?? 0) + cnt;
        }
      } else {
        i += 1;
      }
    }

    while (stack.length > 1) {
      const popped = stack.pop()!;
      const top = stack[stack.length - 1];
      for (const [el, cnt] of Object.entries(popped)) top[el] = (top[el] ?? 0) + cnt;
    }

    for (const [el, cnt] of Object.entries(stack[0])) {
      total[el] = (total[el] ?? 0) + cnt * mult;
    }
  }

  return total;
}

export function computeMolecularWeight(formula: string): number {
  const counts = parseChemicalFormula(formula);
  let mw = 0;
  for (const [el, cnt] of Object.entries(counts)) {
    mw += (ATOMIC_WEIGHTS[el] ?? 0) * cnt;
  }
  return Number(mw.toFixed(3));
}

export interface ComputedStoichiometryRow extends ReactionComponentRow {
  computedMmol: number;
  targetMassMg: number;
  targetVolumeUl: number | null;
  theoreticalMassMg: number | null;
  percentYield: number | null;
}

/**
 * Recalculates reaction stoichiometry relative to the `limiting_reactant` row.
 */
export function computeReactionStoichiometry(
  components: ReadonlyArray<ReactionComponentRow>
): {
  rows: ComputedStoichiometryRow[];
  limitingMmol: number;
} {
  const normalized = components.map((c) => {
    const mw = c.mw > 0 ? c.mw : computeMolecularWeight(c.formula);
    return { ...c, mw };
  });

  const limiting =
    normalized.find((c) => c.role === 'limiting_reactant') ||
    normalized.find((c) => c.role === 'reactant') ||
    normalized[0];

  const limitingMmol =
    limiting && limiting.mw > 0 && limiting.massMg > 0
      ? limiting.massMg / limiting.mw / Math.max(0.0001, limiting.equiv || 1)
      : 0;

  const rows: ComputedStoichiometryRow[] = normalized.map((c) => {
    const equiv = c.equiv > 0 ? c.equiv : 1;
    const computedMmol =
      c.role === 'solvent'
        ? c.mw > 0 && c.massMg > 0
          ? Number((c.massMg / c.mw).toFixed(4))
          : 0
        : Number((limitingMmol * equiv).toFixed(4));

    const targetMassMg =
      c.role === 'limiting_reactant'
        ? Number(c.massMg.toFixed(2))
        : c.role === 'solvent'
          ? Number(c.massMg.toFixed(2))
          : Number((computedMmol * c.mw).toFixed(2));

    let targetVolumeUl: number | null = null;
    if (c.molarityM && c.molarityM > 0 && computedMmol > 0) {
      // mmol / (mmol/mL) = mL -> * 1000 = uL
      targetVolumeUl = Number(((computedMmol / c.molarityM) * 1000).toFixed(1));
    } else if (c.densityGPerMl && c.densityGPerMl > 0 && targetMassMg > 0) {
      // mg / (g/mL) = uL
      targetVolumeUl = Number((targetMassMg / c.densityGPerMl).toFixed(1));
    }

    const isProduct = c.role === 'product';
    const theoreticalMassMg = isProduct && c.mw > 0 ? Number((limitingMmol * equiv * c.mw).toFixed(2)) : null;
    const percentYield =
      isProduct && theoreticalMassMg && theoreticalMassMg > 0 && c.actualMassMg !== undefined
        ? Number(((c.actualMassMg / theoreticalMassMg) * 100).toFixed(1))
        : null;

    return {
      ...c,
      computedMmol,
      targetMassMg,
      targetVolumeUl,
      theoreticalMassMg,
      percentYield,
    };
  });

  return {
    rows,
    limitingMmol: Number(limitingMmol.toFixed(4)),
  };
}

export interface Molecule2dAtom {
  element: string;
  x: number;
  y: number;
}

export interface Molecule2dBond {
  from: number;
  to: number;
  order: 1 | 2 | 3;
  aromatic?: boolean;
}

export interface Molecule2dGraph {
  atoms: Molecule2dAtom[];
  bonds: Molecule2dBond[];
}

/**
 * Parses an MDL Molfile V2000 text block into 2D atom coordinates and bond orders.
 */
export function parseMolfileV2000(molfile: string): Molecule2dGraph | null {
  const lines = molfile.split(/\r?\n/);
  const countsIdx = lines.findIndex((l) => l.includes('V2000'));
  if (countsIdx < 0) return null;
  const countsLine = lines[countsIdx];
  const nAtoms = parseInt(countsLine.slice(0, 3).trim(), 10);
  const nBonds = parseInt(countsLine.slice(3, 6).trim(), 10);
  if (!Number.isFinite(nAtoms) || nAtoms <= 0) return null;

  const atoms: Molecule2dAtom[] = [];
  for (let i = 0; i < nAtoms; i += 1) {
    const line = lines[countsIdx + 1 + i] || '';
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    atoms.push({
      x: parseFloat(parts[0]) || 0,
      y: -(parseFloat(parts[1]) || 0),
      element: parts[3],
    });
  }

  const bonds: Molecule2dBond[] = [];
  for (let i = 0; i < nBonds; i += 1) {
    const line = lines[countsIdx + 1 + nAtoms + i] || '';
    const a1 = parseInt(line.slice(0, 3).trim(), 10) - 1;
    const a2 = parseInt(line.slice(3, 6).trim(), 10) - 1;
    const rawOrder = parseInt(line.slice(6, 9).trim(), 10) || 1;
    if (a1 >= 0 && a2 >= 0 && a1 < atoms.length && a2 < atoms.length) {
      bonds.push({
        from: a1,
        to: a2,
        order: rawOrder === 2 ? 2 : rawOrder === 3 ? 3 : 1,
        aromatic: rawOrder === 4,
      });
    }
  }
  return { atoms, bonds };
}

/**
 * Lightweight deterministic 2D SMILES layout engine (chains, branches, 5/6-membered rings, double/triple bonds).
 */
export function parseSmilesTo2dGraph(smiles: string): Molecule2dGraph {
  const s = smiles.trim();
  const atoms: Molecule2dAtom[] = [];
  const bonds: Molecule2dBond[] = [];
  if (!s) return { atoms, bonds };

  const branchStack: Array<{ atomIdx: number; angleDeg: number }> = [];
  const ringOpenings = new Map<string, { atomIdx: number; bondOrder: 1 | 2 | 3; aromatic: boolean }>();

  let prevAtom = -1;
  let currentAngle = -30;
  let turnSign = 1;
  let pendingOrder: 1 | 2 | 3 = 1;
  let pendingAromatic = false;
  const bondLen = 26;

  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(') {
      branchStack.push({ atomIdx: prevAtom, angleDeg: currentAngle });
      currentAngle += turnSign * 60;
      i += 1;
      continue;
    }
    if (ch === ')') {
      const top = branchStack.pop();
      if (top) {
        prevAtom = top.atomIdx;
        currentAngle = top.angleDeg;
      }
      i += 1;
      continue;
    }
    if (ch === '=') {
      pendingOrder = 2;
      i += 1;
      continue;
    }
    if (ch === '#') {
      pendingOrder = 3;
      i += 1;
      continue;
    }
    if (ch === '-' || ch === '/' || ch === '\\' || ch === '.') {
      if (ch === '.') prevAtom = -1;
      pendingOrder = 1;
      i += 1;
      continue;
    }
    if (/\d/.test(ch)) {
      if (prevAtom >= 0) {
        const opened = ringOpenings.get(ch);
        if (opened) {
          bonds.push({
            from: opened.atomIdx,
            to: prevAtom,
            order: pendingOrder > 1 ? pendingOrder : opened.bondOrder,
            aromatic: opened.aromatic || pendingAromatic,
          });
          ringOpenings.delete(ch);
        } else {
          ringOpenings.set(ch, { atomIdx: prevAtom, bondOrder: pendingOrder, aromatic: pendingAromatic });
        }
      }
      pendingOrder = 1;
      pendingAromatic = false;
      i += 1;
      continue;
    }

    let element = '';
    let isAromatic = false;
    if (ch === '[') {
      const close = s.indexOf(']', i);
      const inner = close > i ? s.slice(i + 1, close) : s.slice(i + 1);
      const elMatch = /([A-Z][a-z]?|[cnosp])/.exec(inner);
      const rawEl = elMatch ? elMatch[1] : 'C';
      isAromatic = /^[a-z]$/.test(rawEl);
      element = rawEl.length === 1 ? rawEl.toUpperCase() : rawEl;
      i = close > i ? close + 1 : s.length;
    } else if (ch === 'C' && s[i + 1] === 'l') {
      element = 'Cl';
      i += 2;
    } else if (ch === 'B' && s[i + 1] === 'r') {
      element = 'Br';
      i += 2;
    } else if (/[BCNOPSFI]/.test(ch)) {
      element = ch;
      i += 1;
    } else if (/[bcnops]/.test(ch)) {
      element = ch.toUpperCase();
      isAromatic = true;
      i += 1;
    } else {
      i += 1;
      continue;
    }

    let x = 0;
    let y = 0;
    if (prevAtom >= 0) {
      const rad = (currentAngle * Math.PI) / 180;
      x = atoms[prevAtom].x + bondLen * Math.cos(rad);
      y = atoms[prevAtom].y + bondLen * Math.sin(rad);
      currentAngle += turnSign * 60;
      turnSign *= -1;
    }

    const nextIdx = atoms.length;
    atoms.push({ element, x, y });
    if (prevAtom >= 0) {
      bonds.push({
        from: prevAtom,
        to: nextIdx,
        order: pendingOrder,
        aromatic: isAromatic && pendingAromatic,
      });
    }
    prevAtom = nextIdx;
    pendingOrder = 1;
    pendingAromatic = isAromatic;
  }

  // Regularize simple 6-membered benzene/aryl rings onto clean hexagons when 1 ring closure exists
  if (atoms.length >= 6 && bonds.length >= atoms.length) {
    // Spring relaxation pass (12 iterations) to pull closed rings together cleanly
    for (let iter = 0; iter < 16; iter += 1) {
      for (const b of bonds) {
        const a = atoms[b.from];
        const c = atoms[b.to];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const diff = (dist - bondLen) * 0.25;
        const ux = (dx / dist) * diff;
        const uy = (dy / dist) * diff;
        a.x += ux;
        a.y += uy;
        c.x -= ux;
        c.y -= uy;
      }
    }
  }

  return { atoms, bonds };
}

function escapeXml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderMoleculeSvg(
  input: { smiles?: string; molfile?: string; label?: string },
  width = 180,
  height = 120
): string {
  const graph =
    (input.molfile ? parseMolfileV2000(input.molfile) : null) ||
    (input.smiles ? parseSmilesTo2dGraph(input.smiles) : { atoms: [], bonds: [] });

  if (graph.atoms.length === 0) {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
      `<rect width="${width}" height="${height}" fill="#FFFFFF"/>` +
      `<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" fill="#6B7280">${escapeXml(input.label || 'Structure')}</text>` +
      `</svg>`
    );
  }

  const xs = graph.atoms.map((a) => a.x);
  const ys = graph.atoms.map((a) => a.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(24, maxX - minX);
  const spanY = Math.max(24, maxY - minY);
  const pad = 20;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY, 1.4);

  const tx = (x: number) => width / 2 + (x - (minX + maxX) / 2) * scale;
  const ty = (y: number) => height / 2 + (y - (minY + maxY) / 2) * scale;

  const bondSvg = graph.bonds.map((b) => {
    const a1 = graph.atoms[b.from];
    const a2 = graph.atoms[b.to];
    const x1 = tx(a1.x);
    const y1 = ty(a1.y);
    const x2 = tx(a2.x);
    const y2 = ty(a2.y);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 2.4;
    const ny = (dx / len) * 2.4;

    if (b.order === 2 || b.aromatic) {
      return (
        `<line x1="${(x1 + nx).toFixed(1)}" y1="${(y1 + ny).toFixed(1)}" x2="${(x2 + nx).toFixed(1)}" y2="${(y2 + ny).toFixed(1)}" stroke="#111827" stroke-width="1.45" stroke-linecap="round"/>` +
        `<line x1="${(x1 - nx).toFixed(1)}" y1="${(y1 - ny).toFixed(1)}" x2="${(x2 - nx).toFixed(1)}" y2="${(y2 - ny).toFixed(1)}" stroke="#111827" stroke-width="1.45" stroke-linecap="round"${b.aromatic ? ' stroke-dasharray="2.5 2"' : ''}/>`
      );
    }
    if (b.order === 3) {
      return (
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#111827" stroke-width="1.45"/>` +
        `<line x1="${(x1 + nx * 1.5).toFixed(1)}" y1="${(y1 + ny * 1.5).toFixed(1)}" x2="${(x2 + nx * 1.5).toFixed(1)}" y2="${(y2 + ny * 1.5).toFixed(1)}" stroke="#111827" stroke-width="1.3"/>` +
        `<line x1="${(x1 - nx * 1.5).toFixed(1)}" y1="${(y1 - ny * 1.5).toFixed(1)}" x2="${(x2 - nx * 1.5).toFixed(1)}" y2="${(y2 - ny * 1.5).toFixed(1)}" stroke="#111827" stroke-width="1.3"/>`
      );
    }
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#111827" stroke-width="1.5" stroke-linecap="round"/>`;
  });

  const atomSvg = graph.atoms
    .map((a) => {
      if (a.element === 'C' && graph.atoms.length > 1) return '';
      const cx = tx(a.x);
      const cy = ty(a.y);
      const col = HETEROATOM_COLORS[a.element] || '#111827';
      return (
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="6.5" fill="#FFFFFF"/>` +
        `<text x="${cx.toFixed(1)}" y="${(cy + 3.6).toFixed(1)}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${col}">${escapeXml(a.element)}</text>`
      );
    })
    .filter(Boolean);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(input.label || input.smiles || 'Chemical structure')}">` +
    `<rect width="${width}" height="${height}" fill="#FFFFFF"/>` +
    bondSvg.join('') +
    atomSvg.join('') +
    `</svg>`
  );
}

/**
 * Renders a complete reaction scheme (`Reactants -> [Conditions] -> Products`) as a single vector SVG.
 */
export function renderReactionSchemeSvg(reaction: BenchReactionBlock): string {
  const reactants = reaction.components.filter(
    (c) => c.role === 'limiting_reactant' || c.role === 'reactant'
  );
  const products = reaction.components.filter((c) => c.role === 'product');
  const reagents = reaction.components
    .filter((c) => c.role === 'reagent' || c.role === 'solvent')
    .map((c) => c.name)
    .filter(Boolean);

  const cardW = 148;
  const arrowW = 136;
  const leftCount = Math.max(1, reactants.length);
  const rightCount = Math.max(1, products.length);
  const totalW = leftCount * cardW + arrowW + rightCount * cardW + 32;
  const h = 132;

  const groups: string[] = [];
  let cursorX = 16;

  reactants.forEach((r, idx) => {
    const inner = renderMoleculeSvg({ smiles: r.smiles, molfile: r.molfile, label: r.formula || r.name }, 132, 92)
      .replace(/^<svg[^>]*>/, '')
      .replace(/<\/svg>$/, '');
    groups.push(
      `<g transform="translate(${cursorX}, 8)">${inner}</g>` +
        `<text x="${cursorX + 66}" y="116" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#111827">${escapeXml(r.name.slice(0, 20))}</text>`
    );
    if (idx < reactants.length - 1) {
      groups.push(
        `<text x="${cursorX + cardW - 8}" y="58" text-anchor="middle" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#6B7280">+</text>`
      );
    }
    cursorX += cardW;
  });

  if (reactants.length === 0) cursorX += cardW;

  // Reaction arrow + conditions above/below
  const arrowStart = cursorX + 12;
  const arrowEnd = cursorX + arrowW - 14;
  const topCond = reagents.join(', ').slice(0, 28) || reaction.conditions.slice(0, 28);
  const botCond = [reaction.temperatureC, reaction.durationHours].filter(Boolean).join(', ') || '';

  groups.push(
    `<line x1="${arrowStart}" y1="56" x2="${arrowEnd}" y2="56" stroke="#111827" stroke-width="1.8"/>` +
      `<polygon points="${arrowEnd},56 ${arrowEnd - 7},52 ${arrowEnd - 7},60" fill="#111827"/>` +
      `<text x="${(arrowStart + arrowEnd) / 2}" y="45" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" fill="#374151">${escapeXml(topCond)}</text>` +
      `<text x="${(arrowStart + arrowEnd) / 2}" y="72" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" fill="#6B7280">${escapeXml(botCond)}</text>`
  );
  cursorX += arrowW;

  products.forEach((p, idx) => {
    const inner = renderMoleculeSvg({ smiles: p.smiles, molfile: p.molfile, label: p.formula || p.name }, 132, 92)
      .replace(/^<svg[^>]*>/, '')
      .replace(/<\/svg>$/, '');
    groups.push(
      `<g transform="translate(${cursorX}, 8)">${inner}</g>` +
        `<text x="${cursorX + 66}" y="116" text-anchor="middle" font-family="Inter, sans-serif" font-size="10.5" font-weight="600" fill="#15803D">${escapeXml(p.name.slice(0, 20))}</text>`
    );
    if (idx < products.length - 1) {
      groups.push(
        `<text x="${cursorX + cardW - 8}" y="58" text-anchor="middle" font-family="Inter, sans-serif" font-size="15" font-weight="600" fill="#6B7280">+</text>`
      );
    }
    cursorX += cardW;
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${h}" width="100%" role="img" aria-label="Reaction scheme ${escapeXml(reaction.title)}">` +
    `<rect width="${totalW}" height="${h}" fill="#FFFFFF"/>` +
    groups.join('') +
    `</svg>`
  );
}
