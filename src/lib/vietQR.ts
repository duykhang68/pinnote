import { PLAN_MEMO_CODE } from './pricingCatalog';
import type { PricingPlanId } from '../types/notes';

/**
 * VietQR (NAPAS EMVCo) payload builder for /checkout bank transfers.
 * Bank details come from Worker env (`VIETQR_BANK_BIN`, `VIETQR_ACCOUNT_NO`,
 * `VIETQR_ACCOUNT_NAME`) via the Polar-status endpoint — never hard-coded here.
 * With no bank configured, `buildVietQrPayload` returns null and the UI
 * falls back to showing copyable transfer details / the manual proof form.
 */

/**
 * PRM-238: VietQR / bank-transfer checkout is TEMPORARILY HIDDEN — Polar
 * (international card / Apple Pay / Google Pay) is the only live payment
 * channel. Every QR code path (tab, QR image, transfer memo, reference form,
 * admin approval request) is kept intact behind this flag: flip it to `true`
 * to restore QR on /checkout and /pricing.
 */
export const QR_PAYMENT_ENABLED = false;

export interface VietQrConfig {
  bankBin: string;
  accountNumber: string;
  accountName: string;
}

export interface VietQrPayloadInput extends VietQrConfig {
  amountVnd: number;
  memo: string;
  city?: string;
}

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC16-CCITT (poly 0x1021, init 0xFFFF) as required by EMVCo field 63. */
export function vietQrCrc16(payloadWithTag63: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payloadWithTag63.length; i++) {
    crc ^= payloadWithTag63.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function sanitizeAsciiUpper(input: string, maxLen: number): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'D')
    .replace(/Đ/g, 'D')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isVietQrConfigured(config: VietQrConfig | null | undefined): boolean {
  return Boolean(config?.bankBin.trim() && config.accountNumber.trim());
}

/** Transfer memo: `SHDAY <PLAN> <SHORT_USER_ID>` (EMVCo field 62/08, ≤ 50 chars). */
export function buildTransferMemo(planId: PricingPlanId, googleSub?: string | null): string {
  const shortId = (googleSub ?? '').replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase() || 'GUEST';
  return sanitizeAsciiUpper(`SHDAY ${PLAN_MEMO_CODE[planId]} ${shortId}`, 50);
}

export function buildVietQrPayload(input: VietQrPayloadInput): string | null {
  const bankBin = input.bankBin.replace(/\D/g, '');
  const accountNumber = input.accountNumber.replace(/\D/g, '');
  if (!bankBin || !accountNumber || !Number.isFinite(input.amountVnd) || input.amountVnd <= 0) return null;
  const merchantAccount =
    tlv('00', 'A000000727') +
    tlv('01', tlv('00', bankBin) + tlv('01', accountNumber)) +
    tlv('02', 'QRIBFTTA');
  const amount = String(Math.round(input.amountVnd));
  const memo = sanitizeAsciiUpper(input.memo, 50);
  let payload =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchantAccount) +
    tlv('53', '704') +
    tlv('54', amount) +
    tlv('58', 'VN');
  const name = sanitizeAsciiUpper(input.accountName, 25);
  if (name) payload += tlv('59', name);
  const city = sanitizeAsciiUpper(input.city ?? '', 15);
  if (city) payload += tlv('60', city);
  if (memo) payload += tlv('62', tlv('08', memo));
  const withCrcTag = `${payload}6304`;
  return `${withCrcTag}${vietQrCrc16(withCrcTag)}`;
}

/** Academic email gate for the Student/Educator plan (`*.edu` / `*.edu.vn`). */
export function isAcademicEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const domain = email.trim().toLowerCase().split('@').pop() ?? '';
  return domain.endsWith('.edu') || domain.endsWith('.edu.vn');
}
