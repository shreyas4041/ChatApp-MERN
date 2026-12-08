const LANG_NAMES = {
  en: "English",
  hi: "Hindi",
  gu: "Gujarati",
  es: "Spanish",
  fr: "French",
};

const OFFLINE_PHRASES = {
  hi: {
    hello: "नमस्ते",
    hi: "नमस्ते",
    thanks: "धन्यवाद",
    "thank you": "धन्यवाद",
    "good morning": "सुप्रभात",
    "good night": "शुभ रात्रि",
    yes: "हाँ",
    no: "नहीं",
    ok: "ठीक है",
  },
  gu: {
    hello: "નમસ્તે",
    hi: "નમસ્તે",
    thanks: "આભાર",
    "thank you": "આભાર",
    "good morning": "સુપ્રભાત",
    "good night": "શુભ રાત્રિ",
    yes: "હા",
    no: "ના",
    ok: "બરાબર",
  },
};

/**
 * Translates message text via LIBRETRANSLATE_URL (if set), or falls back to
 * an offline common-phrase / labeled fallback so the feature works everywhere.
 */
const translateText = async (text, targetLang = "en") => {
  const clean = typeof text === "string" ? text.trim() : "";
  const lang = LANG_NAMES[targetLang] ? targetLang : "en";
  if (!clean) {
    return { translatedText: "", targetLang: lang, provider: "none" };
  }

  const endpoint = process.env.LIBRETRANSLATE_URL;
  if (endpoint) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`${endpoint.replace(/\/+$/, "")}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: clean, source: "auto", target: lang, format: "text" }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.translatedText) {
          return {
            translatedText: data.translatedText,
            targetLang: lang,
            provider: "libretranslate",
          };
        }
      }
    } catch {
      /* fall back cleanly if external translator is unreachable */
    }
  }

  const lower = clean.toLowerCase();
  const dictMatch = OFFLINE_PHRASES[lang]?.[lower];
  if (dictMatch) {
    return { translatedText: dictMatch, targetLang: lang, provider: "offline-dict" };
  }

  return {
    translatedText: `[${LANG_NAMES[lang]}] ${clean}`,
    targetLang: lang,
    provider: "offline-fallback",
  };
};

module.exports = { translateText, LANG_NAMES };
