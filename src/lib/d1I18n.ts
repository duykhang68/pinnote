// Bản dịch UI từ D1 (`ui_translations`) qua GET /api/i18n — bản chính thức
// (thay thế uiTranslations.ts đời đầu, file đó nay là shim tương thích).
//
// Chiến lược CLS = 0 + offline:
// - Cache (translations + config + version) nạp ĐỒNG BỘ từ localStorage khi
//   module load — paint đầu tiên dùng ngay dữ liệu D1 của lần ghé trước.
// - refreshUiTranslations() tải nền; chỉ ghi cache khi `version` thay đổi,
//   không ép re-render toàn cây (áp dụng ở lần render/toggle kế tiếp).
// - Offline/API lỗi: nuốt lỗi im lặng, giữ cache + chuỗi đóng gói trong bundle.

const CACHE_KEY = 'pinnote_d1_i18n_v1';

export interface UiLanguageConfig {
  defaultLang: 'en' | 'vi';
  toggleEnabled: boolean;
  adminMode: 'vi-force' | 'follow';
}

const DEFAULT_CONFIG: UiLanguageConfig = {
  defaultLang: 'en',
  toggleEnabled: true,
  adminMode: 'vi-force',
};

interface CacheShape {
  version?: string;
  config?: Partial<UiLanguageConfig>;
  translations?: Record<string, string>;
}

function loadCacheSync(): Required<CacheShape> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { version: '', config: {}, translations: {} };
    }
    const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? '{}') as CacheShape;
    return {
      version: parsed.version ?? '',
      config: parsed.config ?? {},
      translations: parsed.translations ?? {},
    };
  } catch {
    return { version: '', config: {}, translations: {} };
  }
}

let cache: Required<CacheShape> = loadCacheSync();

/** Bản dịch D1 cho chuỗi tiếng Anh, hoặc undefined nếu chưa có trong cache. */
export function getUiTranslation(enText: string): string | undefined {
  return cache.translations[enText];
}

/** Cấu hình ngôn ngữ (đồng bộ từ cache) với giá trị mặc định an toàn. */
export function getUiConfig(): UiLanguageConfig {
  return {
    defaultLang: cache.config.defaultLang === 'vi' ? 'vi' : DEFAULT_CONFIG.defaultLang,
    toggleEnabled: cache.config.toggleEnabled !== false,
    adminMode: cache.config.adminMode === 'follow' ? 'follow' : DEFAULT_CONFIG.adminMode,
  };
}

/** Version bản dịch đang dùng trong cache (rỗng nếu chưa từng tải). */
export function getUiTranslationVersion(): string {
  return cache.version;
}

/**
 * Tải bản dịch + cấu hình mới nhất từ /api/i18n.
 * Trả true nếu cache thay đổi (version mới), false nếu không đổi/lỗi.
 */
export async function refreshUiTranslations(
  scopes: readonly string[] = ['all']
): Promise<boolean> {
  try {
    const scopeParam = scopes.includes('all') || scopes.length === 0 ? 'all' : scopes.join(',');
    const res = await fetch(`/api/i18n?scope=${encodeURIComponent(scopeParam)}`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      version?: string;
      config?: Partial<UiLanguageConfig>;
      translations?: Record<string, string>;
    };
    if (!data || typeof data.translations !== 'object' || !data.translations) return false;
    const nextTranslations = scopeParam === 'all' ? data.translations : { ...cache.translations, ...data.translations };
    const changed = data.version !== cache.version || JSON.stringify(nextTranslations) !== JSON.stringify(cache.translations);
    cache = {
      version: data.version ?? cache.version,
      config: { ...cache.config, ...(data.config ?? {}) },
      translations: nextTranslations,
    };
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ...cache, fetchedAt: new Date().toISOString() }));
    } catch {
      // localStorage đầy/chặn ghi: vẫn giữ bộ nhớ trong phiên này.
    }
    return changed;
  } catch {
    return false;
  }
}
