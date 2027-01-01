import { useState } from 'react';
import { CAPTCHA_PENDING, useCaptcha } from '../components/Captcha';
import type { Msg } from '../components/ui';
import { errorMessage } from '../services/supabase';

/** State of an account form: `submit` runs one request with the CAPTCHA token and shows why it failed. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const captcha = useCaptcha();
  const submit = async (send: (token?: string) => Promise<void>) => {
    if (!captcha.ready) return setMsg({ text: CAPTCHA_PENDING, tone: 'warn' });
    setBusy(true);
    setMsg(null);
    try {
      await send(captcha.token);
    } catch (e) {
      setMsg({ text: errorMessage(e), tone: 'warn' });
    } finally {
      captcha.reset(); // tokens are single-use
      setBusy(false);
    }
  };
  return { busy, msg, setMsg, captcha, submit };
}
