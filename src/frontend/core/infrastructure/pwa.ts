interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'hj_pwa_install_dismissed';
const BANNER_ID = 'hj-pwa-install-banner';

declare global {
  interface Window {
    __hjPwaInit?: boolean;
    __hjInstallPwa?: () => Promise<boolean>;
  }
}

function isStandaloneMode(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function removeInstallBanner(): void {
  document.getElementById(BANNER_ID)?.remove();
}

function renderInstallBanner(triggerInstall: () => Promise<boolean>): void {
  if (document.getElementById(BANNER_ID)) return;
  if (isStandaloneMode()) return;
  try {
    if (sessionStorage.getItem(DISMISS_KEY) === '1') return;
  } catch { }

  const wrap = document.createElement('aside');
  wrap.id = BANNER_ID;
  wrap.setAttribute('aria-label', 'Instalar aplicación de escritorio');
  wrap.style.cssText = [
    'position:fixed',
    'right:16px',
    'bottom:16px',
    'z-index:9999',
    'display:flex',
    'align-items:center',
    'gap:10px',
    'max-width:340px',
    'padding:10px 12px',
    'border-radius:12px',
    'background:#221e1e',
    'border:1px solid rgba(253,184,19,0.45)',
    'box-shadow:0 12px 28px rgba(0,0,0,0.55)',
    'color:#ede0df',
    'font-family:Inter,system-ui,sans-serif',
  ].join(';');

  const img = document.createElement('img');
  img.src = '/assets/icons/icon-192.png';
  img.alt = 'H&J Motors';
  img.width = 36;
  img.height = 36;
  img.style.cssText = 'width:36px;height:36px;border-radius:8px;object-fit:contain;flex-shrink:0;';

  const textBox = document.createElement('div');
  textBox.style.cssText = 'flex:1;min-width:0;';

  const title = document.createElement('div');
  title.textContent = 'Instalar App H&J Motors';
  title.style.cssText = 'font-size:13px;font-weight:700;color:#ffffff;line-height:1.2;';

  const sub = document.createElement('div');
  sub.textContent = 'Ábrela directo desde tu escritorio';
  sub.style.cssText = 'font-size:11px;color:#d7c1c0;line-height:1.25;margin-top:2px;';

  textBox.append(title, sub);

  const installBtn = document.createElement('button');
  installBtn.type = 'button';
  installBtn.textContent = 'Instalar';
  installBtn.style.cssText = [
    'padding:7px 12px',
    'border-radius:8px',
    'border:0',
    'background:#d31010',
    'color:#ffffff',
    'font-size:12px',
    'font-weight:700',
    'cursor:pointer',
    'white-space:nowrap',
  ].join(';');
  installBtn.addEventListener('click', () => {
    void triggerInstall();
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Cerrar sugerencia de instalación');
  closeBtn.textContent = '×';
  closeBtn.style.cssText = [
    'width:24px',
    'height:24px',
    'border-radius:6px',
    'border:0',
    'background:transparent',
    'color:#ae8882',
    'font-size:18px',
    'line-height:1',
    'cursor:pointer',
    'padding:0',
    'flex-shrink:0',
  ].join(';');
  closeBtn.addEventListener('click', () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch { }
    removeInstallBanner();
  });

  wrap.append(img, textBox, installBtn, closeBtn);
  document.body?.appendChild(wrap);
}

/**
 * Registers the root Service Worker and handles desktop Chrome install prompts cleanly.
 */
export function initPwa(): void {
  if (typeof window === 'undefined' || window.__hjPwaInit) return;
  window.__hjPwaInit = true;

  if (window.isSecureContext && 'serviceWorker' in navigator) {
    const registerSw = () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
        console.warn('[H&J PWA] No se pudo registrar el Service Worker:', err);
      });
    };
    if (document.readyState === 'complete') registerSw();
    else window.addEventListener('load', registerSw, { once: true });
  }

  let deferredPrompt: BeforeInstallPromptEvent | null = null;

  const triggerInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    removeInstallBanner();
    return outcome === 'accepted';
  };

  window.__hjInstallPwa = triggerInstall;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    const mountBanner = () => renderInstallBanner(triggerInstall);
    if (document.body) mountBanner();
    else document.addEventListener('DOMContentLoaded', mountBanner, { once: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    removeInstallBanner();
  });
}
