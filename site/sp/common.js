/* Phần dùng chung của trang Super Prompt: ngôn ngữ, gọi API, dựng DOM. */
window.SP = (() => {
  const TEXT = {
    // [English, Tiếng Việt]
    topics: ['Topics', 'Chủ đề'],
    all: ['All prompts', 'Tất cả prompt'],
    account: ['Your rental', 'Lượt thuê của bạn'],
    history: ['Unlock history', 'Lịch sử mở khóa'],
    active: ['Active', 'Đang hoạt động'],
    inactive: ['No active rental', 'Chưa thuê'],
    until: ['Ends at {t}', 'Hết hạn lúc {t}'],
    browser: ['Works in this browser only.', 'Chỉ dùng trên trình duyệt này.'],
    rent: ['Rent by the hour', 'Thuê theo giờ'],
    copy: ['Copy Prompt', 'Copy Prompt'],
    copied: ['Copied', 'Đã copy'],
    copyFail: ['Could not copy. Select the text and copy it by hand.', 'Chưa copy được. Hãy bôi đen nội dung rồi copy.'],
    left: ['left', 'còn lại'],
    locked: ['Locked', 'Đang khóa'],
    open: ['Open', 'Đang mở'],
    back: ['Back to the list', 'Về danh sách'],
    loading: ['Loading…', 'Đang tải…'],
    noPrompts: ['No prompts yet.', 'Chưa có prompt nào.'],
    noHistory: ['No rentals in this browser yet.', 'Trình duyệt này chưa có lượt thuê nào.'],
    welcome: ['Prompts you can rent by the hour', 'Prompt chuẩn, thuê theo giờ'],
    welcomeLead: ['Pay once, open every prompt, and copy what you need before the time runs out.', 'Trả một lần, mở mọi prompt và copy phần bạn cần trong thời gian thuê.'],
    how: ['How it works', 'Cách thuê'],
    how1: ['Choose how many hours you need and pay with Polar.', 'Chọn số giờ rồi thanh toán qua Polar.'],
    how2: ['The countdown starts when your payment is confirmed.', 'Đồng hồ bắt đầu chạy khi thanh toán được xác nhận.'],
    how3: ['When it reaches 00:00:00, the prompts lock again.', 'Về 00:00:00 thì prompt khóa lại.'],
    choose: ['Choose your time', 'Chọn thời gian thuê'],
    noPlans: ['Rentals are not on sale yet.', 'Chưa mở bán gói thuê.'],
    plansDown: ['Prices could not be loaded. Reload the page to try again.', 'Chưa tải được giá. Hãy tải lại trang.'],
    preview: ['Preview', 'Xem trước'],
    lockedNote: ['Rent some time to read and copy the full prompt.', 'Thuê theo giờ để đọc và copy toàn bộ prompt.'],
    expired: ['Your time is up, so the prompts are locked again. Rent more time to continue.', 'Đã hết giờ nên prompt đã khóa lại. Thuê thêm giờ để xem tiếp.'],
    soon: ['Less than 10 minutes left.', 'Còn chưa tới 10 phút.'],
    confirming: ['Confirming your payment…', 'Đang xác nhận thanh toán…'],
    confirmed: ['Payment confirmed. The countdown has started.', 'Đã nhận thanh toán. Đồng hồ bắt đầu chạy.'],
    slow: ['Your payment is not confirmed yet. Reload this page in a minute.', 'Thanh toán chưa được xác nhận. Hãy tải lại trang sau một phút.'],
    checkoutFail: ['Could not open the payment page. Please try again.', 'Chưa mở được trang thanh toán. Hãy thử lại.'],
    loadFail: ['Could not load this page. Reload to try again.', 'Chưa tải được trang. Hãy tải lại.'],
    more: ['Add more time', 'Thuê thêm giờ'],
    hour: ['{n} hour', '{n} giờ'],
    hours: ['{n} hours', '{n} giờ'],
    lang: ['Tiếng Việt', 'English'],
    // Trang quản trị
    manage: ['Manage', 'Quản lý'],
    prompts: ['Prompts', 'Prompt'],
    plans: ['Polar hour plans', 'Gói giờ Polar'],
    sessions: ['Active rentals', 'Phiên thuê đang chạy'],
    newPrompt: ['New prompt', 'Prompt mới'],
    save: ['Save', 'Lưu'],
    noTopics: ['No topics yet.', 'Chưa có chủ đề nào.'],
    needSignIn: ['Shown after admin sign-in is set up.', 'Sẽ hiện sau khi có đăng nhập quản trị.'],
    signIn: ['Sign-in is not set up yet, so nothing here can be saved. You can still write and check the preview.', 'Chưa có đăng nhập nên chưa lưu được. Bạn vẫn soạn thử và xem trước được.'],
    fTitle: ['Title', 'Tiêu đề'],
    fTopic: ['Topic', 'Chủ đề'],
    fSummary: ['Short description', 'Mô tả ngắn'],
    fPreview: ['Free preview', 'Phần xem trước miễn phí'],
    fBody: ['Full prompt (paid)', 'Toàn bộ prompt (trả phí)'],
    buyerView: ['Before renting, visitors see', 'Khách chưa thuê sẽ thấy'],
    untitled: ['Untitled prompt', 'Prompt chưa đặt tên'],
    planHelp: ['Plans come from Polar. Add the metadata app = super-prompt and rental_hours to a one-time product to list it here.', 'Gói lấy từ Polar. Thêm metadata app = super-prompt và rental_hours vào sản phẩm trả một lần để gói hiện ở đây.'],
  };
  const store = { get: () => { try { return localStorage.getItem('sp_lang'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('sp_lang', v); } catch { /* bị chặn thì chỉ đổi trong trang này */ } } };
  let lang = store.get() || (/^vi\b/i.test(navigator.language || '') ? 'vi' : 'en');
  if (lang !== 'vi') lang = 'en';

  const t = (key, vars = {}) => TEXT[key][lang === 'vi' ? 1 : 0].replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '');
  function apply() {
    document.documentElement.lang = lang;
    for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t);
    document.getElementById('app').dataset.ready = '';
    for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label', t(node.dataset.label));
  }
  function toggle() { lang = lang === 'vi' ? 'en' : 'vi'; store.set(lang); apply(); }

  /** Dựng phần tử; chữ luôn đi qua textContent nên không chèn được HTML. */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.className = value;
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value != null) node.setAttribute(key, value);
    }
    node.append(...children.filter((child) => child != null && child !== false));
    return node;
  }

  async function api(path, body) {
    const res = await fetch(`/api/super-prompt${path}`, body === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) throw Object.assign(new Error(data?.error || 'NETWORK'), { status: res.status });
    return data;
  }

  const hours = (n) => t(n === 1 ? 'hour' : 'hours', { n: new Intl.NumberFormat(lang).format(n) });
  const money = (amount, currency) => {
    const format = new Intl.NumberFormat(lang, { style: 'currency', currency });
    return format.format(amount / 10 ** format.resolvedOptions().maximumFractionDigits);
  };
  const clock = (sec) => new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(sec * 1000);
  const navButton = (label, count, current, onclick) => el('li', {}, el('button', { type: 'button', 'aria-current': String(current), onclick },
    el('span', {}, label), count == null ? null : el('span', { class: 'count' }, String(count))));
  return { t, apply, toggle, el, api, hours, money, clock, navButton };
})();
