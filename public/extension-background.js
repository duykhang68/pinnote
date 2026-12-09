/* PinNote Chrome Extension MV3 Service Worker — Session & Quick-Capture Sync */
const SESSION_KEY = 'pinnote_sync_session_envelope_v1';
const CLIP_QUEUE_KEY = 'pinnote_extension_clip_queue_v1';
const STORAGE_KEY = 'sticky_notes_pro_state_v1';
const ADMIN_KEY = 'pinnote_admin_state_v1';
const DIRECT_ADS_KEY = 'pinnote_direct_ads_state_v1';

function sanitizeHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // ignore invalid URLs
  }
  return undefined;
}

chrome.runtime.onInstalled.addListener((details) => {
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: 'pinnote-clip-selection',
        title: 'Clip selection to PinNote',
        contexts: ['selection', 'page'],
      });
    });
  } catch {
    // contextMenus optional in restricted builds
  }

  if (details.reason === 'install') {
    chrome.tabs.create({ url: 'https://pinnote.shday.app/extension-welcome?source=extension_install' });
  }
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'pinnote-clip-selection') return;
  const clipText = (info.selectionText || tab?.title || '').trim();
  if (!clipText) return;

  const clipPayload = {
    id: `ext-clip-${Date.now()}`,
    title: (tab?.title || 'Web Clip').slice(0, 60),
    text: clipText.slice(0, 4000),
    sourceUrl: sanitizeHttpUrl(info.pageUrl || tab?.url),
    tags: ['web-clip'],
    pinned: false,
    capturedAt: Date.now(),
    originSurface: 'extension',
  };

  chrome.storage.local.get([CLIP_QUEUE_KEY], (res) => {
    const existing = Array.isArray(res?.[CLIP_QUEUE_KEY]) ? res[CLIP_QUEUE_KEY] : [];
    const nextQueue = [...existing, clipPayload].slice(-25);
    chrome.storage.local.set({ [CLIP_QUEUE_KEY]: nextQueue });
  });
});

// Relay non-secret sync events from PWA content script to chrome.storage.local
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;

  if (message.type === 'PINNOTE_BRIDGE_PUSH' && message.event) {
    const evt = message.event;
    if (evt.type === 'SESSION_SYNC' && evt.envelope) {
      // Never persist raw tokens; envelope contains only verified public identity & role claims
      chrome.storage.local.set({ [SESSION_KEY]: evt.envelope });
    } else if (evt.type === 'SESSION_SIGNED_OUT') {
      chrome.storage.local.remove([SESSION_KEY]);
    } else if (evt.type === 'NOTES_SYNC' && Array.isArray(evt.folders)) {
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        const currentRaw = res?.[STORAGE_KEY];
        let parsed = {};
        try {
          parsed = typeof currentRaw === 'string' ? JSON.parse(currentRaw) : currentRaw || {};
        } catch {
          parsed = {};
        }
        chrome.storage.local.set({
          [STORAGE_KEY]: JSON.stringify({ ...parsed, folders: evt.folders }),
        });
      });
    } else if (evt.type === 'ENTITLEMENT_SYNC' && evt.adminStateJson) {
      chrome.storage.local.set({ [ADMIN_KEY]: evt.adminStateJson });
    } else if (evt.type === 'DIRECT_ADS_SYNC' && evt.directAdsJson) {
      chrome.storage.local.set({ [DIRECT_ADS_KEY]: evt.directAdsJson });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === 'PINNOTE_BRIDGE_PULL_CLIPS') {
    chrome.storage.local.get([CLIP_QUEUE_KEY, SESSION_KEY], (res) => {
      const clips = Array.isArray(res?.[CLIP_QUEUE_KEY]) ? res[CLIP_QUEUE_KEY] : [];
      if (clips.length > 0) {
        chrome.storage.local.remove([CLIP_QUEUE_KEY]);
      }
      sendResponse({ clips, session: res?.[SESSION_KEY] || null });
    });
    return true;
  }

  return false;
});
