export type SupportedLocale = 'en' | 'vi';

export type TemplateCategory =
  | 'Productivity'
  | 'Remote & Expat VN'
  | 'Engineering'
  | 'Chrome Capture';

export interface PublicTemplateItem {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  category: TemplateCategory;
  badge: string;
  accentColor: string;
  summary: string;
  folderName: string;
  slotTitle: string;
  keywords: string[];
  content: string;
}

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface PublicGuideItem {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  category: string;
  publishedAt: string;
  readMinutes: number;
  heroSummary: string;
  relatedTemplateSlug: string;
  sections: GuideSection[];
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export const SEO_FAQS: SeoFaqItem[] = [
  {
    question: 'How do I install PinNote as an app on iPhone or iPad?',
    answer:
      'Open PinNote in Safari on iOS or iPadOS, tap the Share button, and choose "Add to Home Screen". PinNote runs full-screen with zero browser chrome, 100% offline storage, and automatic split layout on iPad and 780px Duo viewports.',
  },
  {
    question: 'Does PinNote work reliably offline on cafe Wi-Fi or flights?',
    answer:
      'Yes. PinNote is local-first: every keystroke writes synchronously to localStorage or chrome.storage.local in under 5ms. You never lose notes when switching between coworking spaces in Ho Chi Minh City or boarding an international flight.',
  },
  {
    question: 'How does the PinNote Chrome Extension work for quick capture?',
    answer:
      'Pin the PinNote Manifest V3 extension to your Chrome toolbar or press Alt+Shift+P (Cmd+Shift+P on macOS) to capture links, Markdown snippets, and todos without leaving your active tab.',
  },
  {
    question: 'Which routes are indexed by search engines vs kept private?',
    answer:
      'Only public product, template, guide, and pricing pages are indexable (index, follow). Private workspaces (/app, /notes/*), settings, auth callbacks, extension onboarding, and admin views strictly output noindex, nofollow and are blocked in robots.txt.',
  },
  {
    question: 'What extra value do PinNote Pro and Lifetime tiers unlock?',
    answer:
      'Free includes unlimited local 3-note folders and live Markdown slash commands forever. Pro ($4/mo yearly) adds ad-free Focus Mode with Split Preview, 6 flat themes, and AES-256 encrypted multi-device snapshots. Lifetime ($99 once) also removes A4 PDF footer watermarks permanently.',
  },
];

export const PUBLIC_TEMPLATES: PublicTemplateItem[] = [
  {
    slug: 'daily-pinned-priorities',
    title: 'Daily Pinned Priorities (3-Slot Scratchpad)',
    seoTitle: 'Daily Pinned Priorities Scratchpad Template – PinNote',
    seoDescription:
      'Start each morning with 3 pinned priorities, interactive Markdown checkboxes, and a quick distraction-free scratchpad on iPhone, iPad, and Chrome.',
    category: 'Productivity',
    badge: 'DAILY',
    accentColor: '#4285F4',
    summary:
      'A crisp 3-outcome daily focus board designed for rapid morning planning without heavy databases or calendars.',
    folderName: 'Quick',
    slotTitle: 'Daily Priorities',
    keywords: ['daily scratchpad', 'pinned notes', 'todo markdown', 'iphone quick notes'],
    content: `# Today's Top 3 Outcomes
> Ship the highest-leverage task before opening Slack or email.

- [ ] Deep Work Block 1 (90m): Complete core deliverable
- [ ] Sync & Unblock: Reply to async team threads
- [ ] Wrap-Up: Log tomorrow's #1 priority before 6 PM

---
### Quick Scratch Notes
- Capture incoming links or ideas here without switching tabs.`,
  },
  {
    slug: 'sprint-meeting-scratchpad',
    title: 'Meeting & Sprint Standup Scratchpad',
    seoTitle: 'Engineering Sprint & Meeting Notes Template – PinNote',
    seoDescription:
      'Capture live standup updates, decisions, blockers, and Markdown action items side-by-side in PinNote iPhone Duo or Chrome Extension.',
    category: 'Engineering',
    badge: 'SPRINT',
    accentColor: '#34A853',
    summary:
      'Built for remote product & engineering syncs: clean decisions, owner-tagged checklists, and copy-ready code snippets.',
    folderName: 'Work',
    slotTitle: 'Sprint Sync',
    keywords: ['sprint scratchpad', 'meeting notes markdown', 'engineering standup template'],
    content: `# Sprint Standup & Decisions
> Keep calls under 15 minutes — write decisions directly in Markdown.

## Key Decisions
- Lock release cut for Friday 16:00 ICT
- Keep offline cache budget under 1.2 MB

## Action Items
- [ ] Verify Lighthouse CLS = 0 across 390px and 780px viewports
- [ ] Publish updated Chrome Extension MV3 bundle
- [ ] Share summary link in #engineering

\`\`\`bash
npm run build && npm run lint
\`\`\``,
  },
  {
    slug: 'hcmc-expat-arrival-checklist',
    title: 'Ho Chi Minh City Expat & Remote Life Checklist',
    seoTitle: 'Ho Chi Minh City Expat & Remote Work Checklist – PinNote',
    seoDescription:
      'Offline-ready Ho Chi Minh City & Vietnam expat checklist for visa/TRC dates, District 1 & Thao Dien coworking spots, banking, and local essentials.',
    category: 'Remote & Expat VN',
    badge: 'HCMC',
    accentColor: '#FBBC05',
    summary:
      'Tailored for international founders, remote engineers, and expats living or working in Ho Chi Minh City (District 1, District 2 / Thao Dien, District 7).',
    folderName: 'HCMC Life',
    slotTitle: 'HCMC Checklist',
    keywords: [
      'ho chi minh city expat checklist',
      'vietnam remote work notes',
      'thao dien coworking',
      'saigon expat essentials',
    ],
    content: `# Ho Chi Minh City — Expat & Remote Hub
> Saved 100% offline on iPhone & Chrome so passport, visa, and Wi-Fi notes stay accessible anywhere in Saigon.

## Admin, Visa & Banking
- [ ] Confirm e-Visa / TRC renewal date (set 21-day reminder)
- [ ] Verify Viettel / VinaPhone 5G eSIM roaming backup
- [ ] Link Grab, MoMo / local QR transfer & international card

## Go-To Work Cafes & Coworking (D1 / Thao Dien)
- **Thao Dien (D2):** Quiet morning sprint + strong fiber backup
- **District 1:** Client coffee meetings & evening networking
- **Backup Rule:** Keep AES-256 snapshot exported before border runs

---
### Emergency & Useful Contacts
- Local SIM & building manager phone numbers go here`,
  },
  {
    slug: 'chrome-research-web-clipper',
    title: 'Chrome Research & Reading Clipper Sheet',
    seoTitle: 'Chrome Web Clipper & Research Notes Template – PinNote',
    seoDescription:
      'Clip quotes, research links, and key takeaways directly from Chrome into a fast, zero-bloat Markdown scratchpad.',
    category: 'Chrome Capture',
    badge: 'CHROME',
    accentColor: '#4285F4',
    summary:
      'Pair PinNote’s Manifest V3 Chrome Extension with a clean research log for articles, docs, and competitive benchmarks.',
    folderName: 'Research',
    slotTitle: 'Web Clips',
    keywords: ['chrome quick capture', 'research notes template', 'web clipper markdown'],
    content: `# Chrome Research & Reading Queue
> Press Alt+Shift+P in Chrome to clip quotes without losing your reading flow.

## Clipped Highlights
- [PinNote Docs](https://pinnote.app) — Local-first offline architecture
- **Key Quote:** Fast capture beats complex folder hierarchies every time.

## Follow-Up Reading
- [ ] Synthesize top 3 insights into Friday brief
- [ ] Archive raw links into encrypted JSON backup`,
  },
  {
    slug: 'ipad-iphone-duo-comparison',
    title: 'iPhone Duo / iPad Side-by-Side Decision Matrix',
    seoTitle: 'iPad & iPhone Duo Split-Screen Comparison Template – PinNote',
    seoDescription:
      'Compare options, drafts, or budgets side-by-side using PinNote dual-screen 780px Duo mode on iPhone, iPad, and desktop.',
    category: 'Productivity',
    badge: 'DUO',
    accentColor: '#202124',
    summary:
      'Designed for PinNote’s 780px iPhone Duo and iPad layout—draft Option A in one note and keep the criteria in the next, with Split mode for a live preview.',
    folderName: 'Decisions',
    slotTitle: 'Option Matrix',
    keywords: ['ipad split notes', 'iphone duo productivity', 'decision matrix template'],
    content: `# Side-by-Side Decision Brief
> On iPhone Duo (780px), turn on Split mode in a note to keep the preview visible while writing.

## Option A — Fast & Local-First
- **Pros:** Zero latency, works offline, no mandatory login
- **Cons:** Manual encrypted snapshot between devices

## Option B — Heavy Cloud Suite
- **Pros:** Built-in team wikis
- **Cons:** Slow mobile launch, offline sync conflicts

---
- [ ] Final call & next step owner`,
  },
  {
    slug: 'lightweight-notion-alternative-inbox',
    title: 'Zero-Bloat Capture Inbox (Notion Alternative)',
    seoTitle: 'Lightweight Notion Alternative Scratchpad Template – PinNote',
    seoDescription:
      'Replace slow, bloated note apps with an instant 3-slot Markdown capture inbox that opens in under 50ms on mobile and Chrome.',
    category: 'Productivity',
    badge: 'FAST',
    accentColor: '#EA4335',
    summary:
      'Keep heavy documentation in your team wiki while doing 90% of daily thinking, drafting, and checklists in an instant zero-latency scratchpad.',
    folderName: 'Quick',
    slotTitle: 'Fast Inbox',
    keywords: ['lightweight notion alternative', 'fast scratchpad pwa', 'minimalist note app'],
    content: `# Zero-Bloat Daily Inbox
> Capture now, organize only what matters at 5 PM.

## Incoming Thoughts
- Draft product update in plain Markdown using \`/\` commands
- Export clean A4 PDF when sharing externally

## End-of-Day Triage
- [ ] Move permanent docs to team wiki
- [ ] Clear finished scratchpad lines (with 1-click Undo)`,
  },
];

export const PUBLIC_GUIDES: PublicGuideItem[] = [
  {
    slug: 'install-pinnote-pwa-iphone-ipad',
    title: 'How to Install PinNote on iPhone & iPad for Instant Offline Notes',
    seoTitle: 'Install PinNote Quick-Note PWA on iPhone & iPad – Guide',
    seoDescription:
      'Step-by-step guide to adding PinNote to your iPhone or iPad Home Screen via Safari for full-screen, zero-latency offline Markdown note-taking.',
    category: 'iPhone & iPad Setup',
    publishedAt: '2026-12-09',
    readMinutes: 3,
    heroSummary:
      'Skip 200 MB App Store installs and slow cloud splash screens. Turn PinNote into a native-feel Home Screen app on modern iPhones and iPads in 15 seconds.',
    relatedTemplateSlug: 'ipad-iphone-duo-comparison',
    sections: [
      {
        heading: 'Why a Local-First PWA Feels Faster on iOS & iPadOS',
        paragraphs: [
          'Traditional note apps fetch remote workspaces before letting you type. PinNote hydrates synchronously from local storage in under 5 milliseconds, so your cursor is ready the instant you tap the icon.',
          'On iPad and wide tablet viewports (600px–1023px and 780px Duo mode), PinNote widens the editor and offers Split mode in every note, so you can write on the left and read the live preview on the right.',
        ],
      },
      {
        heading: '3-Step Safari Add to Home Screen Guide',
        paragraphs: [
          'Apple Safari supports full standalone PWA mode with zero address-bar clutter:',
        ],
        bullets: [
          'Open PinNote in Safari on your iPhone or iPad.',
          'Tap the Share icon in the Safari toolbar (bottom bar on iPhone, top-right on iPad).',
          'Scroll down and tap "Add to Home Screen", then tap "Add". Launch PinNote directly from your Home Screen even in Airplane Mode.',
        ],
      },
      {
        heading: 'Power Tips for iPhone Series & iPad Split View',
        paragraphs: [
          'Type "/" at the start of any line (or tap the "/ COMMANDS" button in the note footer) to insert H1–H3 headings, interactive checkboxes, quotes, or JetBrains Mono code blocks with live Ghost Text preview.',
        ],
      },
    ],
  },
  {
    slug: 'remote-expat-productivity-ho-chi-minh-city',
    title: 'Offline-First Productivity for Remote Workers & Expats in Ho Chi Minh City',
    seoTitle: 'Remote & Expat Productivity Workflow in Ho Chi Minh City – PinNote',
    seoDescription:
      'Stay productive across Ho Chi Minh City cafes, coworking hubs, and flights with an offline-first quick-note PWA and Chrome Extension built for zero-latency work.',
    category: 'Expat & Remote Work',
    publishedAt: '2026-12-09',
    readMinutes: 4,
    heroSummary:
      'Working remotely from Ho Chi Minh City means bouncing between District 1 meetings, Thao Dien cafes, and cross-timezone calls with US/EU teams. Your scratchpad should never freeze when Wi-Fi drops.',
    relatedTemplateSlug: 'hcmc-expat-arrival-checklist',
    sections: [
      {
        heading: 'Designed for Unpredictable Cafe Wi-Fi & Cross-Timezone Sprints',
        paragraphs: [
          'Whether you are taking a standup call at a coffee shop in Thao Dien or jotting visa/TRC milestones on a Grab ride across Saigon, waiting on a cloud spinner breaks flow.',
          'PinNote stores every keystroke locally first, uses crisp zero-radius high-contrast typography for bright daylight readability, and never requires an account to capture notes.',
        ],
      },
      {
        heading: 'English-First Workspace with Vietnamese Telex Safety',
        paragraphs: [
          'Our brand name PinNote and live Markdown editor are engineered to work seamlessly with English workflows while remaining 100% friendly to Vietnamese Telex IME composition—Ghost Text overlays clear cleanly on the first keystroke.',
        ],
        bullets: [
          'Keep active work sprints in one folder and personal HCMC errands/visa notes in another, one tap apart in the folder picker.',
          'Export AES-256 encrypted JSON snapshots before traveling or switching laptops.',
          'Print clean A4 Markdown PDFs directly from the browser for visa, lease, or client packets.',
        ],
      },
    ],
  },
  {
    slug: 'chrome-extension-quick-capture-workflow',
    title: 'Pin to Chrome Toolbar: 1-Click Web Clipping & Scratchpad Workflow',
    seoTitle: 'Chrome Extension Quick-Capture Scratchpad Guide – PinNote',
    seoDescription:
      'Learn how to pin the PinNote Manifest V3 Chrome Extension, trigger Alt+Shift+P quick capture, and move notes effortlessly between Chrome and iPhone.',
    category: 'Chrome Extension',
    publishedAt: '2026-12-09',
    readMinutes: 3,
    heroSummary:
      'Stop opening 15 browser tabs just to remember links and meeting snippets. Pin PinNote to Chrome and capture structured Markdown over any page.',
    relatedTemplateSlug: 'chrome-research-web-clipper',
    sections: [
      {
        heading: 'Pin PinNote for Instant Keyboard Capture',
        paragraphs: [
          'After installing the Manifest V3 Chrome Extension, click Chrome’s Extensions puzzle icon and pin PinNote (PN) to your toolbar. Use Alt+Shift+P on Windows/ChromeOS or Command+Shift+P on macOS to pop open your scratchpad immediately.',
        ],
      },
      {
        heading: 'Privacy-First chrome.storage.local Persistence',
        paragraphs: [
          'PinNote requests only the minimal "storage" permission—never broad "read all websites" tracking permissions. Your clipped links and scratchpad notes remain strictly inside your browser profile until you choose to export an encrypted snapshot.',
        ],
      },
    ],
  },
  {
    slug: 'lightweight-alternative-to-heavy-note-apps',
    title: 'Why a Dual-Screen 3-Note Scratchpad Beats Heavy Workspace Apps',
    seoTitle: 'Lightweight Alternative to Heavy Note Apps – PinNote Guide',
    seoDescription:
      'Discover why pairing a zero-latency 3-note Markdown scratchpad with your main knowledge base eliminates tab overload and boosts daily execution.',
    category: 'Workflow Strategy',
    publishedAt: '2026-12-09',
    readMinutes: 4,
    heroSummary:
      'All-in-one wiki tools are great for long-term archives, but terrible for 5-second thought capture. Here is how the 3-slot folder method keeps your mind uncluttered.',
    relatedTemplateSlug: 'lightweight-notion-alternative-inbox',
    sections: [
      {
        heading: 'The 3-Slot Constraint Prevents Infinite Note Graveyards',
        paragraphs: [
          'When every thought creates a new untitled document inside nested databases, you spend more time filing notes than finishing work. PinNote gives every folder exactly 3 always-visible slots: Scratchpad, Priorities, and Clipboard.',
        ],
      },
      {
        heading: 'Rich Markdown Without Editor Lag',
        paragraphs: [
          'With `/` slash commands, inline bold/code/links, Split Preview, and instant 1-click Copy or A4 PDF export, you get clean formatting with zero layout shift (CLS = 0) and sub-5ms save speed.',
        ],
      },
    ],
  },
];

export const LOCALE_COPY: Record<
  SupportedLocale,
  {
    localeLabel: string;
    templatesNav: string;
    guidesNav: string;
    featuresNav: string;
    extensionNav: string;
    pricingNav: string;
    openAppCta: string;
    useTemplateCta: string;
    installPwaCta: string;
    privateRouteBadge: string;
    publicRouteBadge: string;
  }
> = {
  en: {
    localeLabel: 'EN',
    templatesNav: 'Templates',
    guidesNav: 'Guides',
    featuresNav: 'iPhone Duo',
    extensionNav: 'Chrome Ext',
    pricingNav: 'Pricing',
    openAppCta: 'Open Workspace',
    useTemplateCta: 'Use Template',
    installPwaCta: 'Install PWA',
    privateRouteBadge: 'PRIVATE · NOINDEX',
    publicRouteBadge: 'PUBLIC · INDEXABLE',
  },
  vi: {
    localeLabel: 'VI',
    templatesNav: 'Mẫu ghi chú',
    guidesNav: 'Hướng dẫn',
    featuresNav: 'iPhone Duo',
    extensionNav: 'Chrome Ext',
    pricingNav: 'Bảng giá',
    openAppCta: 'Mở ghi chú',
    useTemplateCta: 'Dùng mẫu này',
    installPwaCta: 'Cài đặt PWA',
    privateRouteBadge: 'RIÊNG TƯ · NOINDEX',
    publicRouteBadge: 'CÔNG KHAI · INDEX',
  },
};
