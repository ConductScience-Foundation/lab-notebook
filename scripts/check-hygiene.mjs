#!/usr/bin/env node
/**
 * Zero-leakage repository hygiene check for ConductScience Foundation open-source releases.
 * Fails CI on any accidental secret, personal workstation path, internal hostname, or retired repo link.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', '.next', 'out', 'coverage', '.labnotebook']);
const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.yml', '.yaml', '.css', '.svg', '.cff', '']);

const RULES = [
  { name: 'Secret API key', regex: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'GitHub token', regex: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/ },
  { name: 'Private PEM key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/ },
  { name: 'Windows personal path', regex: /[A-Za-z]:\\Users\\[A-Za-z0-9_.-]+/ },
  { name: 'Personal home path', regex: /\/(?:Users\/Shuha|home\/n771607)\b/ },
  { name: 'Internal server hostname', regex: /\b(?:gliaserver|vm-cs-eln-prod|eln-test\.conductsci\.com|conductgraph-lookup:8094)\b/i },
  { name: 'Internal Tailscale IP', regex: /\b100\.104\.81\.22\b/ },
  { name: 'Retired private repo', regex: /\b(?:cs-ref-audit|artemis-ii-conductsignal-submission|share2-harvest-files)\b/i },
  { name: 'Disallowed 501(c)(3) claim', regex: /\b(?:501\(c\)\(3\)|tax-deductible)\b/i },
];

function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(full));
    else if (ent.isFile() && TEXT_EXTS.has(path.extname(ent.name).toLowerCase())) out.push(full);
  }
  return out;
}

const SELF_REL = 'scripts/check-hygiene.mjs';
let scanned = 0;
const findings = [];

for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  if (rel === SELF_REL || rel === 'package-lock.json') continue;
  const content = fs.readFileSync(file, 'utf8');
  scanned++;
  for (const rule of RULES) {
    const m = rule.regex.exec(content);
    if (m) findings.push(`${rel}: ${rule.name} (${m[0].slice(0, 36)})`);
  }
}

if (findings.length > 0) {
  console.error(`Hygiene check FAILED (${findings.length} violation(s)):`);
  for (const f of findings) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`Hygiene check PASSED: scanned ${scanned} files -> 0 violations.`);
