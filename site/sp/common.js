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
    rent: ['Rent 1h', 'Thuê 1 giờ'],
    oneHour: ['1-hour rental', 'Gói thuê 1 giờ'],
    copy: ['Copy Prompt', 'Copy Prompt'],
    copied: ['Copied', 'Đã copy'],
    copyFail: ['Could not copy. Select the text and copy it by hand.', 'Chưa copy được. Hãy bôi đen nội dung rồi copy.'],
    left: ['left', 'còn lại'],
    locked: ['Locked', 'Đang khóa'],
    open: ['Open', 'Đang mở'],
    ended: ['Time is up', 'Đã hết giờ'],
    back: ['Back to the list', 'Về danh sách'],
    loading: ['Loading…', 'Đang tải…'],
    noPrompts: ['No prompts yet.', 'Chưa có prompt nào.'],
    noHistory: ['No rentals in this browser yet.', 'Trình duyệt này chưa có lượt thuê nào.'],
    welcome: ['Prompts you can rent by the hour', 'Prompt chuẩn, thuê theo giờ'],
    welcomeLead: ['Pay once, open every prompt, and copy what you need before the time runs out.', 'Trả một lần, mở mọi prompt và copy phần bạn cần trong thời gian thuê.'],
    how: ['How it works', 'Cách thuê'],
    how1: ['Press Rent 1h and pay with Polar.', 'Bấm Thuê 1 giờ rồi thanh toán qua Polar.'],
    how2: ['The countdown starts when your payment is confirmed.', 'Đồng hồ bắt đầu chạy khi thanh toán được xác nhận.'],
    how3: ['When it reaches 00:00:00, the prompts lock again. You can rent again after that.', 'Về 00:00:00 thì prompt khóa lại. Lúc đó mới thuê tiếp được.'],
    renting: ['Your rental is running', 'Bạn đang thuê'],
    oneAtATime: ['Your rental ends at {t}. You can rent again after it ends; time cannot be added up.', 'Lượt thuê kết thúc lúc {t}. Hết giờ mới mua lại được, không cộng dồn giờ.'],
    planRule: ['One rental at a time, in this browser only.', 'Mỗi lần một lượt, chỉ dùng trên trình duyệt này.'],
    rateNote: ['You pay in VND. 1 USD = {r} on {d}, from', 'Thanh toán bằng VND. 1 USD = {r} ngày {d}, theo'],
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
    hour: ['{n} hour', '{n} giờ'],
    hours: ['{n} hours', '{n} giờ'],
    lang: ['Tiếng Việt', 'English'],
    // Trang quản trị
    viewPrompts: ['Prompts', 'Prompt'],
    report: ['Sync report', 'Sync report'],
    everything: ['All', 'Tất cả'],
    kpiTopics: ['Topics', 'Chủ đề'],
    kpiBiggest: ['Largest: {t} ({n})', 'Nhiều nhất: {t} ({n})'],
    kpiWaiting: ['Waiting for a decision', 'Đang chờ quyết định'],
    kpiLeaks: ['{n} possible leaks', '{n} bản nghi lộ dữ liệu'],
    kpiMasked: ['{n} prompts had private values', '{n} bản có dữ liệu riêng, đã che'],
    found: ['{n} prompts', '{n} prompt'],
    seeAll: ['See all {n}', 'Xem tất cả {n}'],
    clearFilter: ['Clear filters', 'Bỏ lọc'],
    maskedCount: ['{n} masked', 'Đã che {n}'],
    viewReview: ['View / Review', 'Xem / Duyệt'],
    reviewPrompt: ['Review prompt', 'Duyệt prompt'],
    editRule: ['Masking rule', 'Luật che'],
    previous: ['Previous prompt', 'Prompt trước'],
    next: ['Next prompt', 'Prompt sau'],
    close: ['Close', 'Đóng'],
    saved: ['Saved.', 'Đã lưu.'],
    on: ['On', 'Đang bật'],
    rulesLead: ['Words on this list are masked before a prompt is saved.', 'Các cụm từ ở đây được che trước khi lưu prompt.'],
    last7: ['Last 7 days', '7 ngày qua'],
    runsCount: ['Sync runs', 'Số lần đồng bộ'],
    runsOk: ['Success rate', 'Tỷ lệ thành công'],
    runsOkNote: ['{n} succeeded', '{n} lần thành công'],
    runsTitle: ['Sync history', 'Lịch sử đồng bộ'],
    runLine: ['{i} new · {u} updated · {s} skipped', '{i} mới · {u} cập nhật · {s} bỏ qua'],
    onlyProblems: ['Problems only', 'Chỉ lần có lỗi'],
    noRuns: ['No sync has been recorded yet. Press Sync now to create the first report.', 'Chưa ghi nhận lần đồng bộ nào. Bấm Sync ngay để có báo cáo đầu tiên.'],
    noRunsMatch: ['No runs match this filter.', 'Không có lần nào khớp bộ lọc.'],
    duration: ['Duration', 'Thời gian chạy'],
    seconds: ['{n} s', '{n} giây'],
    underSecond: ['Under 1 s', 'Dưới 1 giây'],
    rowsRead: ['Rows read', 'Số dòng đã đọc'],
    rowsFailed: ['Could not be masked', 'Không che được'],
    rowsPending: ['Not received', 'Chưa nhận được'],
    moreChanges: ['and {n} more', 'và {n} prompt khác'],
    by_button: ['Sync button', 'Nút Sync'],
    by_auto: ['Automatic', 'Tự động'],
    by_apps_script: ['Apps Script', 'Apps Script'],
    by_script: ['Computer script', 'Script trên máy'],
    manage: ['Manage', 'Quản lý'],
    plans: ['Polar hour plans', 'Gói giờ Polar'],
    stats: ['Smart Dashboard', 'Smart Dashboard'],
    draft: ['Low-risk drafts', 'Bản nháp sạch'],
    review: ['Waiting for review', 'Chờ duyệt'],
    source_ios: ['iOS prompts', 'Prompt iOS'],
    source_all_code: ['All code', 'Code chung'],
    source_smart_dashboard: ['Smart dashboard', 'Smart dashboard'],
    search: ['Search title or topic', 'Tìm tiêu đề hoặc chủ đề'],
    noMatch: ['No prompts match this filter.', 'Không có prompt nào khớp bộ lọc.'],
    source: ['Source', 'Nguồn'],
    sheetTag: ['Label in the Sheet', 'Nhãn trong Sheet'],
    publicTopic: ['Topic visitors will see', 'Chủ đề khách sẽ thấy'],
    riskLevel: ['Risk', 'Mức rủi ro'],
    none: ['None', 'Không có'],
    sheetTotal: ['Prompts in the Sheet', 'Tổng prompt trong Sheet'],
    sheetApplied: ['Applied (%)', 'Đã áp dụng (%)'],
    syncNow: ['Sync now', 'Sync ngay'],
    syncing: ['Syncing…', 'Đang đồng bộ…'],
    syncLine: ['Last sync {t}: {i} new, {u} updated, {s} skipped', 'Đồng bộ lúc {t}: {i} mới, {u} cập nhật, {s} bỏ qua'],
    syncNever: ['Not synced yet', 'Chưa đồng bộ lần nào'],
    syncRetry: ['Retry failed', 'Sync lại lỗi'],
    syncOne: ['Sync', 'Sync'],
    syncReset: ['Clear status', 'Xóa trạng thái'],
    err_missing_secret: ['Cloudflare is missing the Sheet settings', 'Cloudflare còn thiếu cấu hình Sheet'],
    err_google_login_failed: ['Google rejected the service account key', 'Google từ chối khóa của service account'],
    err_auth_401_403: ['No access to the Sheet. Share it with the service account', 'Không có quyền mở Sheet. Hãy chia sẻ Sheet cho service account'],
    err_tab_missing: ['The tab no longer exists', 'Không còn thấy tab này'],
    err_sheet_empty: ['The tab has no prompts to read', 'Tab không có prompt nào để đọc'],
    err_sheet_http_error: ['Google Sheets returned an error', 'Google Sheets trả về lỗi'],
    err_invalid_json_or_html: ['Google returned a web page instead of data', 'Google trả về trang web thay vì dữ liệu'],
    err_timeout: ['Google took too long to answer', 'Google trả lời quá lâu'],
    err_sanitizer_or_d1_error: ['Masking or saving failed', 'Lỗi khi che hoặc lưu dữ liệu'],
    err_RULES_EMPTY: ['There are no masking rules, so nothing was saved', 'Chưa có luật che dữ liệu nên không lưu gì'],
    err_SANITIZE_FAILED: ['Some rows could not be masked and were not saved', 'Có dòng không che được nên chưa lưu'],
    err_DASHBOARD_EMPTY: ['The dashboard tab has no known numbers', 'Tab thống kê không có số liệu nào nhận ra được'],
    state_ok: ['OK', 'Ổn'],
    state_error: ['Failed', 'Lỗi'],
    state_partial: ['Incomplete', 'Còn dở'],
    state_never: ['Not synced', 'Chưa đồng bộ'],
    colStatus: ['Status', 'Trạng thái'],
    colAction: ['Action', 'Thao tác'],
    dashSources: ['Prompts by source', 'Prompt theo nguồn'],
    dashStatus: ['Review status', 'Trạng thái kiểm duyệt'],
    dashTopics: ['Topics', 'Phân bố theo chủ đề'],
    dashSheet: ['Groups in the Sheet', 'Nhóm phân loại trong Sheet'],
    dashSync: ['Latest sync', 'Lần đồng bộ gần nhất'],
    dashTrend: ['Sheet total over time', 'Tổng prompt trong Sheet theo thời gian'],
    dashMasking: ['Masking', 'Che dữ liệu'],
    dashPassed: ['Passed the masking filter', 'Đã qua bộ che dữ liệu'],
    dashMasked: ['Had private values, now masked', 'Có dữ liệu riêng, đã che'],
    total: ['Total', 'Tổng'],
    colShare: ['Share', 'Tỷ trọng'],
    colWaiting: ['Waiting', 'Chờ duyệt'],
    colApplied: ['Applied', 'Đã áp dụng'],
    colReady: ['Ready to run', 'Sẵn sàng chạy'],
    colNew: ['New', 'Mới'],
    colUpdated: ['Updated', 'Cập nhật'],
    colSkipped: ['Skipped', 'Bỏ qua'],
    colTime: ['Time', 'Thời điểm'],
    colChange: ['Change', 'Thay đổi'],
    syncFail: ['Could not reach the server. Try again.', 'Không kết nối được máy chủ. Hãy thử lại.'],
    syncPartial: ['{n} rows have not arrived yet.', 'Còn {n} dòng chưa nhận được.'],
    syncBusy: ['A sync just ran. Wait 30 seconds.', 'Vừa đồng bộ xong. Hãy đợi 30 giây.'],
    approved: ['Published', 'Đã đăng'],
    blocked: ['Blocked', 'Đã chặn'],
    rules: ['Masking rules', 'Luật che dữ liệu'],
    approve: ['Publish', 'Duyệt đăng'],
    block: ['Block', 'Chặn'],
    hold: ['Move to review', 'Đưa về chờ duyệt'],
    approveLow: ['Publish these {n} drafts', 'Duyệt {n} bản nháp này'],
    approvedLow: ['{n} prompts published.', 'Đã đăng {n} prompt.'],
    loadMore: ['Load more', 'Xem thêm'],
    risk_low: ['Low risk', 'Rủi ro thấp'],
    risk_medium: ['Needs a look', 'Cần xem lại'],
    risk_high: ['Possible leak', 'Nghi lộ dữ liệu'],
    flag_unknown_name: ['Has a name the filter does not know', 'Có tên riêng mà bộ lọc chưa biết'],
    flag_too_short: ['Very short', 'Quá ngắn'],
    flag_secret_replaced: ['Had a key or token, now masked', 'Từng có khóa hoặc token, đã che'],
    flag_private_name: ['Contains a name from your rules', 'Chứa tên nằm trong luật che'],
    flag_domain: ['May contain a real domain', 'Có thể còn tên miền thật'],
    flag_email: ['May contain an email', 'Có thể còn email'],
    flag_secret: ['May contain a key or token', 'Có thể còn khóa hoặc token'],
    flag_long_number: ['Contains a long number', 'Có dãy số dài'],
    flag_local_path: ['May contain a path from your computer', 'Có thể còn đường dẫn trên máy'],
    flag_no_title: ['No title', 'Chưa có tiêu đề'],
    masked: ['Masked values', 'Dữ liệu đã che'],
    fullText: ['Full prompt', 'Toàn bộ prompt'],
    leakFound: ['Not published: this prompt still seems to contain private data. Add a masking rule or block it.', 'Chưa đăng: prompt này có vẻ còn dữ liệu riêng. Hãy thêm luật che hoặc chặn.'],
    saveFail: ['Could not save. Please try again.', 'Chưa lưu được. Hãy thử lại.'],
    ruleBad: ['Use 3 to 80 characters, and a placeholder like <YOUR_PROJECT>.', 'Cụm từ dài 3 đến 80 ký tự, biến thay thế có dạng <YOUR_PROJECT>.'],
    ruleSaved: ['Rule saved. {n} published prompts moved back to review.', 'Đã lưu luật. {n} prompt đã đăng được đưa về chờ duyệt.'],
    newRule: ['New rule', 'Luật mới'],
    rPattern: ['Words to mask', 'Cụm từ cần che'],
    rMode: ['Match', 'Cách khớp'],
    rLoose: ['Any spelling: My App, MyApp, my-app', 'Mọi cách viết: My App, MyApp, my-app'],
    rWord: ['Whole word only', 'Chỉ nguyên từ'],
    rPlaceholder: ['Replace with', 'Thay bằng'],
    rEnabled: ['Rule is on', 'Bật luật này'],
    builtin: ['Built in, always on', 'Có sẵn, luôn bật'],
    off: ['Off', 'Đang tắt'],
    rentals: ['Active rentals', 'Phiên thuê đang chạy'],
    newPrompt: ['New prompt', 'Prompt mới'],
    save: ['Save', 'Lưu'],
    signOut: ['Sign out', 'Đăng xuất'],
    loginTitle: ['Sign in to Super Prompt Admin', 'Đăng nhập Super Prompt Admin'],
    loginLead: ['Use the Google account that manages Super Prompt.', 'Dùng tài khoản Google quản lý Super Prompt.'],
    loginButton: ['Sign in with Google', 'Đăng nhập bằng Google'],
    loginBusy: ['Finish signing in in the Google window.', 'Hoàn tất đăng nhập ở cửa sổ Google.'],
    loginDenied: ['This account does not manage Super Prompt. Try another account.', 'Tài khoản này không quản lý Super Prompt. Hãy dùng tài khoản khác.'],
    loginCancelled: ['Sign-in was cancelled. You can try again.', 'Bạn đã hủy đăng nhập. Có thể thử lại.'],
    loginBlocked: ['Your browser blocked the Google window. Allow pop-ups for this site, then try again.', 'Trình duyệt đã chặn cửa sổ Google. Hãy cho phép cửa sổ bật lên rồi thử lại.'],
    loginFail: ['Could not sign in. Please try again.', 'Chưa đăng nhập được. Hãy thử lại.'],
    signIn: ['Drafts written here are not saved. Use this form to check how a prompt will look.', 'Bản soạn ở đây không được lưu. Dùng khung này để xem trước cách hiển thị.'],
    fTitle: ['Title', 'Tiêu đề'],
    fTopic: ['Topic', 'Chủ đề'],
    fSummary: ['Short description', 'Mô tả ngắn'],
    fPreview: ['Free preview', 'Phần xem trước miễn phí'],
    buyerView: ['Before renting, visitors see', 'Khách chưa thuê sẽ thấy'],
    untitled: ['Untitled prompt', 'Prompt chưa đặt tên'],
    planHelp: ['Plans come from Polar. Add the metadata app = super-prompt and rental_hours = 1 to a one-time product to list it here.', 'Gói lấy từ Polar. Thêm metadata app = super-prompt và rental_hours = 1 vào sản phẩm trả một lần để gói hiện ở đây.'],
  };
  const store = { get: () => { try { return localStorage.getItem('sp_lang'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('sp_lang', v); } catch { /* bị chặn thì chỉ đổi trong trang này */ } } };
  let lang = store.get() || (/^vi\b/i.test(navigator.language || '') ? 'vi' : 'en');
  if (lang !== 'vi') lang = 'en';

  // Thiếu chữ thì trả về mã, không ném lỗi: một nhãn sai không được làm hỏng cả trang.
  const t = (key, vars = {}) => (TEXT[key]?.[lang === 'vi' ? 1 : 0] ?? key).replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '');
  function apply() {
    document.documentElement.lang = lang;
    for (const node of document.querySelectorAll('[data-t]')) if (TEXT[node.dataset.t]) node.textContent = t(node.dataset.t);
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

  async function api(path, body, base = '/api/super-prompt') {
    const res = await fetch(`${base}${path}`, body === undefined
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
