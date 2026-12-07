// The ten languages of the project: code, English name, own script name, Tesseract code, and the best external grammar helpers (from the FIXING GRammer of SIL list).
export const LANGUAGES = [
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', ocr: 'kan', rtl: false },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', ocr: 'tam', rtl: false },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', ocr: 'tel', rtl: false },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', ocr: 'mal', rtl: false },
  { code: 'ur', name: 'Urdu', native: 'اردو', ocr: 'urd', rtl: true },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', ocr: 'hin', rtl: false },
  { code: 'mr', name: 'Marathi', native: 'मराठी', ocr: 'mar', rtl: false },
  { code: 'en', name: 'English', native: 'English', ocr: 'eng', rtl: false },
  { code: 'es', name: 'Spanish', native: 'Español', ocr: 'spa', rtl: false },
  { code: 'fr', name: 'French', native: 'Français', ocr: 'fra', rtl: false }
];

export const byCode = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];

// Online tools with no public API: they open in their own tab; the text is copied first. (Source: the user's list "FIXING GRammer of SIL".)
const T = {
  sariya: { name: 'Sariya', url: 'https://sariya.app', note: 'Free grammar and spelling check, no sign-up; also transliteration' },
  kuraly: { name: 'Kuraly', url: 'https://kuraly.in', note: 'Paid upgrade: grammar, editing and translation for 11 Indian languages' },
  correctnow: { name: 'CorrectNow', url: 'https://correctnow.app', note: 'Mixed-language text, 150 languages, detects the language per sentence' },
  rephrasely: { name: 'Rephrasely', url: 'https://rephrasely.com', note: 'Grammar checker for Kannada, Telugu, Urdu' },
  languagetool: { name: 'LanguageTool', url: 'https://languagetool.org', note: 'Best free checker for Spanish and French; Edge extension works in any text box' },
  scribens: { name: 'Scribens', url: 'https://www.scribens.com', note: '100% free, French and English' },
  gomalayalam: { name: 'GoMalayalam', url: 'https://gomalayalam.in', note: '20 Pro suggestions a day free' },
  nativewriter: { name: 'NativeWriter', url: 'https://nativewriter.in', note: 'Tamil writing help' }
};

export const HELPERS = {
  kn: [T.sariya, T.rephrasely, T.correctnow],
  ta: [T.sariya, T.nativewriter, T.correctnow],
  te: [T.sariya, T.rephrasely, T.correctnow],
  ml: [T.gomalayalam, T.sariya, T.correctnow],
  ur: [T.correctnow, T.rephrasely],
  hi: [T.sariya, T.languagetool, T.correctnow],
  mr: [T.sariya, T.correctnow],
  en: [T.languagetool, T.scribens],
  es: [T.languagetool, T.correctnow],
  fr: [T.languagetool, T.scribens, T.correctnow]
};
export const PAID = [T.kuraly];
