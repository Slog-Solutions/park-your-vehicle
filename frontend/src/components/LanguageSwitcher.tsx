import React, { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Globe, Check, ChevronDown } from "lucide-react";

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export default function LanguageSwitcher({ compact = false, className = "" }: LanguageSwitcherProps) {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentLang = (i18n.resolvedLanguage || i18n.language || "en").startsWith("hi") ? "hi" : "en";

  const languages = [
    { code: "en", name: "English", nativeName: "English", flag: "🇬🇧" },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", flag: "🇮🇳" },
  ];

  const handleLanguageChange = (langCode: string) => {
    i18n.changeLanguage(langCode);
    try {
      localStorage.setItem("i18nextLng", langCode);
      localStorage.setItem("language", langCode);
      if (typeof document !== "undefined") {
        document.documentElement.lang = langCode;
      }
    } catch (e) {
      console.warn("Could not persist language to localStorage", e);
    }
    setIsOpen(false);
  };

  // Close dropdown on outside click or escape key
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent | TouchEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const activeLangObj = languages.find((l) => l.code === currentLang) || languages[0];

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        id="language-switcher-btn"
        data-testid="language-switcher-btn"
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={t("language.selectLanguage") || "Language"}
        className={`flex items-center gap-1.5 transition-all duration-200 focus:outline-none cursor-pointer ${
          compact
            ? "px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold shadow-xs backdrop-blur-sm"
            : "px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 hover:text-slate-900 dark:hover:text-white text-xs font-bold shadow-xs backdrop-blur-sm"
        }`}
      >
        <Globe className="h-3.5 w-3.5 text-rose-600 shrink-0 pointer-events-none" />
        <span className="text-sm leading-none pointer-events-none">{activeLangObj.flag}</span>
        <span className="font-extrabold tracking-tight pointer-events-none">
          {activeLangObj.nativeName}
        </span>
        <ChevronDown
          className={`h-3 w-3 text-slate-400 transition-transform duration-200 pointer-events-none ${
            isOpen ? "rotate-180 text-rose-600" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          id="language-dropdown-menu"
          data-testid="language-dropdown-menu"
          className="absolute right-0 mt-1.5 w-36 rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-slate-100 dark:border-slate-700 py-1.5 z-[100] animate-in fade-in zoom-in-95 duration-150"
          role="menu"
        >
          <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800 mb-1">
            {t("language.selectLanguage") || "Language"}
          </div>
          {languages.map((lang) => {
            const isSelected = currentLang === lang.code;
            return (
              <button
                key={lang.code}
                id={`lang-option-${lang.code}`}
                data-testid={`lang-option-${lang.code}`}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
                role="menuitem"
              >
                <div className="flex items-center gap-2 pointer-events-none">
                  <span className="text-base leading-none">{lang.flag}</span>
                  <span>{lang.nativeName}</span>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 text-rose-600 pointer-events-none" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
