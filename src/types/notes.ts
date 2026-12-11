export interface NoteSlot {
  id: string;
  slotIndex: 0 | 1 | 2;
  title: string;
  content: string;
  updatedAt: number;
  pinned?: boolean;
  tags?: string[];
  deletedAt?: number | null;
  sourceSurface?: 'pwa' | 'extension';
}

export interface Folder {
  id: string;
  name: string;
  isDefault?: boolean;
  notes: [NoteSlot, NoteSlot, NoteSlot];
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number | null;
}

export type ThemeId =
  | 'google-flat'
  | 'forest-green'
  | 'soft-pink'
  | 'high-contrast-dark'
  | 'solar'
  | 'sunset';

export type NavTab =
  | 'home'
  | 'notes'
  | 'game'
  | 'focus'
  | 'themes'
  | 'backup'
  | 'pro'
  | 'checkout'
  | 'branding'
  | 'changelog'
  | 'admin'
  | 'templates'
  | 'guides'
  | 'features'
  | 'extension'
  | 'extension-welcome'
  | 'auth'
  | 'api'
  | 'partner-report'
  | 'user-guide'
  | 'pet-club'
  | 'inner-peace'
  | 'netlog-v2'
  | 'finpocket'
  | 'blog';

export type DuoRightMode = 'folder' | 'focus' | 'break' | 'snapshots' | 'quick-tools';

export type ViewArrangement = 'stacked' | 'columns';

export type PricingPlanId =
  | 'monthly'
  | 'yearly'
  | 'daily-limit'
  | 'pack-3'
  | 'student'
  | 'lifetime';

export type EntitlementStatus = 'active' | 'pending' | 'expired' | 'rejected' | 'revoked';

export interface ProLicense {
  active: boolean;
  key: string;
  email: string;
  plan: string;
  activatedAt: number | null;
  source: 'key' | 'review' | 'admin' | 'google-request' | 'promo' | null;
  googleSub?: string;
  status?: EntitlementStatus;
  orderId?: string;
  updatedAt?: number;
}

export type SyncHealthStatus = 'synced' | 'syncing' | 'offline' | 'pending' | 'conflict' | 'retry';

export interface ManualSyncQuotaState {
  dateKey: string; // YYYY-MM-DD
  used: number;
  limit: 3;
  remaining: number;
  lastManualSyncAt: string | null;
}

export interface SyncConflictItem {
  id: string;
  folderId: string;
  folderName: string;
  slotIndex: 0 | 1 | 2;
  localNote: NoteSlot;
  remoteNote: NoteSlot;
  detectedAt: number;
  remoteSurface: 'pwa' | 'extension';
}

export interface QuickCaptureClipPayload {
  id: string;
  title: string;
  text: string;
  sourceUrl?: string;
  tags: string[];
  pinned: boolean;
  targetFolderId?: string;
  capturedAt: number;
  originSurface: 'pwa' | 'extension';
}

export interface BackupSnapshot {
  id: string;
  createdAt: number;
  label: string;
  encrypted: boolean;
  folderCount: number;
  totalWords: number;
  payload: string;
}

export interface AppState {
  version: number;
  folders: Folder[];
  activeFolderId: string;
  secondaryFolderId: string;
  activeNoteIndex: 0 | 1 | 2;
  secondaryNoteIndex: 0 | 1 | 2;
  activeTab: NavTab;
  duoRightMode: DuoRightMode;
  viewArrangement: ViewArrangement;
  theme: ThemeId;
  license: ProLicense;
  snapshots: BackupSnapshot[];
}
