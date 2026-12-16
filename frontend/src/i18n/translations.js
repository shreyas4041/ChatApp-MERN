import chatStrings from "./strings/chat";
import featureStrings from "./strings/features";
import sidebarStrings from "./strings/sidebar";
import messageStrings from "./strings/messages";
import callStrings from "./strings/calls";
import meetingStrings from "./strings/meetings";
import pageStrings from "./strings/pages";

export const SUPPORTED_LANGUAGES = [
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { code: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી" },
];

const BASE = {
  en: {
    "nav.chats": "Chats",
    "nav.calls": "Calls",
    "nav.meet": "Meet",
    "nav.people": "People",
    "nav.alerts": "Alerts",
    "nav.settings": "Settings",
    "nav.admin": "Admin",
    "nav.logout": "Log out",
    "nav.me": "Me",
    "auth.welcomeBack": "Welcome back",
    "auth.loginSubtitle": "Log in with your email or mobile number.",
    "auth.signupSubtitle": "Create your account in less than a minute.",
    "auth.login": "Log in",
    "auth.signup": "Sign up",
    "auth.forgotPassword": "Forgot password?",
    "auth.resetPassword": "Reset password",
    "settings.title": "Settings",
    "settings.subtitle": "Your account, look and logged-in devices.",
    "settings.language": "Language",
    "settings.languageHint": "Choose the display language for Vynora.",
    "pwa.install": "Install app",
    "pwa.offline": "You are offline. Cached chats remain viewable; messages will resume when reconnected.",
    "chat.searchPlaceholder": "Search chats & messages",
    "chat.all": "All",
    "chat.work": "Work",
    "chat.news": "News",
    "chat.friends": "Friends",
    "chat.archived": "Archived",
  },
  hi: {
    "nav.chats": "चैट",
    "nav.calls": "कॉल",
    "nav.meet": "मीटिंग",
    "nav.people": "संपर्क",
    "nav.alerts": "सूचनाएं",
    "nav.settings": "सेटिंग्स",
    "nav.admin": "एडमिन",
    "nav.logout": "लॉग आउट",
    "nav.me": "मैं",
    "auth.welcomeBack": "वापसी पर स्वागत है",
    "auth.loginSubtitle": "अपने ईमेल या मोबाइल नंबर से लॉग इन करें।",
    "auth.signupSubtitle": "एक मिनट से भी कम समय में खाता बनाएं।",
    "auth.login": "लॉग इन",
    "auth.signup": "साइन अप",
    "auth.forgotPassword": "पासवर्ड भूल गए?",
    "auth.resetPassword": "पासवर्ड रीसेट करें",
    "settings.title": "सेटिंग्स",
    "settings.subtitle": "आपका खाता, थीम और लॉग-इन डिवाइस।",
    "settings.language": "भाषा",
    "settings.languageHint": "विनोरा के लिए अपनी पसंदीदा भाषा चुनें।",
    "pwa.install": "ऐप इंस्टॉल करें",
    "pwa.offline": "आप ऑफ़लाइन हैं। सहेजी गई चैट दिखाई दे रही हैं; नेटवर्क आने पर संदेश भेजना फिर शुरू होगा।",
    "chat.searchPlaceholder": "चैट और संदेश खोजें",
    "chat.all": "सभी",
    "chat.work": "कार्य",
    "chat.news": "समाचार",
    "chat.friends": "मित्र",
    "chat.archived": "संग्रहीत",
  },
  gu: {
    "nav.chats": "ચેટ્સ",
    "nav.calls": "કૉલ્સ",
    "nav.meet": "મીટિંગ",
    "nav.people": "લોકો",
    "nav.alerts": "સૂચનાઓ",
    "nav.settings": "સેટિંગ્સ",
    "nav.admin": "એડમિન",
    "nav.logout": "લૉગ આઉટ",
    "nav.me": "હું",
    "auth.welcomeBack": "ફરી સ્વાગત છે",
    "auth.loginSubtitle": "તમારા ઈમેઈલ અથવા મોબાઈલ નંબરથી લૉગ ઇન કરો.",
    "auth.signupSubtitle": "એક મિનિટ કરતાં ઓછા સમયમાં ખાતું બનાવો.",
    "auth.login": "લૉગ ઇન",
    "auth.signup": "સાઇન અપ",
    "auth.forgotPassword": "પાસવર્ડ ભૂલી ગયા?",
    "auth.resetPassword": "પાસવર્ડ રીસેટ કરો",
    "settings.title": "સેટિંગ્સ",
    "settings.subtitle": "તમારું ખાતું, થીમ અને લૉગ-ઇન ઉપકરણો.",
    "settings.language": "ભાષા",
    "settings.languageHint": "વિનોરા માટે તમારી પસંદગીની ભાષા પસંદ કરો.",
    "pwa.install": "એપ ઇન્સ્ટોલ કરો",
    "pwa.offline": "તમે ઑફલાઇન છો. સેવ કરેલી ચેટ્સ દેખાય છે; ઇન્ટરનેટ પાછું આવતાં સંદેશા ફરી ચાલુ થશે.",
    "chat.searchPlaceholder": "ચેટ્સ અને સંદેશા શોધો",
    "chat.all": "બધા",
    "chat.work": "કામ",
    "chat.news": "સમાચાર",
    "chat.friends": "મિત્રો",
    "chat.archived": "આર્કાઇવ",
  },
};

// Newer strings are kept per area as `key: [english, hindi, gujarati]`, so a
// missing language is easy to spot.
const AREAS = [
  chatStrings,
  featureStrings,
  sidebarStrings,
  messageStrings,
  callStrings,
  meetingStrings,
  pageStrings,
];

const fromAreas = (index) =>
  Object.fromEntries(
    AREAS.flatMap((area) => Object.entries(area).map(([key, values]) => [key, values[index]])),
  );

export const TRANSLATIONS = {
  en: { ...BASE.en, ...fromAreas(0) },
  hi: { ...BASE.hi, ...fromAreas(1) },
  gu: { ...BASE.gu, ...fromAreas(2) },
};
