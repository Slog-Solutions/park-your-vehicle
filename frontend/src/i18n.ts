import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslation from './locales/en.json';
import hiTranslation from './locales/hi.json';

const getInitialLanguage = (): string => {
  try {
    const saved = localStorage.getItem('i18nextLng') || localStorage.getItem('language');
    if (saved && (saved === 'hi' || saved.startsWith('hi'))) {
      return 'hi';
    }
  } catch (e) {
    console.warn('Could not read saved language from localStorage', e);
  }
  return 'en';
  //test
};

const initialLang = getInitialLanguage();

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: enTranslation,
      },
      hi: {
        translation: hiTranslation,
      },
    },
    lng: initialLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

// Keep html lang attribute in sync
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

i18n.on('languageChanged', (lng) => {
  try {
    const normalized = lng?.startsWith('hi') ? 'hi' : 'en';
    localStorage.setItem('i18nextLng', normalized);
    localStorage.setItem('language', normalized);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = normalized;
    }
  } catch (e) {
    console.warn('Could not persist language to localStorage', e);
  }
});

export default i18n;
