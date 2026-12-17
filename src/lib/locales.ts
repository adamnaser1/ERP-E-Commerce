export interface LocaleMeta {
  code: string;
  name: string;
  nativeName: string;
  short: string;
  flag: string;
  dir: "ltr" | "rtl";
}

export const SUPPORTED_LOCALES: Record<string, LocaleMeta> = {
  fr: {
    code: "fr",
    name: "Français",
    nativeName: "Français",
    short: "FR",
    flag: "🇫🇷",
    dir: "ltr",
  },
  ar: {
    code: "ar",
    name: "Arabe",
    nativeName: "العربية",
    short: "عربي",
    flag: "🇹🇳",
    dir: "rtl",
  },
  en: {
    code: "en",
    name: "Anglais",
    nativeName: "English",
    short: "EN",
    flag: "🇬🇧",
    dir: "ltr",
  },
};

export function getLocaleMeta(code: string): LocaleMeta {
  return (
    SUPPORTED_LOCALES[code] || {
      code,
      name: code.toUpperCase(),
      nativeName: code.toUpperCase(),
      short: code.toUpperCase(),
      flag: "🌐",
      dir: "ltr",
    }
  );
}

