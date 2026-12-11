export type NetLogTransactionType = 'IN' | 'OUT';

export const NETLOG_CATEGORIES = [
  'Ăn uống',
  'Di chuyển',
  'Hóa đơn',
  'Mua sắm',
  'Học tập',
  'Sức khỏe',
  'Chuyển khoản',
  'Trả nợ tín dụng HSBC',
  'Trả nợ tín dụng Sacombank',
  'Thu nhập',
  'Khác',
] as const;

export type NetLogCategory = (typeof NETLOG_CATEGORIES)[number];

export interface NetLogCategoryStyle {
  backgroundColor: string;
  color: string;
  borderColor: string;
}

/** Flat per-category colors (light tint background + dark readable text). */
export const NETLOG_CATEGORY_STYLES: Record<string, NetLogCategoryStyle> = {
  'Ăn uống': { backgroundColor: '#FCE8E6', color: '#A50E0E', borderColor: '#F2B8B2' },
  'Di chuyển': { backgroundColor: '#E8F0FE', color: '#174EA6', borderColor: '#AECBFA' },
  'Hóa đơn': { backgroundColor: '#FEF7E0', color: '#B06000', borderColor: '#FDE08D' },
  'Mua sắm': { backgroundColor: '#FCE8F3', color: '#A50E5A', borderColor: '#F8C8E3' },
  'Học tập': { backgroundColor: '#E3E7FD', color: '#303F9F', borderColor: '#B8C2F5' },
  'Sức khỏe': { backgroundColor: '#E0F2F1', color: '#00695C', borderColor: '#A7D8D2' },
  'Chuyển khoản': { backgroundColor: '#F3E8FD', color: '#681DA8', borderColor: '#DEC3F5' },
  'Trả nợ tín dụng HSBC': { backgroundColor: '#FADBD8', color: '#922B21', borderColor: '#F1948A' },
  'Trả nợ tín dụng Sacombank': { backgroundColor: '#D6EAF8', color: '#154360', borderColor: '#AED6F1' },
  'Thu nhập': { backgroundColor: '#E6F4EA', color: '#137333', borderColor: '#A8DAB5' },
  'Khác': { backgroundColor: '#F1F3F4', color: '#5F6368', borderColor: '#DADCE0' },
};

export interface NetLogTransaction {
  messageId: string;
  time: string;
  amount: number;
  type: NetLogTransactionType;
  rawContent: string;
  bank: string;
  ingestedAt: string;
  category?: string;
}

export interface NetLogSummary {
  netBalance: number;
  totalIncome: number;
  totalExpense: number;
  savingsRate: number;
  transactionCount: number;
  lastSyncedAt: string | null;
}

export interface NetLogApiResponse {
  ok: boolean;
  error?: string;
  configured?: boolean;
  /** Aggregation baseline (ISO). null/undefined = count all time. */
  statsSince?: string | null;
  summary: NetLogSummary;
  transactions: NetLogTransaction[];
}

export const EMPTY_NETLOG_SUMMARY: NetLogSummary = {
  netBalance: 0,
  totalIncome: 0,
  totalExpense: 0,
  savingsRate: 0,
  transactionCount: 0,
  lastSyncedAt: null,
};
