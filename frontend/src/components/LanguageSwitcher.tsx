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

  const currentLang = i18n.language?.startsWith("hi") ? "hi" : "en";

  const languages = [
    { code: "en", name: "English", nativeName: "English", flag: "🇬🇧" },
    { code: "hi", name: "Hindi", nativeName: "हिन्दी", flag: "🇮🇳" },
  ];

  const handleLanguageChange = (langCode: string) => {
    i18n.changeLanguage(langCode);
    setIsOpen(false);
  };

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const activeLangObj = languages.find((l) => l.code === currentLang) || languages[0];

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={t("language.selectLanguage")}
        className={`flex items-center gap-1.5 transition-all duration-200 focus:outline-none ${
          compact
            ? "px-2.5 py-1.5 rounded-xl border border-slate-200/90 bg-white/90 hover:bg-slate-50 text-slate-800 text-xs font-bold shadow-xs backdrop-blur-sm"
            : "px-3 py-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 hover:bg-slate-100 text-slate-700 hover:text-slate-900 text-xs font-bold shadow-xs backdrop-blur-sm"
        }`}
      >
        <Globe className="h-3.5 w-3.5 text-rose-600" />
        <span className="text-sm leading-none">{activeLangObj.flag}</span>
        <span className="font-extrabold tracking-tight">
          {compact ? activeLangObj.nativeName : activeLangObj.nativeName}
        </span>
        <ChevronDown
          className={`h-3 w-3 text-slate-400 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-rose-600" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          className="absolute right-0 mt-1.5 w-36 rounded-2xl bg-white shadow-xl border border-slate-100 py-1.5 z-[100] animate-in fade-in zoom-in-95 duration-150"
          role="menu"
        >
          <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1">
            {t("language.selectLanguage")}
          </div>
          {languages.map((lang) => {
            const isSelected = currentLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-bold transition-colors ${
                  isSelected
                    ? "bg-rose-50 text-rose-600"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                }`}
                role="menuitem"
              >
                <div className="flex items-center gap-2">
                  <span className="text-base leading-none">{lang.flag}</span>
                  <span>{lang.nativeName}</span>
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 text-rose-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
