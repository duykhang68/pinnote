import type { NetLogTransaction } from './netlog';

export type FinPocketTxSource = 'email' | 'manual';

export interface FinPocketTransaction extends NetLogTransaction {
  source: FinPocketTxSource;
  categoryKey?: string | null;
  balanceAfter?: number | null;
}

export interface FinPocketCategoryDef {
  key: string;
  label: string;
  defaultLimit: number;
  backgroundColor: string;
  color: string;
  borderColor: string;
}

export const FINPOCKET_CATEGORIES: FinPocketCategoryDef[] = [
  { key: 'food', label: 'Ăn uống & Cà phê', defaultLimit: 4500000, backgroundColor: '#FCE8E6', color: '#A50E0E', borderColor: '#F2B8B2' },
  { key: 'transport', label: 'Di chuyển & Xăng xe', defaultLimit: 2000000, backgroundColor: '#E8F0FE', color: '#174EA6', borderColor: '#AECBFA' },
  { key: 'bills', label: 'Hóa đơn & Nhà ở', defaultLimit: 7500000, backgroundColor: '#FEF7E0', color: '#B06000', borderColor: '#FDE08D' },
  { key: 'shopping', label: 'Mua sắm', defaultLimit: 3000000, backgroundColor: '#FCE8F3', color: '#A50E5A', borderColor: '#F8C8E3' },
  { key: 'income', label: 'Lương & Thu nhập', defaultLimit: 0, backgroundColor: '#E6F4EA', color: '#137333', borderColor: '#A8DAB5' },
];

export const FINPOCKET_CATEGORY_KEYS = FINPOCKET_CATEGORIES.map((c) => c.key);

export function finpocketCategoryByKey(key: string | null | undefined) {
  return FINPOCKET_CATEGORIES.find((c) => c.key === key) ?? null;
}

/** Maps an HSBC Sao Kê (NetLog) category label onto a FinPocket budget key. */
export function mapNetlogLabelToFinpocketKey(label: string | undefined | null): string | null {
  if (!label) return null;
  if (label.startsWith('Ăn uống')) return 'food';
  if (label.startsWith('Di chuyển')) return 'transport';
  if (label.startsWith('Hóa đơn')) return 'bills';
  if (label === 'Mua sắm') return 'shopping';
  if (label === 'Thu nhập' || label.startsWith('Lương')) return 'income';
  return null;
}

export const FINPOCKET_ACCOUNTS = ['HSBC', 'BVBank Digimi', 'Timo by BVBank', 'ACB ONE', 'Tiền mặt'] as const;

export interface FinPocketChecklistItem {
  id: number;
  title: string;
  desc: string;
  defaultDone: boolean;
}

export const FINPOCKET_CHECKLIST_ITEMS: FinPocketChecklistItem[] = [
  {
    id: 1,
    title: 'Đăng nhập app ngân hàng & bật xác thực sinh trắc học',
    desc: 'Đảm bảo ứng dụng ngân hàng đã kích hoạt Smart OTP / sinh trắc học trên thiết bị chính.',
    defaultDone: true,
  },
  {
    id: 2,
    title: 'Kiểm tra & xác thực Email trong Hồ sơ cá nhân',
    desc: 'Vào Cá nhân > Thông tin khách hàng, kiểm tra địa chỉ email chính xác.',
    defaultDone: true,
  },
  {
    id: 3,
    title: 'Bật kênh nhận thông báo qua Email (Miễn phí)',
    desc: 'Vào Cài đặt > Cài đặt nhận thông báo > Chọn tài khoản > Gạt ON mục Email.',
    defaultDone: true,
  },
  {
    id: 4,
    title: 'Chọn mức giao dịch tối thiểu từ 0 VND & xác nhận OTP',
    desc: 'Đặt ngưỡng 0 VND để nhận đủ cả giao dịch nhỏ tiền vào (+) và tiền ra (-).',
    defaultDone: false,
  },
];

export interface FinPocketBootstrap {
  ok: boolean;
  configured: boolean;
  /** Aggregation baseline (ISO). null/undefined = count all time. */
  statsSince?: string | null;
  transactions: FinPocketTransaction[];
  budgets: Record<string, number>;
  checklist: Record<string, boolean>;
}
