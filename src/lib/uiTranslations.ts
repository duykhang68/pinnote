// Bản dịch UI từ D1 (bảng ui_translations, endpoint /api/i18n/translations).
//
// Chiến lược CLS = 0 + offline:
// - Cache được nạp ĐỒNG BỘ từ localStorage ngay khi module load (trước render
//   đầu), nên paint đầu tiên đã dùng bản dịch D1 của lần ghé trước — không có
//   cú nhảy layout khi fetch xong.
// - Lần ghé đầu chưa có cache: fallback đúng chuỗi đóng gói trong bundle
//   (pick(vi, en) tại nơi gọi), fetch nền chỉ ghi cache + cập nhật bộ nhớ cho
//   các lần render/toggle ngôn ngữ kế tiếp, không ép re-render toàn cây.
// - Offline / API lỗi: nuốt lỗi im lặng, giữ nguyên cache + chuỗi đóng gói.

const CACHE_KEY = 'pinnote_ui_translations_v1';

type TranslationMap = Record<string, string>;

function loadCacheSync(): TranslationMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { map?: TranslationMap };
    return parsed && typeof parsed.map === 'object' && parsed.map ? parsed.map : {};
  } catch {
    return {};
  }
}

let cacheMap: TranslationMap = loadCacheSync();

/** Bản dịch D1 cho một chuỗi tiếng Anh, hoặc undefined nếu chưa có trong cache. */
export function getUiTranslation(enText: string): string | undefined {
  return cacheMap[enText];
}

/**
 * Tải bản dịch mới nhất từ Worker và ghi vào cache.
 * Không ném lỗi: offline/API hỏng thì giữ nguyên cache hiện tại.
 */
export async function refreshUiTranslations(
  scopes: readonly string[] = ['admin', 'public', 'pricing']
): Promise<boolean> {
  try {
    const url = `/api/i18n/translations?scope=${encodeURIComponent(scopes.join(','))}`;
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    if (!res.ok) return false;
    const data = (await res.json()) as { translations?: TranslationMap };
    const translations = data?.translations;
    if (!translations || typeof translations !== 'object') return false;
    cacheMap = { ...cacheMap, ...translations };
    try {
      window.localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ fetchedAt: new Date().toISOString(), map: cacheMap })
      );
    } catch {
      // localStorage đầy/chặn ghi: vẫn giữ bộ nhớ trong phiên này.
    }
    return true;
  } catch {
    return false;
  }
}
