import React, { createContext, useState, useEffect, useContext, ReactNode, useMemo, useCallback } from 'react';

// We will fetch the JSON files instead of importing them to avoid module resolution issues.

interface LanguageContextType {
  language: string;
  availableLanguages: string[];
  setLanguage: (language: string) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [translations, setTranslations] = useState<Record<string, any> | null>(null);
  
  const [language, setLanguage] = useState<string>(() => {
    try {
        const savedLanguage = localStorage.getItem('language');
        if (savedLanguage && ['en', 'ru'].includes(savedLanguage)) {
          return savedLanguage;
        }
        const browserLanguage = navigator.language.split(/[-_]/)[0];
        return ['en', 'ru'].includes(browserLanguage) ? browserLanguage : 'en';
    } catch (error) {
        console.warn('Could not access localStorage. Defaulting to English.');
        return 'en';
    }
  });

  useEffect(() => {
    const fetchTranslations = async () => {
      try {
        // Fetch files using paths relative to the root index.html
        const [enResponse, ruResponse] = await Promise.all([
          fetch('./locales/en.json'),
          fetch('./locales/ru.json')
        ]);

        if (!enResponse.ok || !ruResponse.ok) {
            throw new Error(`Failed to fetch translation files: ${enResponse.statusText}, ${ruResponse.statusText}`);
        }

        const enData = await enResponse.json();
        const ruData = await ruResponse.json();
        
        setTranslations({ en: enData, ru: ruData });
      } catch (error) {
        console.error("Error loading translation files:", error);
        // Fallback to empty objects to prevent the app from crashing
        setTranslations({ en: {}, ru: {} });
      }
    };
    
    fetchTranslations();
  }, []);

  useEffect(() => {
    try {
        localStorage.setItem('language', language);
    } catch (error) {
        console.warn('Could not access localStorage to save language preference.');
    }
  }, [language]);

  const t = useCallback((key: string, params?: Record<string, string | number>): string => {
    if (!translations) {
        return key; // Return key as a fallback while loading
    }

    const keys = key.split('.');
    let result = translations[language] || translations['en'];
    
    for (const k of keys) {
      if (result && typeof result === 'object' && k in result) {
        result = result[k];
      } else {
        // Fallback to English if key not found in current language
        let fallbackResult = translations['en'];
        if (!fallbackResult) return key;

        for (const fk of keys) {
            if (fallbackResult && typeof fallbackResult === 'object' && fk in fallbackResult) {
                fallbackResult = fallbackResult[fk];
            } else {
                return key; // Key not found in English either
            }
        }
        result = fallbackResult;
        break;
      }
    }

    let translatedString = typeof result === 'string' ? result : key;
    
    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        translatedString = translatedString.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramValue));
      });
    }

    return translatedString;
  }, [language, translations]);
  
  const availableLanguages = useMemo(() => (translations ? Object.keys(translations) : []), [translations]);
  
  const value = useMemo(() => ({
    language,
    setLanguage,
    t,
    availableLanguages
  }), [language, t, availableLanguages, setLanguage]);

  if (!translations) {
      // Render nothing or a loading spinner while translations are loading to prevent errors
      return null;
  }

  return React.createElement(LanguageContext.Provider, { value }, children);
};

export const useTranslation = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return context;
};