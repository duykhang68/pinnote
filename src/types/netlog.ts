export type NetLogTransactionType = 'IN' | 'OUT';

export const NETLOG_CATEGORIES = [
  'Ăn uống',
  'Di chuyển',
  'Hóa đơn',
  'Mua sắm',
  'Học tập',
  'Sức khỏe',
  'Chuyển khoản',
  'Thu nhập',
  'Khác',
] as const;

export type NetLogCategory = (typeof NETLOG_CATEGORIES)[number];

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
