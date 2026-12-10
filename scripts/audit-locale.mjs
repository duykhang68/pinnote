#!/usr/bin/env node
/**
 * Locale audit guard — flags hard-coded JSX text (sentences rendered
 * literally instead of through the locale `pick({vi, en})` mechanism)
 * in the given files. Usage: node scripts/audit-locale.mjs <file...>
 * Exits 1 when violations are found. JSX text that is a single word /
 * symbol / pure code (VI, EN, $, %) is allowed.
 */
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node scripts/audit-locale.mjs <file...>');
  process.exit(2);
}

let violations = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, idx) => {
    // JSX text nodes: >Some Sentence< with at least two words.
    const re = />([^<>{}]+)</g;
    let m;
    while ((m = re.exec(line)) !== null) {
      const text = m[1].trim();
      if (!text) continue;
      if (!/\s/.test(text)) continue; // single word/symbol allowed
      if (/^[\d\s.,:%$·—–-]+$/.test(text)) continue;
      if (/^(VI|EN)$/.test(text)) continue;
      // Proper names / code identifiers identical in both locales.
      if (/^(A4 PDF|PWA &amp; Chrome MV3|PWA Cloud \+ Vault|Chrome MV3 Bridge|API Tier|Blind Box|\+1 Labubu|npm run build|dist\/.*|chrome:\/\/extensions|extension-manifest\.json)$/.test(text)) continue;
      if (/^\d+(\s*\/\s*\d+)+$/.test(text)) continue; // HTTP status code lists
      console.log(`${file}:${idx + 1}: ${text.slice(0, 110)}`);
      violations++;
    }
  });
}
console.log(`[audit-locale] ${files.length} file(s), ${violations} hard-coded JSX sentence(s)`);
process.exit(violations > 0 ? 1 : 0);
