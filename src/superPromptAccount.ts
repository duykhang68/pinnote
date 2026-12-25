/**
 * Đăng nhập Google của khách trên /account. Build riêng thành /sp/account-login.js.
 *
 * Firebase chỉ dùng để lấy ID token rồi đăng xuất ngay; phiên thật là cookie HttpOnly do server cấp.
 * Tên app riêng và chỉ giữ trong bộ nhớ, nên không đụng phiên PinNote hay phiên quản trị.
 */
import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, browserPopupRedirectResolver, inMemoryPersistence, initializeAuth, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const auth = initializeAuth(initializeApp(firebaseConfig, 'super-prompt-account'), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver });
const provider = new GoogleAuthProvider();
provider.addScope('email');
provider.setCustomParameters({ prompt: 'select_account' });

/** Mở cửa sổ Google ngay trong cú bấm để Safari không chặn. Lỗi trả ra là khóa chữ để hiện cho khách. */
async function googleToken(): Promise<string> {
  try {
    const { user } = await signInWithPopup(auth, provider);
    const token = await user.getIdToken();
    await signOut(auth);
    return token;
  } catch (error) {
    const code = String((error as { code?: unknown } | null)?.code ?? '');
    throw new Error(/popup-closed-by-user|cancelled-popup-request/.test(code) ? 'loginCancelled' : code === 'auth/popup-blocked' ? 'loginBlocked' : 'loginFail');
  }
}
(window as unknown as { SP: { googleToken?: typeof googleToken } }).SP.googleToken = googleToken;
