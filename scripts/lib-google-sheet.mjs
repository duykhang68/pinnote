// Helper Google Sheets API dùng chung cho các script i18n (extract/sync),
// xác thực bằng Service Account giống CLI `gsheets` của repo:
// GOOGLE_APPLICATION_CREDENTIALS hoặc mặc định ~/Desktop/pinnote/google-sa.json.
// Sheet "Locale_Admin Zone" phải được share quyền Editor cho service account.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const credPath =
  process.env.GOOGLE_APPLICATION_CREDENTIALS || '/Users/duynguyen/Desktop/pinnote/google-sa.json';

let tokenPromise = null;

async function accessToken() {
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const creds = JSON.parse(readFileSync(credPath, 'utf8'));
      const now = Math.floor(Date.now() / 1000);
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
      const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: creds.token_uri,
        iat: now,
        exp: now + 3600,
      })}`;
      const sign = createSign('RSA-SHA256');
      sign.update(unsigned);
      const jwt = `${unsigned}.${sign.sign(creds.private_key).toString('base64url')}`;
      const resp = await fetch(creds.token_uri, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
      });
      const body = await resp.json().catch(() => ({}));
      if (!resp.ok || !body.access_token) {
        throw new Error(`Không lấy được Google access token (${resp.status}): ${JSON.stringify(body).slice(0, 300)}`);
      }
      return body.access_token;
    })();
  }
  return tokenPromise;
}

async function api(spreadsheetId, method, urlPath, jsonBody) {
  const token = await accessToken();
  const resp = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}${urlPath}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: jsonBody ? JSON.stringify(jsonBody) : undefined,
  });
  const text = await resp.text();
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  if (!resp.ok) throw new Error(`Sheets API ${resp.status}: ${String(text).slice(0, 500)}`);
  return parsed;
}

/** Đọc giá trị đã format (FORMATTED_VALUE — chữ đã dịch, không phải công thức). */
export async function readSheetValues(spreadsheetId, range) {
  const data = await api(spreadsheetId, 'GET', `/values/${encodeURIComponent(range)}`);
  return data.values ?? [];
}

/** Append rows vào cuối bảng; trả về dòng đầu tiên được ghi (1-based). */
export async function appendRowsToSheet(spreadsheetId, rows) {
  const existing = await readSheetValues(spreadsheetId, 'Sheet1!A:A');
  const firstRow = existing.length + 1;
  await api(
    spreadsheetId,
    'POST',
    `/values/${encodeURIComponent('Sheet1!A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { values: rows }
  );
  return firstRow;
}

/** Ghi đè một range với valueInputOption cho trước (RAW | USER_ENTERED). */
export async function putValues(spreadsheetId, range, values, valueInputOption = 'RAW') {
  await api(spreadsheetId, 'PUT', `/values/${encodeURIComponent(range)}?valueInputOption=${valueInputOption}`, { values });
}
