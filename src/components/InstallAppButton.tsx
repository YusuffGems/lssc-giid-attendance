import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function detectIsIos(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isAppleMobile = /iphone|ipad|ipod/.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isAppleMobile || isIpadOs;
}

function detectIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export const InstallAppButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(detectIsStandalone);
  const [isIos] = useState<boolean>(detectIsIos);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setPromptEvent(null);
      setShowGuide(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isStandalone) return null;

  const handleClick = async () => {
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setPromptEvent(null);
      }
      return;
    }
    // iOS Safari, iPadOS, Firefox, or browsers without beforeinstallprompt: open step-by-step guide
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-sm transition-colors ${
          compact ? 'px-3 py-1.5 text-xs' : 'w-full px-3 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-slate-900 rounded-t-3xl sm:rounded-2xl p-5 w-full max-w-sm shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-700" />
                <h3 className="text-base font-extrabold">Install as Local App</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500"
                aria-label="Close install guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIos ? (
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold flex items-center justify-center shrink-0">1</span>
                  <span>
                    Tap the <strong>Share</strong> icon{' '}
                    <Share className="inline w-4 h-4 text-blue-600 align-text-bottom" /> at the bottom or top of <strong>Safari</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold flex items-center justify-center shrink-0">2</span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>{' '}
                    <PlusSquare className="inline w-4 h-4 text-slate-700 align-text-bottom" />.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold flex items-center justify-center shrink-0">3</span>
                  <span>Tap <strong>Add</strong> in the top-right corner to install the app icon on your iPhone / iPad.</span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-sm text-slate-700">
                <p><strong>Android (Chrome):</strong> Tap the <strong>⋮ Menu</strong> → <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
                <p><strong>Windows / Mac (Chrome / Edge):</strong> Click the <strong>Install icon</strong> in the right side of the browser address bar.</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
