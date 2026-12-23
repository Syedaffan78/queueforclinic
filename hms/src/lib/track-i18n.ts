/** Patient track page languages. Fixed text only — no API, no cost. */
export type TrackLang = 'en' | 'hi' | 'kn' | 'ur' | 'te' | 'mr';

export const TRACK_LANGS: Array<{ code: TrackLang; native: string; english: string; rtl?: boolean }> = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ur', native: 'اردو', english: 'Urdu', rtl: true },
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'mr', native: 'मराठी', english: 'Marathi' },
];

export const TRACK_LANG_STORAGE_KEY = 'qfc-track-lang';

export function isTrackLang(v: string | null | undefined): v is TrackLang {
  return TRACK_LANGS.some((l) => l.code === v);
}

export interface TrackStrings {
  chooseLanguage: string;
  confirm: string;
  live: string;
  inOpd: string;
  onBreak: string;
  queuePaused: string;
  away: string;
  out: string;
  inWard: string;
  wardBanner: (name: string) => string;
  breakBanner: (name: string) => string;
  pausedBanner: (name: string) => string;
  awayBanner: (name: string) => string;
  outBanner: (name: string) => string;
  nowServing: string;
  notStarted: string;
  notStartedSub: string;
  nextSoon: string;
  waitSafe: string;
  queueOpen: string;
  clinicClosed: string;
  opensToday: (time: string) => string;
  opensTomorrow: (time: string) => string;
  noActiveWait: string;
  callToBook: string;
  estWait: string;
  waiting: string;
  seenToday: string;
  seen: string;
  yourToken: string;
  queuePausedNow: string;
  callReceptionForHelp: string;
  tokenSkipped: string;
  metDoctor: string;
  metDoctorSub: string;
  getWellSoon: string;
  linkExpired: string;
  tokenCancelled: string;
  tokenCancelledSub: string;
  morningShift: string;
  eveningShift: string;
  yourTurnNow: string;
  youAreNext: string;
  ahead: (n: number) => string;
  queueLineup: string;
  serving: string;
  queueWideOpen: string;
  queueWideOpenSub: string;
  callReception: string;
  callReceptionHelp: string;
  queueNotAvailable: string;
  queueNotAvailableSub: string;
  tryAgain: string;
  loading: string;
}

const en: TrackStrings = {
  chooseLanguage: 'Choose language',
  confirm: 'Confirm',
  live: 'Live',
  inOpd: 'In OPD',
  onBreak: 'On Break',
  queuePaused: 'Queue Paused',
  away: 'Away',
  out: 'Out',
  inWard: 'In Ward',
  wardBanner: (n) => `${n} is in the ward. Please wait, your token is safe.`,
  breakBanner: (n) => `${n} is on a break. Please wait, your token is safe.`,
  pausedBanner: (n) => `${n} has paused the queue for now. Please wait, your token is safe.`,
  awayBanner: (n) => `${n} is away right now. Please wait, your token is safe.`,
  outBanner: (n) => `${n} is out. Please check with reception.`,
  nowServing: 'Now Serving',
  notStarted: 'Doctor has not started seeing patients yet',
  notStartedSub: 'Please wait. Your token is safe, we will call your number here.',
  nextSoon: 'Next token will be called soon',
  waitSafe: 'Please wait. Your token is safe.',
  queueOpen: 'Queue Open',
  clinicClosed: 'Clinic is closed',
  opensToday: (time) => `Next opening: Today ${time}`,
  opensTomorrow: (time) => `Next opening: Tomorrow ${time}`,
  noActiveWait: 'No active wait',
  callToBook: 'Call reception to book a token',
  estWait: 'Est. Wait',
  waiting: 'Waiting',
  seenToday: 'Seen Today',
  seen: 'Seen',
  yourToken: 'Your Token',
  queuePausedNow: 'Queue is paused right now',
  callReceptionForHelp: 'Call the reception for help.',
  tokenSkipped: 'Skipped — check with reception',
  metDoctor: 'You have met the doctor',
  metDoctorSub: 'Get well soon. This link has expired.',
  getWellSoon: 'Get well soon.',
  linkExpired: 'This link has expired.',
  tokenCancelled: 'This token was cancelled',
  tokenCancelledSub: 'This link has expired. Please check with reception.',
  morningShift: 'Morning Shift',
  eveningShift: 'Evening Shift',
  yourTurnNow: 'Your Turn Now',
  youAreNext: 'You Are Next',
  ahead: (n) => `${n} ahead`,
  queueLineup: 'Queue Lineup',
  serving: 'Serving',
  queueWideOpen: 'Queue is wide open',
  queueWideOpenSub: 'No patients are waiting right now. Call reception to book a token.',
  callReception: 'Call Reception',
  callReceptionHelp: 'Call reception to book token or any help',
  queueNotAvailable: 'Queue not available',
  queueNotAvailableSub: 'Please check the link or contact the clinic reception desk.',
  tryAgain: 'Try again',
  loading: 'Loading…',
};

const hi: TrackStrings = {
  chooseLanguage: 'भाषा चुनें',
  confirm: 'पुष्टि करें',
  live: 'लाइव',
  inOpd: 'OPD में हैं',
  onBreak: 'ब्रेक पर हैं',
  queuePaused: 'कतार रुकी है',
  away: 'बाहर हैं',
  out: 'उपलब्ध नहीं',
  inWard: 'वार्ड में हैं',
  wardBanner: (n) => `${n} वार्ड में हैं। कृपया प्रतीक्षा करें, आपका टोकन सुरक्षित है।`,
  breakBanner: (n) => `${n} ब्रेक पर हैं। कृपया प्रतीक्षा करें, आपका टोकन सुरक्षित है।`,
  pausedBanner: (n) => `${n} ने अभी कतार रोक दी है। कृपया प्रतीक्षा करें, आपका टोकन सुरक्षित है।`,
  awayBanner: (n) => `${n} अभी बाहर हैं। कृपया प्रतीक्षा करें, आपका टोकन सुरक्षित है।`,
  outBanner: (n) => `${n} उपलब्ध नहीं हैं। कृपया रिसेप्शन से पूछें।`,
  nowServing: 'अभी चल रहा है',
  notStarted: 'डॉक्टर ने अभी मरीज़ देखना शुरू नहीं किया है',
  notStartedSub: 'कृपया प्रतीक्षा करें। आपका टोकन सुरक्षित है, आपका नंबर यहाँ बुलाया जाएगा।',
  nextSoon: 'अगला टोकन जल्द बुलाया जाएगा',
  waitSafe: 'कृपया प्रतीक्षा करें। आपका टोकन सुरक्षित है।',
  queueOpen: 'कतार खुली है',
  clinicClosed: 'क्लिनिक बंद है',
  opensToday: (time) => `अगला खुलना: आज ${time}`,
  opensTomorrow: (time) => `अगला खुलना: कल ${time}`,
  noActiveWait: 'कोई प्रतीक्षा नहीं',
  callToBook: 'टोकन बुक करने के लिए रिसेप्शन को कॉल करें',
  estWait: 'अनुमानित प्रतीक्षा',
  waiting: 'प्रतीक्षा में',
  seenToday: 'आज देखे गए',
  seen: 'देखा गया',
  yourToken: 'आपका टोकन',
  queuePausedNow: 'कतार अभी रुकी हुई है',
  callReceptionForHelp: 'मदद के लिए रिसेप्शन को कॉल करें।',
  tokenSkipped: 'छूट गया — रिसेप्शन से पूछें',
  metDoctor: 'आप डॉक्टर से मिल चुके हैं',
  metDoctorSub: 'जल्दी ठीक हों। यह लिंक समाप्त हो गया है।',
  getWellSoon: 'जल्दी ठीक हों।',
  linkExpired: 'यह लिंक समाप्त हो गया है।',
  tokenCancelled: 'यह टोकन रद्द कर दिया गया है',
  tokenCancelledSub: 'यह लिंक समाप्त हो गया है। कृपया रिसेप्शन से पूछें।',
  morningShift: 'सुबह की शिफ्ट',
  eveningShift: 'शाम की शिफ्ट',
  yourTurnNow: 'अब आपकी बारी है',
  youAreNext: 'आप अगले हैं',
  ahead: (n) => `${n} आगे हैं`,
  queueLineup: 'कतार सूची',
  serving: 'चल रहा है',
  queueWideOpen: 'कतार खाली है',
  queueWideOpenSub: 'अभी कोई मरीज़ प्रतीक्षा में नहीं है। टोकन बुक करने के लिए रिसेप्शन को कॉल करें।',
  callReception: 'रिसेप्शन को कॉल करें',
  callReceptionHelp: 'टोकन बुक करने या किसी मदद के लिए रिसेप्शन को कॉल करें',
  queueNotAvailable: 'कतार उपलब्ध नहीं है',
  queueNotAvailableSub: 'कृपया लिंक जाँचें या क्लिनिक रिसेप्शन से संपर्क करें।',
  tryAgain: 'फिर कोशिश करें',
  loading: 'लोड हो रहा है…',
};

const kn: TrackStrings = {
  chooseLanguage: 'ಭಾಷೆ ಆಯ್ಕೆಮಾಡಿ',
  confirm: 'ಖಚಿತಪಡಿಸಿ',
  live: 'ಲೈವ್',
  inOpd: 'OPD ಯಲ್ಲಿದ್ದಾರೆ',
  onBreak: 'ವಿರಾಮದಲ್ಲಿದ್ದಾರೆ',
  queuePaused: 'ಸರತಿ ನಿಂತಿದೆ',
  away: 'ಹೊರಗಿದ್ದಾರೆ',
  out: 'ಲಭ್ಯವಿಲ್ಲ',
  inWard: 'ವಾರ್ಡ್‌ನಲ್ಲಿದ್ದಾರೆ',
  wardBanner: (n) => `${n} ವಾರ್ಡ್‌ನಲ್ಲಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಕಾಯಿರಿ, ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.`,
  breakBanner: (n) => `${n} ವಿರಾಮದಲ್ಲಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಕಾಯಿರಿ, ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.`,
  pausedBanner: (n) => `${n} ಸದ್ಯಕ್ಕೆ ಸರತಿಯನ್ನು ನಿಲ್ಲಿಸಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಕಾಯಿರಿ, ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.`,
  awayBanner: (n) => `${n} ಈಗ ಹೊರಗಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಕಾಯಿರಿ, ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.`,
  outBanner: (n) => `${n} ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ರಿಸೆಪ್ಷನ್‌ನಲ್ಲಿ ಕೇಳಿ.`,
  nowServing: 'ಈಗ ನಡೆಯುತ್ತಿದೆ',
  notStarted: 'ವೈದ್ಯರು ಇನ್ನೂ ರೋಗಿಗಳನ್ನು ನೋಡಲು ಪ್ರಾರಂಭಿಸಿಲ್ಲ',
  notStartedSub: 'ದಯವಿಟ್ಟು ಕಾಯಿರಿ. ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ, ನಿಮ್ಮ ಸಂಖ್ಯೆಯನ್ನು ಇಲ್ಲಿ ಕರೆಯಲಾಗುತ್ತದೆ.',
  nextSoon: 'ಮುಂದಿನ ಟೋಕನ್ ಶೀಘ್ರದಲ್ಲೇ ಕರೆಯಲಾಗುತ್ತದೆ',
  waitSafe: 'ದಯವಿಟ್ಟು ಕಾಯಿರಿ. ನಿಮ್ಮ ಟೋಕನ್ ಸುರಕ್ಷಿತವಾಗಿದೆ.',
  queueOpen: 'ಸರತಿ ತೆರೆದಿದೆ',
  clinicClosed: 'ಕ್ಲಿನಿಕ್ ಮುಚ್ಚಿದೆ',
  opensToday: (time) => `ಮುಂದಿನ ತೆರೆಯುವಿಕೆ: ಇಂದು ${time}`,
  opensTomorrow: (time) => `ಮುಂದಿನ ತೆರೆಯುವಿಕೆ: ನಾಳೆ ${time}`,
  noActiveWait: 'ಕಾಯುವಿಕೆ ಇಲ್ಲ',
  callToBook: 'ಟೋಕನ್ ಬುಕ್ ಮಾಡಲು ರಿಸೆಪ್ಷನ್‌ಗೆ ಕರೆ ಮಾಡಿ',
  estWait: 'ಅಂದಾಜು ಕಾಯುವಿಕೆ',
  waiting: 'ಕಾಯುತ್ತಿದ್ದಾರೆ',
  seenToday: 'ಇಂದು ನೋಡಿದವರು',
  seen: 'ನೋಡಲಾಗಿದೆ',
  yourToken: 'ನಿಮ್ಮ ಟೋಕನ್',
  queuePausedNow: 'ಸರತಿ ಈಗ ನಿಂತಿದೆ',
  callReceptionForHelp: 'ಸಹಾಯಕ್ಕಾಗಿ ರಿಸೆಪ್ಷನ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
  tokenSkipped: 'ತಪ್ಪಿಹೋಗಿದೆ — ರಿಸೆಪ್ಷನ್‌ನಲ್ಲಿ ಕೇಳಿ',
  metDoctor: 'ನೀವು ವೈದ್ಯರನ್ನು ಭೇಟಿಯಾಗಿದ್ದೀರಿ',
  metDoctorSub: 'ಬೇಗ ಗುಣಮುಖರಾಗಿ. ಈ ಲಿಂಕ್ ಅವಧಿ ಮುಗಿದಿದೆ.',
  getWellSoon: 'ಬೇಗ ಗುಣಮುಖರಾಗಿ.',
  linkExpired: 'ಈ ಲಿಂಕ್ ಅವಧಿ ಮುಗಿದಿದೆ.',
  tokenCancelled: 'ಈ ಟೋಕನ್ ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ',
  tokenCancelledSub: 'ಈ ಲಿಂಕ್ ಅವಧಿ ಮುಗಿದಿದೆ. ದಯವಿಟ್ಟು ರಿಸೆಪ್ಷನ್‌ನಲ್ಲಿ ಕೇಳಿ.',
  morningShift: 'ಬೆಳಿಗ್ಗೆ ಶಿಫ್ಟ್',
  eveningShift: 'ಸಂಜೆ ಶಿಫ್ಟ್',
  yourTurnNow: 'ಈಗ ನಿಮ್ಮ ಸರದಿ',
  youAreNext: 'ನೀವು ಮುಂದಿನವರು',
  ahead: (n) => `${n} ಜನ ಮುಂದಿದ್ದಾರೆ`,
  queueLineup: 'ಸರತಿ ಪಟ್ಟಿ',
  serving: 'ನಡೆಯುತ್ತಿದೆ',
  queueWideOpen: 'ಸರತಿ ಖಾಲಿಯಿದೆ',
  queueWideOpenSub: 'ಈಗ ಯಾವ ರೋಗಿಯೂ ಕಾಯುತ್ತಿಲ್ಲ. ಟೋಕನ್ ಬುಕ್ ಮಾಡಲು ರಿಸೆಪ್ಷನ್‌ಗೆ ಕರೆ ಮಾಡಿ.',
  callReception: 'ರಿಸೆಪ್ಷನ್‌ಗೆ ಕರೆ ಮಾಡಿ',
  callReceptionHelp: 'ಟೋಕನ್ ಬುಕ್ ಮಾಡಲು ಅಥವಾ ಸಹಾಯಕ್ಕಾಗಿ ರಿಸೆಪ್ಷನ್‌ಗೆ ಕರೆ ಮಾಡಿ',
  queueNotAvailable: 'ಸರತಿ ಲಭ್ಯವಿಲ್ಲ',
  queueNotAvailableSub: 'ದಯವಿಟ್ಟು ಲಿಂಕ್ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಕ್ಲಿನಿಕ್ ರಿಸೆಪ್ಷನ್ ಸಂಪರ್ಕಿಸಿ.',
  tryAgain: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
  loading: 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…',
};

const ur: TrackStrings = {
  chooseLanguage: 'زبان منتخب کریں',
  confirm: 'تصدیق کریں',
  live: 'لائیو',
  inOpd: 'OPD میں ہیں',
  onBreak: 'وقفے پر ہیں',
  queuePaused: 'قطار رکی ہوئی ہے',
  away: 'باہر ہیں',
  out: 'دستیاب نہیں',
  inWard: 'وارڈ میں ہیں',
  wardBanner: (n) => `${n} وارڈ میں ہیں۔ براہ کرم انتظار کریں، آپ کا ٹوکن محفوظ ہے۔`,
  breakBanner: (n) => `${n} وقفے پر ہیں۔ براہ کرم انتظار کریں، آپ کا ٹوکن محفوظ ہے۔`,
  pausedBanner: (n) => `${n} نے فی الحال قطار روک دی ہے۔ براہ کرم انتظار کریں، آپ کا ٹوکن محفوظ ہے۔`,
  awayBanner: (n) => `${n} اس وقت باہر ہیں۔ براہ کرم انتظار کریں، آپ کا ٹوکن محفوظ ہے۔`,
  outBanner: (n) => `${n} دستیاب نہیں ہیں۔ براہ کرم استقبالیہ سے پوچھیں۔`,
  nowServing: 'اب چل رہا ہے',
  notStarted: 'ڈاکٹر نے ابھی مریض دیکھنا شروع نہیں کیا',
  notStartedSub: 'براہ کرم انتظار کریں۔ آپ کا ٹوکن محفوظ ہے، آپ کا نمبر یہاں بلایا جائے گا۔',
  nextSoon: 'اگلا ٹوکن جلد بلایا جائے گا',
  waitSafe: 'براہ کرم انتظار کریں۔ آپ کا ٹوکن محفوظ ہے۔',
  queueOpen: 'قطار کھلی ہے',
  clinicClosed: 'کلینک بند ہے',
  opensToday: (time) => `اگلا کھلنا: آج ${time}`,
  opensTomorrow: (time) => `اگلا کھلنا: کل ${time}`,
  noActiveWait: 'کوئی انتظار نہیں',
  callToBook: 'ٹوکن بک کرنے کے لیے استقبالیہ کو کال کریں',
  estWait: 'متوقع انتظار',
  waiting: 'انتظار میں',
  seenToday: 'آج دیکھے گئے',
  seen: 'دیکھا گیا',
  yourToken: 'آپ کا ٹوکن',
  queuePausedNow: 'قطار اس وقت رکی ہوئی ہے',
  callReceptionForHelp: 'مدد کے لیے استقبالیہ کو کال کریں۔',
  tokenSkipped: 'چھوٹ گیا — استقبالیہ سے پوچھیں',
  metDoctor: 'آپ ڈاکٹر سے مل چکے ہیں',
  metDoctorSub: 'جلد صحت یاب ہوں۔ یہ لنک ختم ہو گیا ہے۔',
  getWellSoon: 'جلد صحت یاب ہوں۔',
  linkExpired: 'یہ لنک ختم ہو گیا ہے۔',
  tokenCancelled: 'یہ ٹوکن منسوخ کر دیا گیا ہے',
  tokenCancelledSub: 'یہ لنک ختم ہو گیا ہے۔ براہ کرم استقبالیہ سے پوچھیں۔',
  morningShift: 'صبح کی شفٹ',
  eveningShift: 'شام کی شفٹ',
  yourTurnNow: 'اب آپ کی باری ہے',
  youAreNext: 'آپ اگلے ہیں',
  ahead: (n) => `${n} آگے ہیں`,
  queueLineup: 'قطار کی فہرست',
  serving: 'چل رہا ہے',
  queueWideOpen: 'قطار خالی ہے',
  queueWideOpenSub: 'اس وقت کوئی مریض انتظار میں نہیں ہے۔ ٹوکن بک کرنے کے لیے استقبالیہ کو کال کریں۔',
  callReception: 'استقبالیہ کو کال کریں',
  callReceptionHelp: 'ٹوکن بک کرنے یا کسی مدد کے لیے استقبالیہ کو کال کریں',
  queueNotAvailable: 'قطار دستیاب نہیں ہے',
  queueNotAvailableSub: 'براہ کرم لنک چیک کریں یا کلینک استقبالیہ سے رابطہ کریں۔',
  tryAgain: 'دوبارہ کوشش کریں',
  loading: 'لوڈ ہو رہا ہے…',
};

const te: TrackStrings = {
  chooseLanguage: 'భాషను ఎంచుకోండి',
  confirm: 'నిర్ధారించండి',
  live: 'లైవ్',
  inOpd: 'OPD లో ఉన్నారు',
  onBreak: 'విరామంలో ఉన్నారు',
  queuePaused: 'క్యూ ఆగింది',
  away: 'బయట ఉన్నారు',
  out: 'అందుబాటులో లేరు',
  inWard: 'వార్డులో ఉన్నారు',
  wardBanner: (n) => `${n} వార్డులో ఉన్నారు. దయచేసి వేచి ఉండండి, మీ టోకెన్ సురక్షితం.`,
  breakBanner: (n) => `${n} విరామంలో ఉన్నారు. దయచేసి వేచి ఉండండి, మీ టోకెన్ సురక్షితం.`,
  pausedBanner: (n) => `${n} ప్రస్తుతం క్యూను ఆపారు. దయచేసి వేచి ఉండండి, మీ టోకెన్ సురక్షితం.`,
  awayBanner: (n) => `${n} ఇప్పుడు బయట ఉన్నారు. దయచేసి వేచి ఉండండి, మీ టోకెన్ సురక్షితం.`,
  outBanner: (n) => `${n} అందుబాటులో లేరు. దయచేసి రిసెప్షన్‌ను అడగండి.`,
  nowServing: 'ఇప్పుడు నడుస్తోంది',
  notStarted: 'డాక్టర్ ఇంకా రోగులను చూడటం ప్రారంభించలేదు',
  notStartedSub: 'దయచేసి వేచి ఉండండి. మీ టోకెన్ సురక్షితం, మీ నంబర్ ఇక్కడ పిలుస్తారు.',
  nextSoon: 'తదుపరి టోకెన్ త్వరలో పిలుస్తారు',
  waitSafe: 'దయచేసి వేచి ఉండండి. మీ టోకెన్ సురక్షితం.',
  queueOpen: 'క్యూ తెరిచి ఉంది',
  clinicClosed: 'క్లినిక్ మూసివేయబడింది',
  opensToday: (time) => `తదుపరి తెరవడం: ఈరోజు ${time}`,
  opensTomorrow: (time) => `తదుపరి తెరవడం: రేపు ${time}`,
  noActiveWait: 'వేచి ఉండటం లేదు',
  callToBook: 'టోకెన్ బుక్ చేయడానికి రిసెప్షన్‌కు కాల్ చేయండి',
  estWait: 'అంచనా వేచి సమయం',
  waiting: 'వేచి ఉన్నారు',
  seenToday: 'ఈరోజు చూసినవారు',
  seen: 'చూశారు',
  yourToken: 'మీ టోకెన్',
  queuePausedNow: 'క్యూ ప్రస్తుతం ఆగి ఉంది',
  callReceptionForHelp: 'సహాయం కోసం రిసెప్షన్‌కు కాల్ చేయండి.',
  tokenSkipped: 'దాటవేయబడింది — రిసెప్షన్‌ను అడగండి',
  metDoctor: 'మీరు వైద్యుడిని కలిశారు',
  metDoctorSub: 'త్వరగా కోలుకోండి. ఈ లింక్ గడువు ముగిసింది.',
  getWellSoon: 'త్వరగా కోలుకోండి.',
  linkExpired: 'ఈ లింక్ గడువు ముగిసింది.',
  tokenCancelled: 'ఈ టోకెన్ రద్దు చేయబడింది',
  tokenCancelledSub: 'ఈ లింక్ గడువు ముగిసింది. దయచేసి రిసెప్షన్‌ను అడగండి.',
  morningShift: 'ఉదయం షిఫ్ట్',
  eveningShift: 'సాయంత్రం షిఫ్ట్',
  yourTurnNow: 'ఇప్పుడు మీ వంతు',
  youAreNext: 'మీరు తదుపరివారు',
  ahead: (n) => `${n} మంది ముందున్నారు`,
  queueLineup: 'క్యూ జాబితా',
  serving: 'నడుస్తోంది',
  queueWideOpen: 'క్యూ ఖాళీగా ఉంది',
  queueWideOpenSub: 'ఇప్పుడు ఏ రోగి వేచి లేరు. టోకెన్ బుక్ చేయడానికి రిసెప్షన్‌కు కాల్ చేయండి.',
  callReception: 'రిసెప్షన్‌కు కాల్ చేయండి',
  callReceptionHelp: 'టోకెన్ బుక్ చేయడానికి లేదా సహాయం కోసం రిసెప్షన్‌కు కాల్ చేయండి',
  queueNotAvailable: 'క్యూ అందుబాటులో లేదు',
  queueNotAvailableSub: 'దయచేసి లింక్ తనిఖీ చేయండి లేదా క్లినిక్ రిసెప్షన్‌ను సంప్రదించండి.',
  tryAgain: 'మళ్లీ ప్రయత్నించండి',
  loading: 'లోడ్ అవుతోంది…',
};

const mr: TrackStrings = {
  chooseLanguage: 'भाषा निवडा',
  confirm: 'निश्चित करा',
  live: 'लाइव्ह',
  inOpd: 'OPD मध्ये आहेत',
  onBreak: 'ब्रेकवर आहेत',
  queuePaused: 'रांग थांबली आहे',
  away: 'बाहेर आहेत',
  out: 'उपलब्ध नाहीत',
  inWard: 'वॉर्डमध्ये आहेत',
  wardBanner: (n) => `${n} वॉर्डमध्ये आहेत. कृपया थांबा, तुमचा टोकन सुरक्षित आहे.`,
  breakBanner: (n) => `${n} ब्रेकवर आहेत. कृपया थांबा, तुमचा टोकन सुरक्षित आहे.`,
  pausedBanner: (n) => `${n} यांनी सध्या रांग थांबवली आहे. कृपया थांबा, तुमचा टोकन सुरक्षित आहे.`,
  awayBanner: (n) => `${n} सध्या बाहेर आहेत. कृपया थांबा, तुमचा टोकन सुरक्षित आहे.`,
  outBanner: (n) => `${n} उपलब्ध नाहीत. कृपया रिसेप्शनला विचारा.`,
  nowServing: 'आता सुरू आहे',
  notStarted: 'डॉक्टरांनी अजून रुग्ण पाहायला सुरुवात केलेली नाही',
  notStartedSub: 'कृपया थांबा. तुमचा टोकन सुरक्षित आहे, तुमचा नंबर येथे बोलावला जाईल.',
  nextSoon: 'पुढचा टोकन लवकरच बोलावला जाईल',
  waitSafe: 'कृपया थांबा. तुमचा टोकन सुरक्षित आहे.',
  queueOpen: 'रांग खुली आहे',
  clinicClosed: 'क्लिनिक बंद आहे',
  opensToday: (time) => `पुढचे उघडणे: आज ${time}`,
  opensTomorrow: (time) => `पुढचे उघडणे: उद्या ${time}`,
  noActiveWait: 'प्रतीक्षा नाही',
  callToBook: 'टोकन बुक करण्यासाठी रिसेप्शनला कॉल करा',
  estWait: 'अंदाजे प्रतीक्षा',
  waiting: 'प्रतीक्षेत',
  seenToday: 'आज पाहिलेले',
  seen: 'पाहिले',
  yourToken: 'तुमचा टोकन',
  queuePausedNow: 'रांग सध्या थांबलेली आहे',
  callReceptionForHelp: 'मदतीसाठी रिसेप्शनला कॉल करा.',
  tokenSkipped: 'वगळला गेला — रिसेप्शनला विचारा',
  metDoctor: 'तुम्ही डॉक्टरांना भेटला आहात',
  metDoctorSub: 'लवकर बरे व्हा. ही लिंक संपली आहे.',
  getWellSoon: 'लवकर बरे व्हा.',
  linkExpired: 'ही लिंक संपली आहे.',
  tokenCancelled: 'हा टोकन रद्द केला आहे',
  tokenCancelledSub: 'ही लिंक संपली आहे. कृपया रिसेप्शनला विचारा.',
  morningShift: 'सकाळची शिफ्ट',
  eveningShift: 'संध्याकाळची शिफ्ट',
  yourTurnNow: 'आता तुमची पाळी आहे',
  youAreNext: 'तुम्ही पुढचे आहात',
  ahead: (n) => `${n} पुढे आहेत`,
  queueLineup: 'रांग यादी',
  serving: 'सुरू आहे',
  queueWideOpen: 'रांग रिकामी आहे',
  queueWideOpenSub: 'सध्या कोणताही रुग्ण प्रतीक्षेत नाही. टोकन बुक करण्यासाठी रिसेप्शनला कॉल करा.',
  callReception: 'रिसेप्शनला कॉल करा',
  callReceptionHelp: 'टोकन बुक करण्यासाठी किंवा मदतीसाठी रिसेप्शनला कॉल करा',
  queueNotAvailable: 'रांग उपलब्ध नाही',
  queueNotAvailableSub: 'कृपया लिंक तपासा किंवा क्लिनिक रिसेप्शनशी संपर्क साधा.',
  tryAgain: 'पुन्हा प्रयत्न करा',
  loading: 'लोड होत आहे…',
};

export const TRACK_STRINGS: Record<TrackLang, TrackStrings> = { en, hi, kn, ur, te, mr };

export function trackActivityLabel(t: TrackStrings, state: string | null | undefined): string {
  switch (state) {
    case 'break': return t.onBreak;
    case 'paused': return t.queuePaused;
    case 'away': return t.away;
    case 'out': return t.out;
    case 'not-started': return t.notStarted;
    case 'ward': return t.inWard;
    default: return t.inOpd;
  }
}

export function trackStateBanner(
  t: TrackStrings,
  state: string | null | undefined,
  doctorName?: string | null
): string | null {
  const name = doctorName?.trim() || 'Doctor';
  switch (state) {
    case 'break': return t.breakBanner(name);
    case 'paused': return t.pausedBanner(name);
    case 'away': return t.awayBanner(name);
    case 'out': return t.outBanner(name);
    case 'not-started': return t.notStartedSub;
    case 'ward': return t.wardBanner(name);
    default: return null;
  }
}
