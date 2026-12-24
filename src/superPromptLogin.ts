/**
 * Trang đăng nhập của /super-prompt-admin. Build riêng thành /sp/login.js.
 *
 * Dùng một Firebase app có tên riêng và chỉ giữ trong bộ nhớ, nên không đọc cũng
 * không ghi đè phiên PinNote trong /admin-only (cùng tên miền).
 */
import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, browserPopupRedirectResolver, inMemoryPersistence, initializeAuth, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

interface Shared {
  t(key: string): string;
  apply(): void;
  toggle(): void;
}
const SP = (window as unknown as { SP: Shared }).SP;
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const auth = initializeAuth(initializeApp(firebaseConfig, 'super-prompt-admin'), {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});
const provider = new GoogleAuthProvider();
// Mặc định Firebase chỉ xin `openid profile`; server cần email đã xác minh để đối chiếu danh sách admin.
provider.addScope('email');
provider.setCustomParameters({ prompt: 'select_account' });

let note = 'loginLead';
let warn = false;
let turn = 0;

function render(): void {
  SP.apply();
  byId('loginNote').textContent = SP.t(note);
  byId('loginNote').className = warn ? 'notice warn' : 'notice';
  byId('google').textContent = SP.t('loginButton');
}
function show(key: string, isWarning: boolean): void {
  note = key;
  warn = isWarning;
  render();
}

async function start(): Promise<void> {
  // Nút luôn bấm lại được: lỡ đóng cửa sổ Google thì mở cái mới, lượt cũ bị bỏ qua.
  const mine = ++turn;
  // Mở cửa sổ ngay trong cú bấm, không chờ gì trước đó, để Safari không chặn.
  const popup = signInWithPopup(auth, provider);
  show('loginBusy', false);
  try {
    const { user } = await popup;
    const idToken = await user.getIdToken();
    await signOut(auth);
    const res = await fetch('/super-prompt-admin/auth/session', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }),
    });
    if (res.ok) {
      // Đăng nhập xong thì ở lại trang đang mở (trang quản trị hoặc Sync report).
      location.reload();
      return;
    }
    if (mine === turn) show(res.status === 403 ? 'loginDenied' : 'loginFail', true);
  } catch (error) {
    const code = String((error as { code?: unknown } | null)?.code ?? '');
    if (mine !== turn) return;
    if (/popup-closed-by-user|cancelled-popup-request/.test(code)) show('loginCancelled', false);
    else show(code === 'auth/popup-blocked' ? 'loginBlocked' : 'loginFail', true);
  }
}

byId('google').addEventListener('click', () => void start());
byId('lang').addEventListener('click', () => { SP.toggle(); render(); });
render();
