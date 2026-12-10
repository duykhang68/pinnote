/**
 * Inner Peace bilingual copy — authored in Vietnamese first, English second.
 * The view picks exactly one language per render via locale (no stacking).
 */
export interface BilingualText {
  vi: string;
  en: string;
}

export const IP_COPY: Record<string, BilingualText> = {
  kicker: { vi: 'SHDAY · KHOẢNG LẶNG CÓ NHỊP', en: 'SHDAY · STILLNESS WITH A RHYTHM' },
  h1: { vi: 'Inner Peace', en: 'Inner Peace' },
  intro: {
    vi: 'Ngồi yên một phiên, gieo một khoảng lặng. Chọn nhịp và thời lượng, viết xuống một ý định nhỏ — rồi cứ ở lại đó. Một chiếc cây bình yên lớn dần theo từng phút bạn hiện diện, và dừng lại đúng lúc bạn sẵn sàng.',
    en: 'Sit still for one session, plant a moment of quiet. Pick a rhythm and a duration, write down one small intention — then simply stay. A little peace-tree grows minute by minute while you are present, and rests whenever you are ready.',
  },
  panelReady: { vi: 'Sẵn sàng lắng lại', en: 'Ready to settle' },
  statusRunning: { vi: 'Đang lắng lại', en: 'Settling in' },
  statusPaused: { vi: 'Đang nghỉ giữa chừng', en: 'Paused mid-session' },
  statusBreak: { vi: 'Nghỉ ngắn — thở ra', en: 'Short break — breathe out' },
  statusDone: { vi: 'Một khoảng lặng trọn vẹn', en: 'A complete moment of quiet' },
  modeRhythm: { vi: 'Nhịp đều', en: 'Gentle rhythm' },
  modeStill: { vi: 'Lặng liền mạch', en: 'One still stretch' },
  modeHintRhythm: {
    vi: '25 phút lắng · 5 phút nghỉ · 4 vòng — nhịp Pomodoro được làm mềm lại cho hơi thở.',
    en: '25 minutes of stillness · 5 minutes rest · 4 rounds — the Pomodoro cadence, softened for breathing.',
  },
  modeHintStill: {
    vi: 'Một phiên dài liền mạch, không ngắt nghỉ — hợp cho thiền sâu hoặc làm việc yên tĩnh.',
    en: 'One long unbroken stretch, no pauses — for deep meditation or quiet work.',
  },
  durationLabel: { vi: 'Chọn thời lượng', en: 'Choose a duration' },
  customLabel: { vi: 'Tự đặt phút', en: 'Custom minutes' },
  customApply: { vi: 'Áp dụng', en: 'Apply' },
  customPlaceholder: { vi: '1–120 phút', en: '1–120 min' },
  intentLabel: { vi: 'Ý định cho phiên này', en: 'Intention for this session' },
  intentPlaceholder: {
    vi: 'Viết một ý nhỏ — thở chậm, đọc vài trang, làm một việc…',
    en: 'Write one small intention — breathe slowly, read a few pages, finish one thing…',
  },
  btnStart: { vi: 'Bắt đầu lắng lại', en: 'Begin settling' },
  btnPause: { vi: 'Tạm dừng', en: 'Pause' },
  btnResume: { vi: 'Tiếp tục', en: 'Resume' },
  btnReset: { vi: 'Bắt đầu lại', en: 'Start over' },
  btnFinish: { vi: 'Dừng phiên', en: 'End session' },
  btnSkipBreak: { vi: 'Bỏ qua nghỉ', en: 'Skip break' },
  confirmText: {
    vi: 'Cây bình yên sẽ dừng lớn ở mức hiện tại. Bạn chắc chứ?',
    en: 'Your peace-tree will stop growing at its current size. Are you sure?',
  },
  confirmStop: { vi: 'Dừng ở đây', en: 'End here' },
  confirmContinue: { vi: 'Tiếp tục ngồi yên', en: 'Keep sitting' },
  roundLabel: { vi: 'Vòng', en: 'Round' },
  gardenTitle: { vi: 'Khu vườn bình yên', en: 'The peace garden' },
  todayLabel: { vi: 'Hôm nay', en: 'Today' },
  treesUnit: { vi: 'cây', en: 'trees' },
  minutesUnit: { vi: 'phút', en: 'min' },
  stageLabel: { vi: 'Giai đoạn', en: 'Stage' },
  stage1: { vi: 'Hạt giống', en: 'Seed' },
  stage2: { vi: 'Mầm xanh', en: 'Sprout' },
  stage3: { vi: 'Cây non', en: 'Young tree' },
  stage4: { vi: 'Trưởng thành', en: 'Grown tree' },
  stepsLabel: { vi: 'Bốn giai đoạn lớn của cây', en: 'The four growth stages' },
  collectionTitle: { vi: 'Cây bình yên hôm nay', en: 'Peace trees today' },
  emptySlot: { vi: 'Chưa gieo', en: 'Not planted yet' },
  historyTitle: { vi: 'Nhịp lặng đã qua', en: 'Past quiet sessions' },
  historyEmpty: {
    vi: 'Chưa có phiên nào. Phiên đầu tiên của bạn sẽ xuất hiện ở đây.',
    en: 'No sessions yet. Your first session will appear here.',
  },
  statusCompleted: { vi: 'Trọn vẹn', en: 'Completed' },
  statusEnded: { vi: 'Dừng sớm', en: 'Ended early' },
  insightsTitle: { vi: 'Nhịp lặng của bạn', en: 'Your rhythm of quiet' },
  insightsEmpty: {
    vi: 'Ngồi yên đủ một phiên, biểu đồ nhịp của bạn sẽ hiện ra ở đây.',
    en: 'Sit through one full session and your rhythm chart will appear here.',
  },
  statTotal: { vi: 'Tổng thời gian lặng', en: 'Total quiet time' },
  statSessions: { vi: 'Số phiên', en: 'Sessions' },
  statCompleted: { vi: 'Phiên trọn vẹn', en: 'Completed' },
  statBestDay: { vi: 'Ngày lặng nhất', en: 'Quietest day' },
  statPeakHour: { vi: 'Khung giờ yên nhất', en: 'Quietest hour' },
  last7Title: { vi: '7 ngày gần nhất', en: 'Last 7 days' },
  deltaVsPrev: { vi: 'so với 7 ngày trước', en: 'vs previous 7 days' },
  otherTabNotice: {
    vi: 'Phiên đang chạy ở một tab khác — tab này chỉ xem, không điều khiển.',
    en: 'This session is running in another tab — this tab is view-only.',
  },
  doneToast: {
    vi: 'Một khoảng lặng trọn vẹn. Cây bình yên của bạn đã nở vào vườn hôm nay.',
    en: 'A complete moment of quiet. Your peace-tree joined today’s garden.',
  },
  breakToast: { vi: 'Hết một vòng — nghỉ ngắn, thở ra nhé.', en: 'Round complete — take a short breathing break.' },
  focusAgainToast: { vi: 'Nghỉ xong, ta lắng lại vòng tiếp theo.', en: 'Break over — settling into the next round.' },
  endedToast: {
    vi: 'Đã dừng phiên. Cây bình yên dừng lớn ở mức hiện tại.',
    en: 'Session ended. Your peace-tree rests at its current size.',
  },
  speciesBang: { vi: 'Bàng', en: 'Bang tree' },
  speciesSao: { vi: 'Sao', en: 'Sao tree' },
  speciesDao: { vi: 'Đào', en: 'Peach tree' },
  speciesTram: { vi: 'Tràm', en: 'Melaleuca' },
};
