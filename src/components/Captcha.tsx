import { useCallback, useEffect, useRef, useState } from 'react';

/** Cloudflare Turnstile site key (public by design). Empty: CAPTCHA is off, so no widget and no token (local dev, offline). */
export const CAPTCHA_SITE_KEY = ((import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? '').trim();
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type Turnstile = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (widgetId: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')));
    s.onerror = () => {
      loading = null; // allow a retry on the next widget
      reject(new Error('Turnstile did not load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

function TurnstileBox({ onToken }: { onToken: (token: string | undefined) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let widget: string | null = null;
    loadTurnstile().then(
      (t) => {
        if (!live || !box.current) return;
        widget = t.render(box.current, {
          sitekey: CAPTCHA_SITE_KEY,
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(undefined),
          'error-callback': () => {
            onToken(undefined);
            setFailed(true);
          },
        });
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      if (widget) window.turnstile?.remove(widget);
    };
  }, [onToken]);
  return (
    <div>
      <div ref={box} />
      {failed && <p className="mt-1 text-xs text-error">The security check didn't load. Refresh the page and try again.</p>}
    </div>
  );
}

/**
 * A one-use CAPTCHA token for the next GoTrue request (sign-up, sign-in, re-authentication, reset, resend). `ready` is
 * true when CAPTCHA is off or a token is waiting. GoTrue accepts each token once, so call `reset()` after every request:
 * it remounts the widget, which issues a fresh token.
 */
export function useCaptcha() {
  const [token, setToken] = useState<string>();
  const [round, setRound] = useState(0);
  const reset = useCallback(() => {
    setToken(undefined);
    setRound((r) => r + 1);
  }, []);
  const widget = CAPTCHA_SITE_KEY ? <TurnstileBox key={round} onToken={setToken} /> : null;
  return { token, ready: !CAPTCHA_SITE_KEY || token !== undefined, reset, widget };
}

export const CAPTCHA_PENDING = 'Complete the security check first.';
