/**
 * NetLog reader — Google Apps Script (READ-ONLY).
 *
 * Reads the HSBC statement sheet (Transactions tab) and serves it as
 * token-protected JSON for the Cloudflare Worker proxy
 * (`GET /api/netlog/transactions` on shday.app).
 *
 * STRICTLY READ-ONLY: this script never writes to the HSBC sheet —
 * no appends, no header creation, no tab creation. The HSBC watcher
 * GAS project remains the only writer of that sheet. If the expected
 * tab/schema is missing, doGet returns an error instead of "fixing"
 * the sheet.
 *
 * Spreadsheet resolution order (each candidate must also pass the
 * HSBC schema check — first header cell "tx_id" — otherwise the next
 * candidate is tried, so a legacy bound sheet can never shadow HSBC):
 *   1. Script property SPREADSHEET_ID (set it to the HSBC sheet id)
 *   2. Bound spreadsheet (only when its schema is the HSBC schema)
 *   3. Drive folder NETLOG_DRIVE_FOLDER_ID / built-in fallback folder:
 *      file named "HSBC Balance Tracker" first, else the most recently
 *      modified Google Sheet whose schema is the HSBC schema.
 */

const SHEET_TAB_NAME = 'Transactions';
const API_TOKEN_PROPERTY = 'API_TOKEN';
const SPREADSHEET_ID_PROPERTY = 'SPREADSHEET_ID';
const FOLDER_ID_PROPERTY = 'NETLOG_DRIVE_FOLDER_ID';
const FALLBACK_FOLDER_ID = '1KU7-BUjnaLubhNqQ0ZEJ1MyHOKDhL5I0';
const SHEET_FILE_NAME = 'HSBC Balance Tracker';
const TIMEZONE = 'Asia/Ho_Chi_Minh';
// HSBC sheet columns:
// tx_id | occurred_at | account_masked | direction | amount | currency |
// balance_after | raw_message | status | synced_at
const HSBC_COLUMN_COUNT = 10;

function jsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheetHasHsbcSchema_(ss) {
  try {
    const sheet = ss.getSheetByName(SHEET_TAB_NAME);
    if (!sheet || sheet.getLastRow() < 1) return false;
    const header = sheet.getRange(1, 1, 1, HSBC_COLUMN_COUNT).getValues()[0];
    return String(header[0] || '').trim() === 'tx_id';
  } catch (e) {
    return false;
  }
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  // 1) Exact spreadsheet pin wins — even over a bound spreadsheet, so a
  //    project originally bound to an older sheet still reads HSBC.
  const spreadsheetId = props.getProperty(SPREADSHEET_ID_PROPERTY);
  if (spreadsheetId) {
    const pinned = SpreadsheetApp.openById(spreadsheetId);
    if (sheetHasHsbcSchema_(pinned)) return pinned;
    Logger.log('SPREADSHEET_ID tro toi sheet khong dung schema HSBC, thu nguon khac.');
  }
  // 2) Bound spreadsheet — only when it actually holds the HSBC schema
  //    (a legacy bound sheet with the old NetLog schema is skipped).
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && sheetHasHsbcSchema_(active)) return active;
  if (active) Logger.log('Bound sheet khong dung schema HSBC, bo qua.');
  // 3) Drive folder lookup: exact file name first, otherwise the most
  //    recently modified Google Sheet with the HSBC schema.
  const folderId = props.getProperty(FOLDER_ID_PROPERTY) || FALLBACK_FOLDER_ID;
  const files = DriveApp.getFolderById(folderId).getFilesByType(MimeType.GOOGLE_SHEETS);
  let latestValid = null;
  while (files.hasNext()) {
    const file = files.next();
    const candidate = SpreadsheetApp.openById(file.getId());
    if (!sheetHasHsbcSchema_(candidate)) continue;
    if (file.getName() === SHEET_FILE_NAME) return candidate;
    if (!latestValid || file.getLastUpdated() > latestValid.file.getLastUpdated()) {
      latestValid = { file: file, spreadsheet: candidate };
    }
  }
  if (latestValid) return latestValid.spreadsheet;
  throw new Error('No Google Sheet with HSBC schema found. Set script property SPREADSHEET_ID to the HSBC sheet id.');
}

function getSheetReadOnly_() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName(SHEET_TAB_NAME);
  if (!sheet) {
    throw new Error('Tab "' + SHEET_TAB_NAME + '" not found. Reader is read-only and will not create it.');
  }
  return sheet;
}

function formatOccurred_(isoValue) {
  const raw = String(isoValue || '').trim();
  if (!raw) return '';
  const parsed = new Date(raw);
  if (isNaN(parsed.getTime())) return raw;
  try {
    return Utilities.formatDate(parsed, TIMEZONE, 'dd-MM-yyyy HH:mm:ss');
  } catch (e) {
    return raw;
  }
}

function readAllHsbcTransactions_() {
  const sheet = getSheetReadOnly_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const header = sheet.getRange(1, 1, 1, HSBC_COLUMN_COUNT).getValues()[0];
  if (String(header[0] || '').trim() !== 'tx_id') {
    throw new Error('Unexpected sheet schema: first header cell is not "tx_id". Reader is read-only and will not modify the sheet.');
  }
  const values = sheet.getRange(2, 1, lastRow - 1, HSBC_COLUMN_COUNT).getValues();
  const rows = [];
  for (let i = 0; i < values.length; i++) {
    const txId = String(values[i][0] || '').trim();
    if (!txId) continue;
    const directionRaw = String(values[i][3] || '').trim().toLowerCase();
    const amountAbs = Math.abs(Number(values[i][4]) || 0);
    const occurredIso = String(values[i][1] || '').trim();
    rows.push({
      messageId: txId,
      occurredIso: occurredIso,
      occurredTs: Date.parse(occurredIso) || 0,
      direction: directionRaw === 'out' ? 'out' : 'in',
      amountAbs: amountAbs,
      balanceAfter: Number(values[i][6]) || 0,
      rawContent: String(values[i][7] || '').trim(),
      syncedAt: String(values[i][9] || '').trim(),
    });
  }
  return rows;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const expectedToken = PropertiesService.getScriptProperties().getProperty(API_TOKEN_PROPERTY);
  if (!expectedToken || params.token !== expectedToken) {
    return jsonOutput_({ ok: false, error: 'Unauthorized' });
  }

  let allRows;
  try {
    allRows = readAllHsbcTransactions_();
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err && err.message ? err.message : err) });
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let latestBalanceAfter = 0;
  let latestTs = -Infinity;
  let lastSyncedAt = null;
  for (let i = 0; i < allRows.length; i++) {
    const row = allRows[i];
    if (row.direction === 'in') totalIncome += row.amountAbs;
    else totalExpense += row.amountAbs;
    if (row.occurredTs >= latestTs) {
      latestTs = row.occurredTs;
      latestBalanceAfter = row.balanceAfter;
    }
    if (row.syncedAt && (!lastSyncedAt || row.syncedAt > lastSyncedAt)) {
      lastSyncedAt = row.syncedAt;
    }
  }
  const netBalance = allRows.length > 0 ? latestBalanceAfter : totalIncome - totalExpense;
  const summary = {
    // Semantics for /hsbc-sao-ke: netBalance = current balance from the
    // latest statement row's balance_after (kept in the legacy field name
    // so the existing UI contract does not change).
    netBalance: netBalance,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    savingsRate: totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 1000) / 10 : 0,
    transactionCount: allRows.length,
    lastSyncedAt: lastSyncedAt,
  };

  const typeFilter = String(params.type || 'ALL').toUpperCase();
  const search = String(params.search || '').trim().toLowerCase();
  let limit = parseInt(params.limit || '200', 10);
  if (isNaN(limit) || limit < 1) limit = 200;
  if (limit > 500) limit = 500;

  const filtered = allRows.filter(function (row) {
    const type = row.direction === 'out' ? 'OUT' : 'IN';
    if ((typeFilter === 'IN' || typeFilter === 'OUT') && type !== typeFilter) return false;
    if (search && row.rawContent.toLowerCase().indexOf(search) === -1 &&
        row.messageId.toLowerCase().indexOf(search) === -1) return false;
    return true;
  });

  // Newest first by actual occurred time.
  filtered.sort(function (a, b) { return b.occurredTs - a.occurredTs; });

  const transactions = filtered.slice(0, limit).map(function (row) {
    const isOut = row.direction === 'out';
    return {
      messageId: row.messageId,
      time: formatOccurred_(row.occurredIso),
      amount: isOut ? -row.amountAbs : row.amountAbs,
      type: isOut ? 'OUT' : 'IN',
      rawContent: row.rawContent,
      bank: 'HSBC',
      ingestedAt: row.syncedAt,
    };
  });

  return jsonOutput_({
    ok: true,
    configured: true,
    summary: summary,
    transactions: transactions,
  });
}
