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

const VI_DIACRITIC = /[àáâãèéêìíòóôõùúăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/;
const EN_STOPWORDS = /\b(the|and|your|you|with|from|this|that|are|will|when|once|per|not|yet)\b/gi;
// English plan names that must never appear inside a `vi:` string (Batch 1+).
const EN_PLAN_TOKENS = /\b(Daily Limit|Lifetime License|Student\s*\/\s*Educator|Student\/Educator|3-Devices\/Profiles|\bMonthly\b|\bYearly\b)/;

function auditStringLiteral(file, lineNo, literal, violationsRef) {
  const text = literal.trim();
  if (text.length < 8) return;
  const hasDiacritic = VI_DIACRITIC.test(text);
  // Stacked VI + EN inside one literal: diacritic text + separator + EN stopword.
  if (hasDiacritic && /\s(\/|·)\s[A-Za-z]*\b(the|and|your|are|will|once|when|not|yet)\b/.test(text)) {
    console.log(`${file}:${lineNo}: STACKED ${text.slice(0, 110)}`);
    violationsRef.count++;
  }
}

let violations = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const counter = { count: 0 };
  lines.forEach((line, idx) => {
    // Bilingual-pair field checks (vi:/en: literals in pick/catalog data).
    for (const m of line.matchAll(/\b(vi|en):\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g)) {
      const field = m[1];
      const text = (m[2] ?? m[3] ?? m[4] ?? '').trim();
      if (text.length < 4) continue;
      if (field === 'vi') {
        if (EN_PLAN_TOKENS.test(text)) {
          console.log(`${file}:${idx + 1}: VI-EN-PLAN ${text.slice(0, 110)}`);
          counter.count++;
        } else if (!VI_DIACRITIC.test(text) && (text.match(EN_STOPWORDS) || []).length >= 2) {
          console.log(`${file}:${idx + 1}: VI-EN-SENTENCE ${text.slice(0, 110)}`);
          counter.count++;
        }
      } else if (VI_DIACRITIC.test(text)) {
        console.log(`${file}:${idx + 1}: EN-VI-LEAK ${text.slice(0, 110)}`);
        counter.count++;
      }
    }
    // Stacked literals anywhere on the line.
    for (const m of line.matchAll(/'([^']*)'|`([^`]*)`/g)) {
      auditStringLiteral(file, idx + 1, m[1] ?? m[2] ?? '', counter);
    }
    violations += counter.count; counter.count = 0;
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
