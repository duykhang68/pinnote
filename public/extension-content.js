/* PinNote Chrome Extension MV3 Content-Script Bridge (Same-Origin Strict) */
(() => {
  const SOURCE_PWA = 'PINNOTE_PWA_BRIDGE';
  const SOURCE_EXT = 'PINNOTE_EXT_BRIDGE';
  const CLIP_QUEUE_KEY = 'pinnote_extension_clip_queue_v1';
  const SESSION_KEY = 'pinnote_sync_session_envelope_v1';
  const STORAGE_KEY = 'sticky_notes_pro_state_v1';
  const ADMIN_KEY = 'pinnote_admin_state_v1';

  // Forward PWA -> Chrome Extension MV3 service worker (strictly same-origin)
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    if (!event.data || event.data.source !== SOURCE_PWA || !event.data.event) return;
    try {
      chrome.runtime.sendMessage({
        type: 'PINNOTE_BRIDGE_PUSH',
        event: event.data.event,
      });
    } catch {
      // Extension context may reload
    }
  });

  // Drain any clips queued while PWA was closed
  try {
    chrome.runtime.sendMessage({ type: 'PINNOTE_BRIDGE_PULL_CLIPS' }, (response) => {
      if (!response || !Array.isArray(response.clips)) return;
      for (const clip of response.clips) {
        window.postMessage(
          {
            source: SOURCE_EXT,
            event: {
              type: 'QUICK_CAPTURE_CLIP',
              senderId: 'chrome-extension-bg',
              clip,
            },
          },
          window.location.origin
        );
      }
    });
  } catch {
    // Ignore if runtime unavailable
  }

  // Relay live chrome.storage.local changes -> open PWA tab
  chrome.storage?.onChanged?.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[CLIP_QUEUE_KEY]?.newValue && Array.isArray(changes[CLIP_QUEUE_KEY].newValue)) {
      for (const clip of changes[CLIP_QUEUE_KEY].newValue) {
        window.postMessage(
          {
            source: SOURCE_EXT,
            event: {
              type: 'QUICK_CAPTURE_CLIP',
              senderId: 'chrome-extension-bg',
              clip,
            },
          },
          window.location.origin
        );
      }
      chrome.storage.local.remove([CLIP_QUEUE_KEY]);
    }

    if (changes[STORAGE_KEY]?.newValue) {
      try {
        const raw = changes[STORAGE_KEY].newValue;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed?.folders)) {
          window.postMessage(
            {
              source: SOURCE_EXT,
              event: {
                type: 'NOTES_SYNC',
                senderId: 'chrome-extension-bg',
                googleSub: null,
                folders: parsed.folders,
                updatedAt: Date.now(),
                originSurface: 'extension',
              },
            },
            window.location.origin
          );
        }
      } catch {
        // Ignore malformed payload
      }
    }

    if (changes[ADMIN_KEY]?.newValue) {
      window.postMessage(
        {
          source: SOURCE_EXT,
          event: {
            type: 'ENTITLEMENT_SYNC',
            senderId: 'chrome-extension-bg',
            updatedAt: Date.now(),
          },
        },
        window.location.origin
      );
    }

    if (changes[SESSION_KEY] && !changes[SESSION_KEY].newValue) {
      window.postMessage(
        {
          source: SOURCE_EXT,
          event: {
            type: 'SESSION_SIGNED_OUT',
            senderId: 'chrome-extension-bg',
            signedOutAt: Date.now(),
          },
        },
        window.location.origin
      );
    }
  });
})();
