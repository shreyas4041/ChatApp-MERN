import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SUPPORTED_LANGUAGES, TRANSLATIONS } from "./translations";

const STORAGE_KEY = "orbit_lang";
const DEFAULT_LANG = "en";

const I18nContext = createContext({
  lang: DEFAULT_LANG,
  setLang: () => {},
  t: (key, fallback) => fallback || key,
});

export const I18nProvider = ({ children }) => {
  const [lang, setLangState] = useState(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    return TRANSLATIONS[saved] ? saved : DEFAULT_LANG;
  });

  const setLang = useCallback((next) => {
    const valid = TRANSLATIONS[next] ? next : DEFAULT_LANG;
    setLangState(valid);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, valid);
      document.documentElement.lang = valid;
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const t = useCallback(
    (key, fallback) => TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS[DEFAULT_LANG]?.[key] ?? fallback ?? key,
    [lang],
  );

  return (
    <I18nContext.Provider value={{ lang, setLang, t, languages: SUPPORTED_LANGUAGES }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useTranslation = () => useContext(I18nContext);
export { SUPPORTED_LANGUAGES, TRANSLATIONS };
