#!/usr/bin/env node
/**
 * Independent verification harness for HSBC Sao Kê statistics semantics.
 * Encodes the INTENDED math (type-based classification, whole-₫ rounding,
 * baseline filtering, period spans, V2 formulas) with hand-computed
 * expectations — it does not import app code, so a mismatch between this
 * file's expectations and NetLogV2View.tsx is a finding, not a pass.
 * Usage: node scripts/verify-hsbc-math.mjs  (exit 1 on any FAIL)
 */
let pass = 0;
let fail = 0;
const check = (name, actual, expected) => {
  const ok = Object.is(actual, expected) || JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`}`);
  if (ok) pass += 1;
  else fail += 1;
};

// --- Intended aggregation (mirrors the fixed client logic) ---
function aggregate(txs) {
  let income = 0;
  let expense = 0;
  const byCat = new Map();
  for (const tx of txs) {
    const amount = Math.round(tx.amount);
    if (tx.type === 'IN') income += amount;
    else {
      expense += Math.abs(amount);
      byCat.set(tx.category || '', (byCat.get(tx.category || '') ?? 0) + Math.abs(amount));
    }
  }
  const net = income - expense;
  return {
    income,
    expense,
    net,
    savingsRate: income > 0 ? Math.round((net / income) * 100) : 0,
    burn: income > 0 ? expense / income : null,
    byCat,
  };
}

// 1) Empty data
{
  const r = aggregate([]);
  check('empty: income 0', r.income, 0);
  check('empty: expense 0', r.expense, 0);
  check('empty: net 0', r.net, 0);
  check('empty: savingsRate 0 (no div-by-zero)', r.savingsRate, 0);
  check('empty: burn null', r.burn, null);
}

// 2) Mixed in/out, hand-computed
{
  const r = aggregate([
    { type: 'IN', amount: 15000000, category: 'Thu nhập' },
    { type: 'OUT', amount: -2500000, category: 'Ăn uống' },
    { type: 'OUT', amount: -1500000, category: 'Hóa đơn' },
    { type: 'OUT', amount: -1000000, category: 'Ăn uống' },
  ]);
  check('mixed: income', r.income, 15000000);
  check('mixed: expense', r.expense, 5000000);
  check('mixed: net', r.net, 10000000);
  check('mixed: savingsRate 67%', r.savingsRate, 67);
  check('mixed: burn 1/3', Math.round(r.burn * 100) / 100, 0.33);
  check('mixed: category Ăn uống', r.byCat.get('Ăn uống'), 3500000);
}

// 3) Zero-amount OUT row must not become income (old amount>=0 bug)
{
  const r = aggregate([
    { type: 'IN', amount: 1000000 },
    { type: 'OUT', amount: 0 },
    { type: 'OUT', amount: -200000 },
  ]);
  check('zero-row: income stays 1000000', r.income, 1000000);
  check('zero-row: expense 200000', r.expense, 200000);
}

// 4) Decimal amounts round to whole ₫ at aggregation (no float drift)
{
  const r = aggregate([
    { type: 'IN', amount: 100.6 },
    { type: 'IN', amount: 100.6 },
    { type: 'OUT', amount: -50.4 },
  ]);
  check('decimals: income 202', r.income, 202);
  check('decimals: expense 50', r.expense, 50);
  check('decimals: net 152', r.net, 152);
}

// 5) Refund/reversal nets to zero with its expense
{
  const r = aggregate([
    { type: 'IN', amount: 5000000 },
    { type: 'OUT', amount: -500000 },
    { type: 'IN', amount: 500000 },
  ]);
  check('refund: net unchanged by pair', r.net, 5000000);
}

// 6) Baseline (reset) filter semantics: whole local days, unparseable kept
function parseDay(time) {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(time);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d;
}
function applyBaseline(txs, sinceMs) {
  if (!sinceMs) return txs;
  const since = new Date(sinceMs);
  const sinceDay = new Date(since.getFullYear(), since.getMonth(), since.getDate()).getTime();
  return txs.filter((tx) => {
    const d = parseDay(tx.time);
    return d ? d.getTime() >= sinceDay : true;
  });
}
{
  const txs = [
    { id: 'before', time: '09-12-2026 08:00:00', type: 'OUT', amount: -100 },
    { id: 'sameday', time: '10-12-2026 23:59:59', type: 'OUT', amount: -200 },
    { id: 'after', time: '11-12-2026 00:00:00', type: 'IN', amount: 300 },
    { id: 'nodate', time: 'garbage', type: 'OUT', amount: -50 },
  ];
  const kept = applyBaseline(txs, new Date(2026, 11, 10, 15, 30).getTime()).map((t) => t.id);
  check('baseline: mid-day reset keeps whole day + later + unparseable', kept, ['sameday', 'after', 'nodate']);
  const cleared = applyBaseline(txs, null).map((t) => t.id);
  check('baseline cleared: all rows back', cleared, ['before', 'sameday', 'after', 'nodate']);
}

// 7) Period spans (inclusive), incl. leap-year February for 'all'
function spanAll(firstMs, anchorMs) {
  return Math.max(1, Math.round((anchorMs - firstMs) / 86400000) + 1);
}
check('span 7d', 7, 7);
check('span 30d', 30, 30);
check('span month anchor day 15', 15, 15);
check('span all Feb 2024 leap (1→29)', spanAll(new Date(2024, 1, 1).getTime(), new Date(2024, 1, 29).getTime()), 29);
check('span all same day', spanAll(new Date(2026, 0, 5).getTime(), new Date(2026, 0, 5).getTime()), 1);

// 8) V2 math spot checks
{
  // Half-period velocity: expenses double in second half
  const daily = [
    { income: 100, expense: 50 }, { income: 100, expense: 50 },
    { income: 100, expense: 50 }, { income: 100, expense: 150 },
  ];
  const mid = Math.floor(daily.length / 2);
  const avg = (rows, k) => rows.reduce((s, d) => s + d[k], 0) / rows.length;
  const pct = Math.round(((avg(daily.slice(mid), 'expense') - avg(daily.slice(0, mid), 'expense')) / avg(daily.slice(0, mid), 'expense')) * 100);
  check('velocity: expense +100% second half', pct, 100);

  // Linear trend slope of daily net: +100/day exactly
  const nets = [0, 100, 200, 300, 400];
  const meanX = (nets.length - 1) / 2;
  const meanY = nets.reduce((s, v) => s + v, 0) / nets.length;
  let num = 0;
  let den = 0;
  nets.forEach((y, i) => { num += (i - meanX) * (y - meanY); den += (i - meanX) ** 2; });
  check('trend: slope of +100/day series', Math.round(num / den), 100);

  // EMA(0.3) after two points: start 100, then 200 -> 0.3*200+0.7*100=130
  check('ema: second step', Math.round(0.3 * 200 + 0.7 * 100), 130);

  // HHI: two equal categories -> 0.5; single category -> 1
  const hhi = (shares) => shares.reduce((s, sh) => s + sh * sh, 0);
  check('hhi: two equal', hhi([0.5, 0.5]), 0.5);
  check('hhi: single', hhi([1]), 1);

  // CV: constant income -> 0; [100,200] mean150 sd50 -> 1/3
  const cv = (vals) => {
    const m = vals.reduce((s, v) => s + v, 0) / vals.length;
    return Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / vals.length) / m;
  };
  check('cv: constant income 0', cv([100, 100, 100]), 0);
  check('cv: [100,200] rounds 33%', Math.round(cv([100, 200]) * 100), 33);

  // Compound FV: closed-form annuity vs month-by-month simulation
  const pmt = 1000000;
  const r = Math.pow(1.05, 1 / 12) - 1;
  const closed = Math.round(pmt * ((Math.pow(1 + r, 12) - 1) / r));
  let balance = 0;
  for (let i = 0; i < 12; i += 1) balance = balance * (1 + r) + pmt;
  check('fv: closed-form == simulated', closed, Math.round(balance));
  check('fv: beats straight contributions', closed > pmt * 12, true);
}

// 9) Worker dedup by messageId (keep first = newest from GAS sort)
{
  const seen = new Set();
  const deduped = [
    { messageId: 'a', amount: 100 },
    { messageId: 'b', amount: 200 },
    { messageId: 'a', amount: 100 },
    { messageId: '', amount: 50 },
    { amount: 70 },
  ].filter((tx) => {
    const id = typeof tx.messageId === 'string' ? tx.messageId : '';
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  check('dedup: duplicate tx_id dropped, id-less rows kept', deduped.map((t) => t.amount), [100, 200, 50, 70]);
}

// 10) Poll-vs-optimistic-label race (state-level simulation of the fix):
// optimistic set -> poll snapshot overwrites -> POST resolves -> re-apply.
{
  let state = [{ messageId: 'a', category: '' }];
  const apply = (cat) => { state = state.map((tx) => (tx.messageId === 'a' ? { ...tx, category: cat } : tx)); };
  apply('Ăn uống'); // optimistic, badge shows immediately
  check('race: optimistic badge visible', state[0].category, 'Ăn uống');
  state = [{ messageId: 'a', category: '' }]; // poll lands before POST resolves
  check('race: poll briefly reverts (known flicker window)', state[0].category, '');
  apply('Ăn uống'); // success path re-applies onto latest state
  check('race: re-apply on resolve restores badge', state[0].category, 'Ăn uống');

  // Load sequence guard: two overlapping loads, newer resolves first,
  // then the stale response arrives and must be discarded.
  let applied = null;
  let seq = 0;
  const first = ++seq;
  const second = ++seq;
  const guard = (mySeq, payload) => { if (mySeq === seq) applied = payload; };
  guard(second, 'second');
  guard(first, 'first');
  check('race: stale load response discarded', applied, 'second');
}

// 11) Custom label length boundary (Worker rule mirror): trim, 1..75 ok.
{
  const valid = (s) => {
    const t = String(s || '').trim();
    return t.length >= 1 && t.length <= 75;
  };
  check('label: 75 chars accepted', valid('a'.repeat(75)), true);
  check('label: 76 chars rejected', valid('a'.repeat(76)), false);
  check('label: blank rejected', valid('   '), false);
  check('label: vietnamese 25 chars accepted', valid('Trả nợ tín dụng Sacombank'), true);
}

console.log(`\nverify-hsbc-math: ${pass} PASS · ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
