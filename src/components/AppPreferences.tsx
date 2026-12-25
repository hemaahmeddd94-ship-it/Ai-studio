"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type AppLanguage = "en" | "ar";
export type AppTheme = "light" | "dark";

type PreferencesContextValue = {
  language: AppLanguage;
  theme: AppTheme;
  setLanguage: (language: AppLanguage) => void;
  toggleLanguage: () => void;
  toggleTheme: () => void;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);
const listeners = new Set<() => void>();

function notifyPreferencesChanged() {
  for (const listener of listeners) {
    listener();
  }
}

function onStorageChange(event: StorageEvent) {
  if (
    event.key === "ai-studio-language" ||
    event.key === "ai-studio-theme"
  ) {
    notifyPreferencesChanged();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    window.addEventListener("storage", onStorageChange);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorageChange);
    }
  };
}

function getLanguageSnapshot(): AppLanguage {
  return window.localStorage.getItem("ai-studio-language") === "ar"
    ? "ar"
    : "en";
}

function getThemeSnapshot(): AppTheme {
  return window.localStorage.getItem("ai-studio-theme") === "dark"
    ? "dark"
    : "light";
}

export function AppPreferencesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const language = useSyncExternalStore<AppLanguage>(
    subscribe,
    getLanguageSnapshot,
    () => "en",
  );
  const theme = useSyncExternalStore<AppTheme>(
    subscribe,
    getThemeSnapshot,
    () => "light",
  );

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = language;
    root.dir = language === "ar" ? "rtl" : "ltr";
  }, [language, theme]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      language,
      theme,
      setLanguage: (nextLanguage) => {
        window.localStorage.setItem("ai-studio-language", nextLanguage);
        notifyPreferencesChanged();
      },
      toggleLanguage: () => {
        window.localStorage.setItem(
          "ai-studio-language",
          language === "en" ? "ar" : "en",
        );
        notifyPreferencesChanged();
      },
      toggleTheme: () => {
        window.localStorage.setItem(
          "ai-studio-theme",
          theme === "light" ? "dark" : "light",
        );
        notifyPreferencesChanged();
      },
    }),
    [language, theme],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function useAppPreferences() {
  const preferences = useContext(PreferencesContext);
  if (!preferences) {
    throw new Error(
      "useAppPreferences must be used inside AppPreferencesProvider.",
    );
  }
  return preferences;
}

export function PreferenceControls() {
  const { language, theme, toggleLanguage, toggleTheme } =
    useAppPreferences();

  return (
    <div
      className="preference-controls"
      role="group"
      aria-label={localized(language, "Display preferences", "تفضيلات العرض")}
    >
      <button
        aria-label={localized(
          language,
          "Switch to Arabic",
          "التبديل إلى الإنجليزية",
        )}
        className="language-toggle"
        onClick={toggleLanguage}
        type="button"
      >
        {language === "en" ? "عربي" : "EN"}
      </button>
      <button
        aria-label={
          theme === "light"
            ? localized(language, "Switch to dark theme", "التبديل إلى المظهر الداكن")
            : localized(language, "Switch to light theme", "التبديل إلى المظهر الفاتح")
        }
        className="icon-button"
        onClick={toggleTheme}
        type="button"
      >
        {theme === "light" ? "☾" : "☼"}
      </button>
    </div>
  );
}

export function SkipLink() {
  const { language } = useAppPreferences();
  return (
    <a className="skip-link" href="#main-content">
      {localized(language, "Skip to main content", "تجاوز إلى المحتوى الرئيسي")}
    </a>
  );
}

export function localized(
  language: AppLanguage,
  english: string,
  arabic: string,
) {
  return language === "ar" ? arabic : english;
}
