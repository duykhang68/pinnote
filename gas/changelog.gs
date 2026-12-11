/**
 * HSBC Balance Tracker — Changelog monitor (READ-ONLY on Transactions).
 *
 * Paste this file into the existing HSBC watcher Apps Script project as an
 * ADDITIONAL script file (do not replace Code.gs). It never writes to the
 * Transactions tab and never changes the watcher's runWatchAndSync flow.
 * The only sheet it writes to is the new "Changelog" tab in the same
 * workbook, where it records:
 *   - SYNCED      : a row's synced_at became filled/changed (watcher pushed
 *                   that row to Cloudflare D1)
 *   - ROW_ADDED   : a new tx_id appeared on Transactions
 *   - ROW_CHANGED : a cell value changed (field-level old -> new)
 *   - ROW_REMOVED : a tx_id disappeared
 *   - BASELINE    : first run snapshot (no per-row events emitted)
 *
 * Setup (once, in the editor):
 *   1. Run setupChangelogMonitor() and Allow the requested permissions.
 *      This creates the Changelog tab/headers and a 5-minute trigger.
 *   2. Run monitorChangelog() once to store the baseline snapshot.
 *
 * Detection is poll-based (every 5 minutes), so an edit and its sync may
 * appear in the same poll; field-level old/new values are preserved.
 */

const CHANGELOG_CONFIG = {
  SPREADSHEET_ID: '1xEk8FXW5vRZyvwX9ykLy-i15G2PjLtMyjJy94lXcaLw',
  SOURCE_TAB_NAME: 'Transactions',
  CHANGELOG_TAB_NAME: 'Changelog',
  TIMEZONE: 'Asia/Ho_Chi_Minh',
  SNAPSHOT_PROPERTY: 'CHANGELOG_SNAPSHOT_V1',
};

const SOURCE_HEADERS = [
  'tx_id',
  'occurred_at',
  'account_masked',
  'direction',
  'amount',
  'currency',
  'balance_after',
  'raw_message',
  'status',
  'synced_at',
];

const CHANGELOG_HEADERS = [
  'logged_at',
  'event_type',
  'tx_id',
  'field',
  'old_value',
  'new_value',
  'details',
];

const SYNCED_AT_INDEX = 9; // column J in Transactions

function setupChangelogMonitor() {
  ensureChangelogTab_();
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'monitorChangelog') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('monitorChangelog').timeBased().everyMinutes(5).create();
  beautifyAllTabs_();
  Logger.log('Changelog monitor: trigger 5 phut da duoc tao.');
}

function monitorChangelog() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    Logger.log('Changelog monitor: dang co luot chay song song, bo qua.');
    return;
  }
  try {
    const changelogSheet = ensureChangelogTab_();
    const current = readTransactionsSnapshot_();
    const props = PropertiesService.getScriptProperties();
    const rawSnapshot = props.getProperty(CHANGELOG_CONFIG.SNAPSHOT_PROPERTY);
    const now = Utilities.formatDate(new Date(), CHANGELOG_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');

    if (!rawSnapshot) {
      props.setProperty(CHANGELOG_CONFIG.SNAPSHOT_PROPERTY, JSON.stringify(current));
      appendChangelogRows_(changelogSheet, [[
        now,
        'BASELINE',
        '',
        '',
        '',
        '',
        'Snapshot dau tien: ' + Object.keys(current).length + ' dong giao dich',
      ]]);
      beautifyAllTabs_();
      Logger.log('Changelog monitor: da tao baseline voi ' + Object.keys(current).length + ' dong.');
      return;
    }

    const previous = JSON.parse(rawSnapshot);
    const events = diffSnapshots_(previous, current, now);
    if (events.length > 0) {
      appendChangelogRows_(changelogSheet, events);
    }
    props.setProperty(CHANGELOG_CONFIG.SNAPSHOT_PROPERTY, JSON.stringify(current));
    beautifyAllTabs_();
    Logger.log('Changelog monitor: ' + events.length + ' su kien moi.');
  } finally {
    lock.releaseLock();
  }
}

function ensureChangelogTab_() {
  const ss = SpreadsheetApp.openById(CHANGELOG_CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheetByName(CHANGELOG_CONFIG.CHANGELOG_TAB_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CHANGELOG_CONFIG.CHANGELOG_TAB_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(CHANGELOG_HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readTransactionsSnapshot_() {
  const ss = SpreadsheetApp.openById(CHANGELOG_CONFIG.SPREADSHEET_ID);
  const sheet = ss.getSheetByName(CHANGELOG_CONFIG.SOURCE_TAB_NAME);
  if (!sheet) {
    throw new Error('Khong tim thay tab ' + CHANGELOG_CONFIG.SOURCE_TAB_NAME + ' (reader chi doc, khong tu tao tab).');
  }
  const lastRow = sheet.getLastRow();
  const snapshot = {};
  if (lastRow < 2) return snapshot;
  const values = sheet.getRange(2, 1, lastRow - 1, SOURCE_HEADERS.length).getValues();
  for (let i = 0; i < values.length; i++) {
    const row = values[i].map(function (v) { return String(v == null ? '' : v); });
    const txId = String(row[0] || '').trim();
    if (txId) snapshot[txId] = row;
  }
  return snapshot;
}

function diffSnapshots_(previous, current, now) {
  const events = [];
  const allIds = {};
  Object.keys(previous).forEach(function (id) { allIds[id] = true; });
  Object.keys(current).forEach(function (id) { allIds[id] = true; });

  Object.keys(allIds).forEach(function (txId) {
    const before = previous[txId];
    const after = current[txId];

    if (!before && after) {
      events.push([
        now, 'ROW_ADDED', txId, '', '',
        after[SYNCED_AT_INDEX] || '',
        'occurred_at=' + after[1] + ' amount=' + after[3] + after[4] + ' ' + after[5],
      ]);
      return;
    }
    if (before && !after) {
      events.push([
        now, 'ROW_REMOVED', txId, '', before.join(' | '), '',
        'occurred_at=' + before[1] + ' amount=' + before[3] + before[4] + ' ' + before[5],
      ]);
      return;
    }
    if (!before || !after) return;

    for (let c = 0; c < SOURCE_HEADERS.length; c++) {
      const oldValue = String(before[c] || '');
      const newValue = String(after[c] || '');
      if (oldValue === newValue) continue;
      const field = SOURCE_HEADERS[c];
      if (c === SYNCED_AT_INDEX) {
        events.push([
          now, 'SYNCED', txId, field, oldValue, newValue,
          'occurred_at=' + after[1] + ' amount=' + after[3] + after[4] + ' ' + after[5],
        ]);
      } else {
        events.push([now, 'ROW_CHANGED', txId, field, oldValue, newValue, '']);
      }
    }
  });

  return events;
}

function appendChangelogRows_(sheet, rows) {
  if (!rows || rows.length === 0) return;
  const startRow = sheet.getLastRow() + 1;
  sheet.getRange(startRow, 1, rows.length, CHANGELOG_HEADERS.length).setValues(rows);
}

/**
 * Formatting only — never writes cell values. Keeps every non-empty tab
 * evenly sized: known columns get fixed sensible widths (long-text columns
 * get wide + wrapped), other columns are sized from sampled content clamped
 * to a sane range, long-text columns wrap while the rest clip, the header
 * row is frozen, and row heights auto-fit the wrapped text. Idempotent and
 * safe to run on every monitor poll; a failure on one tab is logged and
 * does not stop the other tabs or the monitor itself.
 */
const COLUMN_WIDTHS_ = {
  tx_id: 190,
  occurred_at: 175,
  account_masked: 135,
  direction: 95,
  amount: 135,
  currency: 85,
  balance_after: 155,
  raw_message: 520,
  status: 110,
  synced_at: 175,
  logged_at: 165,
  event_type: 125,
  field: 105,
  old_value: 240,
  new_value: 240,
  details: 420,
};

const WRAP_HEADERS_ = ['raw_message', 'details', 'old_value', 'new_value'];

function beautifyAllTabs_() {
  const ss = SpreadsheetApp.openById(CHANGELOG_CONFIG.SPREADSHEET_ID);
  const sheets = ss.getSheets();
  for (let s = 0; s < sheets.length; s++) {
    const sheet = sheets[s];
    try {
      beautifySheet_(sheet);
    } catch (err) {
      Logger.log('Beautify bo qua tab ' + sheet.getName() + ': ' + err.message);
    }
  }
}

function beautifySheet_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow === 0 || lastCol === 0) return;

  const sampleRows = Math.min(lastRow, 200);
  const values = sheet.getRange(1, 1, sampleRows, lastCol).getValues();
  const headers = values[0].map(function (v) { return String(v || '').trim().toLowerCase(); });

  let hasWrapColumn = false;
  for (let c = 0; c < lastCol; c++) {
    const header = headers[c] || '';
    const width = COLUMN_WIDTHS_[header] || estimateColumnWidth_(header, values, c);
    sheet.setColumnWidth(c + 1, width);

    const wrap = WRAP_HEADERS_.indexOf(header) !== -1;
    if (wrap) hasWrapColumn = true;
    const target = lastRow > 1 ? sheet.getRange(2, c + 1, lastRow - 1, 1) : sheet.getRange(1, c + 1, 1, 1);
    target.setWrapStrategy(wrap ? SpreadsheetApp.WrapStrategy.WRAP : SpreadsheetApp.WrapStrategy.CLIP);
  }

  if (sheet.getFrozenRows() < 1) sheet.setFrozenRows(1);
  if (hasWrapColumn && lastRow > 1) {
    sheet.autoResizeRows(2, Math.min(lastRow - 1, 300));
  }
}

function estimateColumnWidth_(header, values, colIndex) {
  let maxLen = String(header || '').length;
  for (let r = 0; r < values.length; r++) {
    const len = String(values[r][colIndex] == null ? '' : values[r][colIndex]).length;
    if (len > maxLen) maxLen = len;
  }
  const estimated = maxLen * 8 + 24;
  return Math.max(90, Math.min(estimated, 260));
}
