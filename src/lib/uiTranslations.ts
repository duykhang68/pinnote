// Shim tương thích ngược: bản chính thức nằm ở ./d1I18n (đọc /api/i18n,
// cache theo version + cấu hình ngôn ngữ). Giữ các export cũ để các điểm
// pick() hiện có không phải sửa import.
export { getUiTranslation, refreshUiTranslations, getUiConfig } from './d1I18n';
