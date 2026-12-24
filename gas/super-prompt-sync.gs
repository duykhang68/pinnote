/**
 * Super Prompt: gửi thay đổi từ Google Sheets sang shday.app (delta, có chữ ký HMAC).
 *
 * Thêm file này vào CẢ HAI project Apps Script đang có (xem gas/README.md):
 *   1. Thêm một dòng đầu tiên trong hàm doPost(e) sẵn có, phần còn lại giữ nguyên:
 *        const sp = spHandle(e); if (sp) return sp;
 *   2. Project Settings > Script Properties, thêm:
 *        SP_SYNC_SECRET  trùng SHIPKIT_SECRET_TOKEN (project tab iOS) hoặc PRM_SECRET_TOKEN (project còn lại)
 *        SP_SOURCES      {"ios":{"spreadsheetId":"...","gid":0}}
 *                        hoặc {"all_code":{"spreadsheetId":"...","gid":0},"smart_dashboard":{"spreadsheetId":"...","gid":0}}
 *   3. Chạy hàm spSetup() và cấp quyền.
 *   4. Deploy > Manage deployments > Edit > New version, để giữ nguyên địa chỉ /exec.
 *
 * Không ghi secret hay Sheet ID vào file này: repo công khai.
 * Sends only changed rows; never logs row content.
 */
const SP_ENDPOINT = 'https://shday.app/api/super-prompt/sync';
const SP_BATCH = 10;
/** Phải trùng CONTENT_COLUMNS trong worker/superPromptSync.ts. */
const SP_COLUMNS = { ios: [0, 1, 2, 3, 4, 5, 6], all_code: [0, 1, 2, 3, 5, 7] };
/** Dòng thiếu một trong hai cột này thì bỏ qua (tiêu đề, nội dung). */
const SP_REQUIRED = { ios: [3, 4], all_code: [3, 7] };

/** Cài trigger: chạy ngay khi có người sửa Sheet, và mỗi 5 phút để bắt các dòng do API hoặc script ghi. */
function spSetup() {
  spProperty_('SP_SYNC_SECRET');
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === 'spSyncChanged') ScriptApp.deleteTrigger(trigger);
  });
  new Set(Object.values(spSources_()).map((source) => source.spreadsheetId)).forEach((id) => {
    ScriptApp.newTrigger('spSyncChanged').forSpreadsheet(id).onChange().create();
  });
  ScriptApp.newTrigger('spSyncChanged').timeBased().everyMinutes(5).create();
}

/** Trigger gọi hàm này: chỉ đọc Sheet khi file có thay đổi từ lần gửi trước. */
function spSyncChanged() {
  spSync_(false);
}

/** Nút "Sync ngay" trên trang quản trị. Trả null khi yêu cầu không phải của Super Prompt, để doPost cũ xử lý tiếp. */
function spHandle(event) {
  let request = null;
  try { request = JSON.parse(event.postData.contents); } catch (error) { return null; }
  if (!request || request.action !== 'super-prompt-sync') return null;
  let ok = false;
  try {
    const { ts, sig } = request;
    const store = PropertiesService.getScriptProperties();
    const fresh = /^\d{13}$/.test(ts) && Math.abs(Date.now() - Number(ts)) < 300000 && Number(ts) > Number(store.getProperty('SP_LAST_TRIGGER') || 0);
    if (fresh && sig === spHmac_('trigger.' + ts)) {
      store.setProperty('SP_LAST_TRIGGER', ts);
      ok = spSync_(true);
    }
  } catch (error) {
    console.error('Super Prompt sync: ' + spCode_(error));
  }
  return ContentService.createTextOutput(JSON.stringify({ superPrompt: true, ok })).setMimeType(ContentService.MimeType.JSON);
}

function spSync_(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return false;
  try {
    const store = PropertiesService.getScriptProperties();
    let failed = false;
    Object.entries(spSources_()).forEach(([key, source]) => {
      try {
        // Ghi nhớ giờ sửa TRƯỚC khi đọc, để thay đổi xảy ra giữa chừng vẫn được lấy ở lần sau.
        const changedAt = String(DriveApp.getFileById(source.spreadsheetId).getLastUpdated().getTime());
        if (!force && store.getProperty('SP_SEEN_' + key) === changedAt) return;
        spSyncSource_(key, source);
        store.setProperty('SP_SEEN_' + key, changedAt);
      } catch (error) {
        failed = true;
        console.error('Super Prompt sync ' + key + ': ' + spCode_(error));
      }
    });
    return !failed;
  } finally {
    lock.releaseLock();
  }
}

function spSyncSource_(key, source) {
  const sheet = SpreadsheetApp.openById(source.spreadsheetId).getSheets().find((tab) => tab.getSheetId() === source.gid);
  if (!sheet) throw new Error('SP_NO_TAB');
  const values = sheet.getDataRange().getDisplayValues();
  if (key === 'smart_dashboard') {
    spPost_({ source: key, action: 'rows', rows: values.slice(0, 200).map((row) => row.slice(0, 8)) });
    return;
  }
  const byHash = new Map();
  values.slice(1).forEach((row) => {
    if (SP_REQUIRED[key].some((index) => !String(row[index] || '').trim())) return;
    const cells = SP_COLUMNS[key].map((index) => String(row[index] || '').trim());
    const sent = [];
    SP_COLUMNS[key].forEach((index, order) => { sent[index] = cells[order]; });
    byHash.set(spSha_(cells.join('\u001f')), Array.from(sent, (cell) => cell || ''));
  });
  const { missing } = spPost_({ source: key, action: 'manifest', hashes: [...byHash.keys()] });
  for (let at = 0; at < missing.length; at += SP_BATCH) {
    spPost_({ source: key, action: 'rows', rows: missing.slice(at, at + SP_BATCH).map((hash) => byHash.get(hash)) });
  }
}

let spLastStamp = 0;
function spPost_(payload) {
  const body = JSON.stringify(payload);
  spLastStamp = Math.max(Date.now(), spLastStamp + 1);
  const response = UrlFetchApp.fetch(SP_ENDPOINT, {
    method: 'post', contentType: 'application/json', payload: body, muteHttpExceptions: true, followRedirects: false,
    headers: { 'x-sp-timestamp': String(spLastStamp), 'x-sp-signature': spHmac_('sync.' + spLastStamp + '.' + body) },
  });
  if (response.getResponseCode() !== 200) throw new Error('SP_HTTP_' + response.getResponseCode());
  return JSON.parse(response.getContentText());
}

function spProperty_(name) {
  const value = PropertiesService.getScriptProperties().getProperty(name);
  if (!value) throw new Error('SP_MISSING_PROPERTY');
  return value;
}
function spSources_() {
  const sources = JSON.parse(spProperty_('SP_SOURCES'));
  const entries = Object.entries(sources);
  const valid = ([key, source]) => ['ios', 'all_code', 'smart_dashboard'].includes(key) && source.spreadsheetId && typeof source.gid === 'number';
  if (!entries.length || !entries.every(valid)) throw new Error('SP_BAD_SOURCES');
  return sources;
}
/** Chỉ ghi mã lỗi của chính script; lỗi khác có thể chứa Sheet ID. */
function spCode_(error) {
  return /^SP_[A-Z0-9_]+$/.test(error && error.message) ? error.message : 'SP_ERROR';
}
const spHex_ = (bytes) => bytes.map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0')).join('');
const spSha_ = (text) => spHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
const spHmac_ = (text) => spHex_(Utilities.computeHmacSha256Signature(text, spProperty_('SP_SYNC_SECRET'), Utilities.Charset.UTF_8));
