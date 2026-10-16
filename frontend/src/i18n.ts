import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import enTranslation from './locales/en.json';
import hiTranslation from './locales/hi.json';

const getInitialLanguage = (): string => {
  try {
    const token = localStorage.getItem('token');
    if (!token) return 'en'; // Guests / unauthenticated users always get English

    // Check if user is a seller
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(atob(parts[1]));
        if (payload.role !== 'seller' && !payload.isSeller) {
          return 'en'; // Buyers and other non-seller roles always get English
        }
      } catch {
        return 'en';
      } //laksh
    }

    const saved = localStorage.getItem('i18nextLng') || localStorage.getItem('language');
    if (saved && (saved === 'hi' || saved.startsWith('hi-'))) {
      return 'hi';
    }
  } catch (e) {
    console.warn('Could not read saved language from localStorage', e);
  }
  return 'en';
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
    localStorage.setItem('i18nextLng', lng);
    localStorage.setItem('language', lng);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lng;
    }
  } catch (e) {
    console.warn('Could not persist language to localStorage', e);
  }
});

export default i18n;
