export type UserGuideRoleId = 'admin' | 'paid' | 'free' | 'guest';

export interface BilingualText {
  vi: string;
  en: string;
}

export interface BilingualGuideStep {
  id: string;
  stepNumber: string;
  title: BilingualText;
  body: BilingualText;
  tip?: BilingualText;
  routeHint?: string;
}

export interface BilingualGuideSection {
  id: string;
  code: string;
  heading: BilingualText;
  summary: BilingualText;
  steps: BilingualGuideStep[];
  callout?: {
    tone: 'blue' | 'green' | 'yellow' | 'red';
    label: BilingualText;
    body: BilingualText;
  };
}

export interface BilingualRoleGuide {
  roleId: UserGuideRoleId;
  badgeCode: string;
  accentColor: string;
  accentTextColor: string;
  audienceTitle: BilingualText;
  shortLabel: BilingualText;
  subtitle: BilingualText;
  readTime: BilingualText;
  keyCapabilities: BilingualText[];
  sections: BilingualGuideSection[];
}

export type GuideDownloadFormat = 'html' | 'md';

export interface GuideDownloadLogEntry {
  id: string;
  trackingCode: string; // Strictly 8-char alphanumeric [A-Z0-9]{8}
  guideRole: UserGuideRoleId;
  format: GuideDownloadFormat;
  userSub: string;
  userEmail: string;
  userName: string;
  userPlanTier: string;
  downloadUrl: string;
  downloadedAt: string; // ISO timestamp
  surface: 'pwa' | 'extension';
  /** seed = built-in demo rows; api = server-recorded; local = offline/local fallback */
  origin?: 'seed' | 'api' | 'local';
  /** True for demo/sample rows that must never pollute real production metrics. */
  isSample?: boolean;
}

export interface GuideDownloadAnalyticsSummary {
  /** Real (non-sample) downloads only. */
  totalDownloads: number;
  /** Real (non-sample) unique downloading accounts. */
  uniqueUsers: number;
  /** Real (non-sample) downloads per guide role. */
  byRole: Record<UserGuideRoleId, number>;
  /** Demo/sample rows present in `logs` but excluded from every metric above. */
  sampleCount?: number;
  logs: GuideDownloadLogEntry[];
}
