export type NetLogTransactionType = 'IN' | 'OUT';

export interface NetLogTransaction {
  messageId: string;
  time: string;
  amount: number;
  type: NetLogTransactionType;
  rawContent: string;
  bank: string;
  ingestedAt: string;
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
