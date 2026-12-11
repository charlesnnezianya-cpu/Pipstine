import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ADSENSE_CONFIG } from './config/adsense.ts';
import {
  applyBackgroundThemeToDocument,
  loadSavedBackgroundColor,
} from './utils/colorTheme.ts';
import { initGoogleConsentMode } from './utils/consent.ts';

applyBackgroundThemeToDocument(loadSavedBackgroundColor());
initGoogleConsentMode();

if (
  typeof document !== 'undefined' &&
  ADSENSE_CONFIG.canInjectVerificationTag &&
  ADSENSE_CONFIG.clientId
) {
  if (!document.querySelector('meta[name="google-adsense-account"]')) {
    const meta = document.createElement('meta');
    meta.name = 'google-adsense-account';
    meta.content = ADSENSE_CONFIG.clientId;
    document.head.appendChild(meta);
  }
  const existingScript = document.querySelector(
    'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
  );
  if (!existingScript) {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.pipstineAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      ADSENSE_CONFIG.clientId
    )}`;
    script.onerror = () => {
      // Fail silently if network/ad-blocker blocks Google AdSense script
    };
    document.head.appendChild(script);
  }
}

createRoot(document.getElementById('root')!).render(<App />);

