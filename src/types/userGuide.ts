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
}

export interface GuideDownloadAnalyticsSummary {
  totalDownloads: number;
  uniqueUsers: number;
  byRole: Record<UserGuideRoleId, number>;
  logs: GuideDownloadLogEntry[];
}
