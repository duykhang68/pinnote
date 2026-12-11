/**
 * NetLog (V2) backend — Google Apps Script.
 *
 * Ingests bank-alert emails forwarded via iPhone Shortcuts / Android
 * MacroDroid into the `Transactions` tab of a bound Google Sheet, and
 * serves them as token-protected JSON for the Cloudflare Worker proxy
 * (`GET /api/netlog/transactions` on shday.app).
 *
 * Deployment: see gas/README.md.
 */

const SHEET_NAME = 'Transactions';
const HEADERS = ['Message_ID', 'Time', 'Amount', 'Type', 'Raw_Content', 'Bank', 'Ingested_At'];
const PROCESSED_LABEL = 'NetLog_Processed';
const API_TOKEN_PROPERTY = 'API_TOKEN';
const SPREADSHEET_ID_PROPERTY = 'SPREADSHEET_ID';
const FOLDER_ID_PROPERTY = 'NETLOG_DRIVE_FOLDER_ID';
// Drive folder holding the NetLog sheet (owner-configured; override via
// script property NETLOG_DRIVE_FOLDER_ID).
const FALLBACK_FOLDER_ID = '1PyBbQW8b2Mz7dmyg3nX_sXHADiz4mFYp';
const SHEET_FILE_NAME = 'NetLog Transactions';
const SEARCH_QUERY = 'is:unread -label:NetLog_Processed ("VCB |" OR "Số dư TK VCB")';
const MAX_SCAN_PER_RUN = 100;

function jsonOutput_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function getSpreadsheet_() {
  // 1) Bound script (opened from inside the Sheet) always wins.
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const props = PropertiesService.getScriptProperties();
  // 2) Exact spreadsheet id pin (most deterministic).
  const spreadsheetId = props.getProperty(SPREADSHEET_ID_PROPERTY);
  if (spreadsheetId) return SpreadsheetApp.openById(spreadsheetId);
  // 3) Find the sheet inside the Drive folder: exact file name first,
  //    otherwise the most recently modified Google Sheet in the folder.
  const folderId = props.getProperty(FOLDER_ID_PROPERTY) || FALLBACK_FOLDER_ID;
  const files = DriveApp.getFolderById(folderId).getFilesByType(MimeType.GOOGLE_SHEETS);
  let latest = null;
  while (files.hasNext()) {
    const file = files.next();
    if (file.getName() === SHEET_FILE_NAME) return SpreadsheetApp.openById(file.getId());
    if (!latest || file.getLastUpdated() > latest.getLastUpdated()) latest = file;
  }
  if (latest) return SpreadsheetApp.openById(latest.getId());
  throw new Error('No Google Sheet found in NetLog folder ' + folderId +
    '. Create one there or set script property ' + SPREADSHEET_ID_PROPERTY + '.');
}

function getSheet_() {
  const ss = getSpreadsheet_();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

function ensureSheetSchema() {
  const sheet = getSheet_();
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    return;
  }
  const firstRow = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  const matches = HEADERS.every(function (h, i) { return String(firstRow[i]).trim() === h; });
  if (!matches) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
}

function processedLabel_() {
  return GmailApp.getUserLabelByName(PROCESSED_LABEL) ||
    GmailApp.createLabel(PROCESSED_LABEL);
}

function parseAmount_(parts, fullText) {
  if (parts && parts.length > 1) {
    const cleaned = String(parts[1]).replace(/,/g, '').replace(/\s+/g, '');
    const parsed = parseInt(cleaned, 10);
    if (!isNaN(parsed) && parsed !== 0) return parsed;
  }
  const match = String(fullText || '').match(/([+-][\d,]+)(?=\s*VND)/);
  if (match) {
    const fallback = parseInt(match[1].replace(/,/g, ''), 10);
    if (!isNaN(fallback) && fallback !== 0) return fallback;
  }
  return 0;
}

function extractNotificationTime_(text) {
  // VCB notification/SMS format: "lúc 11-12-2026 18:33:04" (dd-MM-yyyy).
  const lucMatch = String(text).match(/lúc\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})/);
  if (lucMatch) return lucMatch[1];
  const slashMatch = String(text).match(/(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})/);
  return slashMatch ? slashMatch[1] : '';
}

function parseMessage_(message) {
  const subject = String(message.getSubject() || '');
  const body = String(message.getBody() || '');
  const fullText = subject + '\n' + body;

  let payloadLine = '';
  if (subject.indexOf('|') !== -1) {
    payloadLine = subject;
  } else {
    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].indexOf('|') !== -1) { payloadLine = lines[i]; break; }
    }
    if (!payloadLine) payloadLine = lines[0] || '';
  }

  if (payloadLine.indexOf('|') !== -1) {
    // Standardized format: BANK | AMOUNT | TIME | RAW_CONTENT
    const parts = payloadLine.split('|');
    const bank = parts[0] && parts[0].trim() ? parts[0].trim() : 'VCB';
    const amount = parseAmount_(parts, fullText);
    const time = parts[2] && parts[2].trim()
      ? parts[2].trim()
      : (extractNotificationTime_(fullText) || message.getDate().toISOString());
    let rawContent = parts.slice(3).join('|').trim();
    if (!rawContent) rawContent = body.trim().slice(0, 500);
    return { bank: bank, amount: amount, time: time, rawContent: rawContent };
  }

  // Raw notification/SMS text forwarded verbatim (e.g. subject
  // "NetLog: Số dư TK VCB 0071000703*** +3,302 VND lúc 11-12-2026 18:33:04..."):
  // bank from the VCB marker, amount via the signed-VND regex fallback,
  // time from the "lúc ..." clause, raw content = body (preferred) or subject.
  const bank = /VCB/.test(fullText) ? 'VCB' : 'UNKNOWN';
  const amount = parseAmount_(null, fullText);
  const time = extractNotificationTime_(fullText) || message.getDate().toISOString();
  const rawSource = body.trim() ? body : subject;
  const rawContent = rawSource.replace(/\s+/g, ' ').trim().slice(0, 500);
  return { bank: bank, amount: amount, time: time, rawContent: rawContent };
}

function ingestBankEmails() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, skipped: 'locked' };
  try {
    ensureSheetSchema();
    const sheet = getSheet_();
    const label = processedLabel_();

    const existingIds = {};
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) existingIds[String(ids[i][0])] = true;
    }

    const threads = GmailApp.search(SEARCH_QUERY, 0, MAX_SCAN_PER_RUN);
    const newRows = [];
    let processed = 0;

    for (let t = 0; t < threads.length; t++) {
      const messages = threads[t].getMessages();
      for (let m = 0; m < messages.length; m++) {
        const message = messages[m];
        if (typeof message.isUnread === 'function' && !message.isUnread()) continue;
        const messageId = message.getId();
        const parsed = parseMessage_(message);

        if (!existingIds[messageId] && parsed.amount !== 0) {
          newRows.push([
            messageId,
            parsed.time,
            parsed.amount,
            parsed.amount > 0 ? 'IN' : 'OUT',
            parsed.rawContent,
            parsed.bank,
            new Date().toISOString(),
          ]);
          existingIds[messageId] = true;
        }
        message.addLabel(label);
        message.markRead();
        processed++;
      }
    }

    if (newRows.length > 0) sheet.appendRows(newRows);
    return { ok: true, processed: processed, appended: newRows.length };
  } finally {
    lock.releaseLock();
  }
}

function setupTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'ingestBankEmails') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('ingestBankEmails').timeBased().everyMinutes(5).create();
  ensureSheetSchema();
}

function readAllTransactions_() {
  ensureSheetSchema();
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const rows = [];
  for (let i = 0; i < values.length; i++) {
    const amount = Number(values[i][2]);
    if (isNaN(amount)) continue;
    rows.push({
      messageId: String(values[i][0]),
      time: String(values[i][1]),
      amount: amount,
      type: String(values[i][3]),
      rawContent: String(values[i][4]),
      bank: String(values[i][5]),
      ingestedAt: String(values[i][6]),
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

  const allRows = readAllTransactions_();

  let totalIncome = 0;
  let totalExpense = 0;
  for (let i = 0; i < allRows.length; i++) {
    if (allRows[i].amount > 0) totalIncome += allRows[i].amount;
    if (allRows[i].amount < 0) totalExpense += Math.abs(allRows[i].amount);
  }
  const netBalance = totalIncome - totalExpense;
  const summary = {
    netBalance: netBalance,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    savingsRate: totalIncome > 0 ? Math.round((netBalance / totalIncome) * 1000) / 10 : 0,
    transactionCount: allRows.length,
    lastSyncedAt: allRows.length > 0 ? allRows[allRows.length - 1].ingestedAt : null,
  };

  const typeFilter = String(params.type || 'ALL').toUpperCase();
  const search = String(params.search || '').trim().toLowerCase();
  let limit = parseInt(params.limit || '200', 10);
  if (isNaN(limit) || limit < 1) limit = 200;
  if (limit > 500) limit = 500;

  const filtered = allRows.filter(function (row) {
    if ((typeFilter === 'IN' || typeFilter === 'OUT') && row.type !== typeFilter) return false;
    if (search && row.rawContent.toLowerCase().indexOf(search) === -1 &&
        row.bank.toLowerCase().indexOf(search) === -1) return false;
    return true;
  });

  // Newest first: ingestion order (later rows are newer).
  filtered.reverse();

  return jsonOutput_({
    ok: true,
    configured: true,
    summary: summary,
    transactions: filtered.slice(0, limit),
  });
}
