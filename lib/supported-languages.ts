export type SupportedLanguage = {
  code: string;
  name: string;
  native: string;
  speech_code: string;
};

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: "english", name: "English", native: "English", speech_code: "en-US" },
  { code: "hindi", name: "Hindi", native: "हिन्दी", speech_code: "hi-IN" },
  { code: "bengali", name: "Bengali", native: "বাংলা", speech_code: "bn-IN" },
  { code: "tamil", name: "Tamil", native: "தமிழ்", speech_code: "ta-IN" },
  { code: "telugu", name: "Telugu", native: "తెలుగు", speech_code: "te-IN" },
  { code: "marathi", name: "Marathi", native: "मराठी", speech_code: "mr-IN" },
  { code: "gujarati", name: "Gujarati", native: "ગુજરાતી", speech_code: "gu-IN" },
  { code: "kannada", name: "Kannada", native: "ಕನ್ನಡ", speech_code: "kn-IN" },
  { code: "malayalam", name: "Malayalam", native: "മലയാളം", speech_code: "ml-IN" },
  { code: "punjabi", name: "Punjabi", native: "ਪੰਜਾਬੀ", speech_code: "pa-IN" },
];
