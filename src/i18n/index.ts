import { ru } from "./ru";
import { useSettings, settingsNow } from "../settings/store";
import type { Language } from "../ipc/settings";
import { fr } from "./fr";
import { en } from "./en";

export type Messages = typeof fr;
export type Lang = "fr" | "en" | "ru";

export function resolveLang(setting: Language, system = navigator.language): Lang {
  if (setting !== "system") return setting;
  if (/^ru(?:-|$)/i.test(system)) return "ru";
  return system.toLowerCase().startsWith("fr") ? "fr" : "en";
}

const DICTIONARIES: Record<Lang, Messages> = { fr, en, ru };

/** The texts in the current language, re-rendering when it changes. */
export function useT(): Messages {
  return DICTIONARIES[resolveLang(useSettings().general.language)];
}

/** The texts now, outside React. */
export function tNow(): Messages {
  return DICTIONARIES[resolveLang(settingsNow().general.language)];
}

/** "fr-FR" or "en-GB": for dates, numbers and sorting. */
export function localeOf(lang: Lang): string {
  return lang === "ru" ? "ru-RU" : lang === "fr" ? "fr-FR" : "en-GB";
}

export function useLang(): Lang {
  return resolveLang(useSettings().general.language);
}
