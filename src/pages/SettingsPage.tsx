import { useEffect, useState } from 'react';
import { Button, Card, Notice, PageTitle, Segmented, Toggle } from '../components/ui';
import { languages } from '../data/wordlists';
import { titleCase } from '../domain/format';
import { emptyProgress } from '../persistence/storage';
import { loadProfile, useAuth } from '../state/auth';
import { progressStore, updateSettings, useSettings } from '../state/store';
import { updateProfile, type ProfilePatch } from '../services/social';
import { AccountDataSettings, AccountSettings, GuestAccountSettings } from '../components/AccountSettings';
import { errorMessage } from '../services/supabase';
import type { Settings } from '../types';

function Row({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-text">{title}</div>
        {description && <div className="text-sm text-sub">{description}</div>}
      </div>
      {children}
    </div>
  );
}

type Choices = Pick<Settings, 'theme' | 'fontFamily' | 'caretStyle' | 'reducedMotion' | 'keyboard' | 'defaultMode' | 'timeDuration' | 'wordCount' | 'difficulty' | 'language' | 'sound'>;

/** A row that picks one value of a setting. Plain values are their own labels. */
function Choice<K extends keyof Choices>({ name, title, description, options }: { name: K; title: string; description?: string; options: (Choices[K] | { value: Choices[K]; label: string })[] }) {
  const value: Choices[K] = useSettings()[name];
  return (
    <Row title={title} description={description}>
      <Segmented
        label={title}
        value={value}
        onChange={(v) => updateSettings({ [name]: v } as Partial<Settings>)}
        options={options.map((o) => (typeof o === 'object' ? o : { value: o, label: titleCase(String(o)) }))}
      />
    </Row>
  );
}

export default function SettingsPage() {
  const s = useSettings();
  const auth = useAuth();
  const [privacyErr, setPrivacyErr] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const set = <K extends keyof Settings>(k: K) => (v: Settings[K]) => updateSettings({ [k]: v } as Partial<Settings>);

  const [privacyBusy, setPrivacyBusy] = useState(false);

  // Scroll to #account / #privacy / #data after the lazy page mounts (the browser tried before it existed).
  useEffect(() => {
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  // Signed in, the server profile is the source of truth; the toggles show it and write to it.
  // Signed out, they show what a new account starts with.
  const { is_public, show_on_leaderboard } = auth.profile ?? { is_public: true, show_on_leaderboard: true };

  const setPrivacy = async (patch: ProfilePatch) => {
    if (!auth.user || privacyBusy) return;
    setPrivacyErr(null);
    setPrivacyBusy(true);
    try {
      await updateProfile(auth.user.id, patch);
      await loadProfile();
    } catch (e) {
      setPrivacyErr(errorMessage(e));
    } finally {
      setPrivacyBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageTitle>Settings</PageTitle>

      <nav aria-label="Settings sections" className="-mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-sub">
        {[['account', 'Account'], ['appearance', 'Appearance'], ['test', 'Test'], ['privacy', 'Privacy'], ['data', 'Data']].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="hover:text-text">
            {label}
          </a>
        ))}
      </nav>

      {auth.user ? <AccountSettings /> : <GuestAccountSettings />}

      <Card>
        <h2 id="appearance" className="mb-2 text-lg font-medium text-text">Appearance</h2>
        <div className="divide-y divide-surface-2">
          <Choice name="theme" title="Theme" options={['frog', 'swamp', { value: 'lily', label: 'Lily (light)' }]} />
          <Choice name="fontFamily" title="Font family" options={['mono', 'sans', 'serif']} />
          <Row title="Font size" description={`${s.fontSize.toFixed(2)} rem`}>
            <input type="range" aria-label="Font size" min={1} max={3.5} step={0.25} value={s.fontSize} onChange={(e) => set('fontSize')(Number(e.target.value))} className="w-48 accent-[var(--ft-brand)]" />
          </Row>
          <Choice name="caretStyle" title="Caret style" options={['line', 'block', 'underline', 'off']} />
          <Toggle label="Frog Cursor" description="Use the FrogType frog as your cursor during typing tests, in place of the caret style above." checked={s.frogCursor} onChange={set('frogCursor')} />
          <Choice name="reducedMotion" title="Reduced motion" description="System follows your OS setting." options={['system', 'on', 'off']} />
          <Toggle label="Live WPM" description="Show speed and accuracy while typing in lessons, drills and the daily challenge." checked={s.showLiveWpm} onChange={set('showLiveWpm')} />
          <Choice name="keyboard" title="Lesson keyboard" description="On-screen keyboard that lights up the next key in lessons." options={['full', 'compact', 'off']} />
          <Toggle label="Finger guide" description="Shade each hand's keys and name the finger for the next key." checked={s.fingerGuide} onChange={set('fingerGuide')} />
        </div>
      </Card>

      <Card>
        <h2 id="test" className="mb-2 text-lg font-medium text-text">Test</h2>
        <div className="divide-y divide-surface-2">
          <Choice name="defaultMode" title="Default mode" options={['time', 'words']} />
          <Choice name="timeDuration" title="Test duration" description="Seconds, for time mode" options={[15, 30, 60, 120]} />
          <Choice name="wordCount" title="Word count" description="For words mode" options={[10, 25, 50, 100]} />
          <Choice name="difficulty" title="Difficulty" description="Easy: short words. Hard: long and uncommon words." options={['easy', 'normal', 'hard']} />
          <Choice name="language" title="Language" options={languages} />
          <Toggle label="Punctuation" checked={s.punctuation} onChange={set('punctuation')} />
          <Toggle label="Numbers" checked={s.numbers} onChange={set('numbers')} />
          <Choice name="sound" title="Sound effects" options={['off', 'click', 'soft']} />
        </div>
      </Card>

      <Card>
        <h2 id="privacy" className="mb-2 text-lg font-medium text-text">Privacy</h2>
        {auth.user ? (
          <p className="mb-2 text-sm text-sub">Both are on for new accounts. Turn either off any time; a private profile page is visible only to you, and leaderboards are controlled separately.</p>
        ) : (
          <p className="mb-2 text-sm text-sub">New accounts start with both on; change them here once you sign in. Without an account your results and settings are not uploaded.</p>
        )}
        <fieldset disabled={!auth.profile} aria-busy={privacyBusy} className="disabled:opacity-60 [&:disabled_label]:cursor-default">
          <Toggle label="Public profile" description="Others can view your username, avatar, bio, stats and achievements." checked={is_public} onChange={(v) => void setPrivacy({ is_public: v })} />
          <Toggle label="Show me on leaderboards" description="Your username and best ranked results appear on global and friends boards." checked={show_on_leaderboard} onChange={(v) => void setPrivacy({ show_on_leaderboard: v })} />
        </fieldset>
        {privacyErr && <Notice tone="warn">{privacyErr}</Notice>}
      </Card>

      <Card>
        <h2 id="data" className="mb-2 text-lg font-medium text-text">Data</h2>
        {auth.user && (
          <div className="mb-6 border-b border-surface-2 pb-6">
            <AccountDataSettings />
          </div>
        )}
        <h3 className="mb-1 font-medium text-text">This browser</h3>
        <p className="mb-3 text-sm text-sub">Remove the tests, XP, achievements, lesson progress and custom texts this browser stores for {auth.user ? 'this account' : 'guests'}. {auth.user ? 'Synced results stay in your account and download again.' : 'Accounts are not affected.'}</p>
        {confirmClear ? (
          <div className="flex gap-2">
            <Button
              variant="danger"
              onClick={() => {
                progressStore.set(emptyProgress());
                setConfirmClear(false);
              }}
            >
              Yes, delete local data
            </Button>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>Cancel</Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmClear(true)}>Clear local data…</Button>
        )}
      </Card>
    </div>
  );
}
