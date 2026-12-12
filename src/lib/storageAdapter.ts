import type {
  AppState,
  DuoRightMode,
  Folder,
  NavTab,
  NoteSlot,
  ThemeId,
} from '../types/notes';

export const STORAGE_KEY = 'sticky_notes_pro_state_v1';

/**
 * User-scoped storage (PRM-146): every signed-in user gets an isolated
 * bucket `STORAGE_KEY:<googleSub>`; guests use the `guest` bucket. The
 * legacy unscoped key is migrated once into the guest bucket so a logged-in
 * user's saved state is never handed to a guest or another account.
 */
export const GUEST_STORAGE_OWNER = 'guest';

let currentStorageOwner = GUEST_STORAGE_OWNER;

export function getStorageOwner(): string {
  return currentStorageOwner;
}

export function storageKeyForOwner(owner: string): string {
  const safe = owner.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || GUEST_STORAGE_OWNER;
  return `${STORAGE_KEY}:${safe}`;
}

function migrateLegacyGuestBucket(): void {
  try {
    const guestKey = storageKeyForOwner(GUEST_STORAGE_OWNER);
    if (window.localStorage.getItem(guestKey)) return;
    const legacy = window.localStorage.getItem(STORAGE_KEY);
    if (legacy) {
      window.localStorage.setItem(guestKey, legacy);
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore restricted storage contexts
  }
}

export function setStorageOwner(owner: string | null | undefined): void {
  currentStorageOwner = owner && owner.trim() ? owner.trim() : GUEST_STORAGE_OWNER;
  if (currentStorageOwner === GUEST_STORAGE_OWNER) migrateLegacyGuestBucket();
}

/** Logout wipe (PRM-146): delete one user's bucket from both backends. */
export function wipeStorageOwner(owner: string): void {
  const key = storageKeyForOwner(owner);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage contexts
  }
  const chromeLocal = getChromeStorageLocal();
  if (chromeLocal) {
    try {
      chromeLocal.remove([key]);
    } catch {
      // Ignore chrome storage errors
    }
  }
}

export function readStateForOwner(owner: string): AppState {
  if (owner === GUEST_STORAGE_OWNER) migrateLegacyGuestBucket();
  try {
    const raw = window.localStorage.getItem(storageKeyForOwner(owner));
    if (!raw) return createInitialState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createInitialState();
  }
}

interface ChromeStorageArea {
  get: (keys: string[], callback: (result: Record<string, unknown>) => void) => void;
  set: (items: Record<string, unknown>, callback?: () => void) => void;
  remove: (keys: string[], callback?: () => void) => void;
}

interface ChromeRuntimeGlobal {
  storage?: {
    local?: ChromeStorageArea;
  };
}

function getChromeStorageLocal(): ChromeStorageArea | null {
  try {
    const g = globalThis as unknown as { chrome?: ChromeRuntimeGlobal };
    if (g.chrome && g.chrome.storage && g.chrome.storage.local) {
      return g.chrome.storage.local;
    }
  } catch {
    // Ignore restricted contexts
  }
  return null;
}

export function isChromeExtensionContext(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'chrome-extension:' || getChromeStorageLocal() !== null;
}

export function createNoteSlots(
  folderId: string,
  titles?: [string, string, string],
  contents?: [string, string, string]
): [NoteSlot, NoteSlot, NoteSlot] {
  const now = Date.now();
  const defaultTitles: [string, string, string] = titles ?? ['Note 1', 'Note 2', 'Note 3'];
  const defaultContents: [string, string, string] = contents ?? ['', '', ''];

  return [
    { id: `${folderId}-n1`, slotIndex: 0, title: defaultTitles[0], content: defaultContents[0], updatedAt: now },
    { id: `${folderId}-n2`, slotIndex: 1, title: defaultTitles[1], content: defaultContents[1], updatedAt: now },
    { id: `${folderId}-n3`, slotIndex: 2, title: defaultTitles[2], content: defaultContents[2], updatedAt: now },
  ];
}

export function createDefaultFolders(): Folder[] {
  const now = Date.now();
  return [
    {
      id: 'quick',
      name: 'Quick',
      isDefault: true,
      createdAt: now,
      notes: createNoteSlots(
        'quick',
        ['Scratchpad', 'Today', 'Clipboard'],
        [
          '# PinNote Scratchpad\n> Type `/` on any line for **H1–H3**, checklists, quotes, or `code` blocks.\n- Tap **Save** (or Ctrl/⌘ + S) any time — notes also autosave as you type',
          '- [ ] Review sprint priorities\n- [ ] Prepare release checklist\n- [x] Enable instant local auto-save',
          'Paste temporary links, phone numbers, or try typing `/h1` below.',
        ]
      ),
    },
    {
      id: 'work',
      name: 'Work',
      isDefault: true,
      createdAt: now + 1,
      notes: createNoteSlots(
        'work',
        ['Meeting Notes', 'Action Items', 'Questions'],
        [
          '## Weekly Sync\n- Confirm Q3 delivery milestones\n- Align on design review sign-off',
          '- [ ] Finalize copy edits\n- [ ] Test offline caching on mobile\n- [ ] Archive resolved tickets',
          '### Open Questions\n- Which release branch ships Friday?\n- Any updated metrics needed for deck?',
        ]
      ),
    },
    {
      id: 'snippets',
      name: 'Snippets',
      isDefault: true,
      createdAt: now + 2,
      notes: createNoteSlots(
        'snippets',
        ['Commands', 'Templates', 'Links'],
        [
          '```sh\nnpm run build\ncp extension-manifest.json dist/manifest.json\n```',
          '> Hi team — sharing a quick status update on our progress today:',
          '- [PinNote Docs](https://pinnote.app)\n- `chrome://extensions`',
        ]
      ),
    },
  ];
}

/** True when every folder is an untouched factory placeholder (same ids,
 * titles and contents as createDefaultFolders, ignoring timestamps). Used on
 * login hydration: placeholders must NEVER be merged over — or uploaded
 * above — the D1 vault, because their notes carry fresh Date.now() stamps
 * that would win any last-write-wins comparison. */
export function isPlaceholderSeedFolders(folders: Folder[]): boolean {
  if (!Array.isArray(folders) || folders.length === 0) return false;
  const seeds = new Map(createDefaultFolders().map((f) => [f.id, f]));
  return folders.every((folder) => {
    const seed = seeds.get(folder.id);
    if (!seed) return false;
    return folder.notes.every((note, i) => {
      const seedNote = seed.notes[i];
      return Boolean(seedNote) && note.title === seedNote.title && note.content === seedNote.content;
    });
  });
}

export function createInitialState(): AppState {
  const folders = createDefaultFolders();
  return {
    version: 3,
    folders,
    activeFolderId: folders[0].id,
    secondaryFolderId: folders[1]?.id ?? folders[0].id,
    activeNoteIndex: 0,
    secondaryNoteIndex: 0,
    activeTab: 'notes',
    duoRightMode: 'folder',
    viewArrangement: 'stacked',
    theme: 'google-flat',
    license: {
      active: false,
      key: '',
      email: '',
      plan: '',
      activatedAt: null,
      source: null,
    },
    snapshots: [],
  };
}

const VALID_THEMES: ThemeId[] = [
  'google-flat',
  'forest-green',
  'soft-pink',
  'high-contrast-dark',
  'solar',
  'sunset',
];

const VALID_TABS: NavTab[] = [
  'notes',
  'game',
  'focus',
  'themes',
  'backup',
  'pro',
  'branding',
  'changelog',
  'admin',
  'templates',
  'guides',
  'features',
  'extension',
  'extension-welcome',
  'auth',
  'api',
  'pet-club',
  'inner-peace',
];
const VALID_RIGHT_MODES: DuoRightMode[] = ['folder', 'focus', 'break', 'snapshots', 'quick-tools'];

function sanitizeState(raw: unknown): AppState {
  const fallback = createInitialState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<AppState>;

  const folders =
    Array.isArray(obj.folders) && obj.folders.length > 0
      ? obj.folders.map((folder) => {
          const validNotes =
            Array.isArray(folder.notes) && folder.notes.length === 3
              ? (folder.notes.map((n, idx) => ({
                  id: typeof n?.id === 'string' && n.id ? n.id : `${folder.id || 'f'}-n${idx + 1}`,
                  slotIndex: (idx === 0 || idx === 1 || idx === 2 ? idx : 0) as 0 | 1 | 2,
                  title: typeof n?.title === 'string' ? n.title : `Note ${idx + 1}`,
                  content: typeof n?.content === 'string' ? n.content : '',
                  updatedAt: typeof n?.updatedAt === 'number' ? n.updatedAt : Date.now(),
                  pinned: Boolean(n?.pinned),
                  tags: Array.isArray(n?.tags)
                    ? n.tags
                        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
                        .slice(0, 8)
                    : [],
                  deletedAt: typeof n?.deletedAt === 'number' ? n.deletedAt : null,
                  sourceSurface: n?.sourceSurface === 'extension' ? 'extension' : 'pwa',
                })) as [NoteSlot, NoteSlot, NoteSlot])
              : createNoteSlots(folder.id || 'folder');
          return {
            id: typeof folder.id === 'string' && folder.id ? folder.id : `f-${Date.now()}`,
            name: typeof folder.name === 'string' && folder.name.trim() ? folder.name.trim() : 'Folder',
            isDefault: Boolean(folder.isDefault),
            createdAt: typeof folder.createdAt === 'number' ? folder.createdAt : Date.now(),
            updatedAt:
              typeof folder.updatedAt === 'number'
                ? folder.updatedAt
                : Math.max(...validNotes.map((n) => n.updatedAt)),
            deletedAt: typeof folder.deletedAt === 'number' ? folder.deletedAt : null,
            notes: validNotes,
          };
        })
      : fallback.folders;

  const activeFolderId =
    typeof obj.activeFolderId === 'string' && folders.some((f) => f.id === obj.activeFolderId)
      ? obj.activeFolderId
      : folders[0].id;

  const secondaryFolderId =
    typeof obj.secondaryFolderId === 'string' && folders.some((f) => f.id === obj.secondaryFolderId)
      ? obj.secondaryFolderId
      : folders[1]?.id ?? folders[0].id;

  const activeNoteIndex: 0 | 1 | 2 =
    obj.activeNoteIndex === 0 || obj.activeNoteIndex === 1 || obj.activeNoteIndex === 2
      ? obj.activeNoteIndex
      : 0;

  const secondaryNoteIndex: 0 | 1 | 2 =
    obj.secondaryNoteIndex === 0 || obj.secondaryNoteIndex === 1 || obj.secondaryNoteIndex === 2
      ? obj.secondaryNoteIndex
      : 0;

  const theme: ThemeId = VALID_THEMES.includes(obj.theme as ThemeId)
    ? (obj.theme as ThemeId)
    : 'google-flat';

  const activeTab: NavTab = VALID_TABS.includes(obj.activeTab as NavTab)
    ? (obj.activeTab as NavTab)
    : 'notes';

  const duoRightMode: DuoRightMode = VALID_RIGHT_MODES.includes(obj.duoRightMode as DuoRightMode)
    ? (obj.duoRightMode as DuoRightMode)
    : 'folder';

  const rawSource = obj.license?.source;
  const licenseSource: AppState['license']['source'] =
    rawSource === 'key' ||
    rawSource === 'review' ||
    rawSource === 'admin' ||
    rawSource === 'google-request'
      ? rawSource
      : null;

  const rawStatus = obj.license?.status;
  const licenseStatus: AppState['license']['status'] =
    rawStatus === 'active' ||
    rawStatus === 'pending' ||
    rawStatus === 'expired' ||
    rawStatus === 'rejected' ||
    rawStatus === 'revoked'
      ? rawStatus
      : obj.license?.active
        ? 'active'
        : undefined;

  return {
    version: 3,
    folders,
    activeFolderId,
    secondaryFolderId,
    activeNoteIndex,
    secondaryNoteIndex,
    activeTab,
    duoRightMode,
    viewArrangement: obj.viewArrangement === 'columns' ? 'columns' : 'stacked',
    theme,
    license: {
      active: Boolean(obj.license?.active),
      key: typeof obj.license?.key === 'string' ? obj.license.key : '',
      email: typeof obj.license?.email === 'string' ? obj.license.email : '',
      plan: typeof obj.license?.plan === 'string' ? obj.license.plan : '',
      activatedAt: typeof obj.license?.activatedAt === 'number' ? obj.license.activatedAt : null,
      source: licenseSource,
      googleSub: typeof obj.license?.googleSub === 'string' ? obj.license.googleSub : undefined,
      status: licenseStatus,
      orderId: typeof obj.license?.orderId === 'string' ? obj.license.orderId : undefined,
      updatedAt: typeof obj.license?.updatedAt === 'number' ? obj.license.updatedAt : undefined,
    },
    snapshots: Array.isArray(obj.snapshots) ? obj.snapshots.slice(0, 20) : [],
  };
}

export const storageAdapter = {
  getBackendName(): 'chrome.storage.local' | 'localStorage' {
    return getChromeStorageLocal() ? 'chrome.storage.local' : 'localStorage';
  },

  loadSync(): AppState {
    return readStateForOwner(currentStorageOwner);
  },

  loadSyncForOwner(owner: string): AppState {
    return readStateForOwner(owner && owner.trim() ? owner.trim() : GUEST_STORAGE_OWNER);
  },

  async hydrateChromeStorage(): Promise<AppState | null> {
    const chromeLocal = getChromeStorageLocal();
    if (!chromeLocal) return null;

    const ownerKey = storageKeyForOwner(currentStorageOwner);
    return new Promise((resolve) => {
      try {
        chromeLocal.get([ownerKey, STORAGE_KEY], (result) => {
          const data = result?.[ownerKey] ??
            (currentStorageOwner === GUEST_STORAGE_OWNER ? result?.[STORAGE_KEY] : undefined);
          if (data) {
            const parsed = typeof data === 'string' ? JSON.parse(data) : data;
            resolve(sanitizeState(parsed));
          } else {
            resolve(null);
          }
        });
      } catch {
        resolve(null);
      }
    });
  },

  save(state: AppState): void {
    const serialized = JSON.stringify(state);
    const key = storageKeyForOwner(currentStorageOwner);
    try {
      window.localStorage.setItem(key, serialized);
    } catch {
      // Ignore quota errors
    }

    const chromeLocal = getChromeStorageLocal();
    if (chromeLocal) {
      try {
        chromeLocal.set({ [key]: serialized });
      } catch {
        // Ignore chrome storage quota errors
      }
    }
  },
};
