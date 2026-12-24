import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { CustomText } from '../components/CustomText';
import { LanguagePicker, ModeBar, type BarMode } from '../components/ModeBar';
import { TypingTest } from '../components/TypingTest';
import { onRankedBoard } from '../domain/leaderboard';
import type { WordSource } from '../hooks/useTypingTest';
import { saveResult } from '../services/results';
import { issueChallenge } from '../services/cloud';
import { isSupabaseConfigured } from '../services/supabase';
import { hadAccountHere, useAuth } from '../state/auth';
import { useSettings } from '../state/store';

const GuestSpotlight = lazy(() => import('../components/GuestSpotlight'));

export function TestPage() {
  const settings = useSettings();
  const [mode, setMode] = useState<BarMode>(settings.defaultMode);
  // custom: the passage picked in <CustomText>; null shows the picker. customRun restarts the test for each pick.
  const [customWords, setCustomWords] = useState<string[] | null>(null);
  const [customRun, setCustomRun] = useState(0);
  // zen has no length; 1 keeps it inside the stored mode2 range (1..2000)
  const mode2 = mode === 'time' ? settings.timeDuration : mode === 'words' ? settings.wordCount : mode === 'custom' ? (customWords?.length ?? 1) : 1;
  const options = useMemo(
    () => ({ language: settings.language, difficulty: settings.difficulty, punctuation: settings.punctuation, numbers: settings.numbers }),
    [settings.language, settings.difficulty, settings.punctuation, settings.numbers],
  );
  const auth = useAuth();
  const signedIn = auth.user !== null;
  // FT-01: only the standard English board configuration can rank, and only with a server-issued passage
  const ranked = signedIn && onRankedBoard({ mode, mode2, ...options });
  // Guests get an invitation to sign up after each valid test; anyone who has been signed in on this browser never does.
  const invite = isSupabaseConfigured && auth.ready && !signedIn && !hadAccountHere();
  const source = useMemo<WordSource>(
    () =>
      mode === 'zen'
        ? { kind: 'zen' }
        : mode === 'custom'
          ? { kind: 'fixed', words: customWords ?? [] }
          : {
              kind: 'generated',
              options,
              limit: mode === 'time' ? { kind: 'time', seconds: mode2 } : { kind: 'words' },
              count: mode2,
              challenge: ranked ? () => issueChallenge(mode, mode2).catch(() => null) : undefined,
            },
    [options, mode, mode2, ranked, customWords],
  );
  const key = `${mode}-${mode2}-${options.language}-${options.difficulty}-${options.punctuation}-${options.numbers}-${ranked}-${customRun}`;
  const meta = useMemo(() => ({ mode, mode2 }), [mode, mode2]);
  const onComplete = useCallback((r: Parameters<typeof saveResult>[0]) => saveResult(r), []);

  return (
    // While a test is shown (not results or the custom-text picker) the page fills down to the footer.
    // This padding plus TypingTest's top margin is 45vh - 277px (all that is above the words' middle line), so typing happens at 45% of the window height.
    <div data-fill className="flex min-h-[60vh] flex-col justify-center md:has-[>[data-wide]]:flex-1 md:has-[>[data-wide]]:pt-[max(0px,27vh-166px)]">
      <h1 className="sr-only">Typing test</h1>
      <ModeBar settings={settings} mode={mode} setMode={setMode} onEditCustom={customWords ? () => setCustomWords(null) : undefined} />
      {mode === 'custom' && !customWords ? (
        <CustomText
          onStart={(words) => {
            setCustomWords(words);
            setCustomRun((n) => n + 1);
          }}
        />
      ) : (
        <TypingTest
          source={source}
          sourceKey={key}
          meta={meta}
          onComplete={onComplete}
          wide
          toolbar={<LanguagePicker language={settings.language} />}
          resultOverlay={
            invite
              ? (r) =>
                  r.valid && (
                    <Suspense fallback={null}>
                      <GuestSpotlight key={r.id} result={r} />
                    </Suspense>
                  )
              : undefined
          }
        />
      )}
    </div>
  );
}
