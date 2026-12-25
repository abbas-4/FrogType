// FT-04 / account enumeration: auth helpers with a mocked Supabase client.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ calls: [] as { fn: string; args: unknown[] }[], next: {} as Record<string, unknown> }));
vi.mock('../src/services/supabase', () => {
  const rec = (fn: string) => async (...args: unknown[]) => {
    h.calls.push({ fn, args });
    return h.next[fn] ?? { data: {}, error: null };
  };
  const client = {
    auth: { signUp: rec('signUp'), signInWithPassword: rec('signInWithPassword'), resetPasswordForEmail: rec('resetPasswordForEmail'), resend: rec('resend'), updateUser: rec('updateUser'), signOut: rec('signOut') },
    rpc: rec('rpc'),
  };
  return { requireClient: () => client, supabase: client, errorMessage: (e: Error) => e.message, setRememberSession: (v: boolean) => h.calls.push({ fn: 'setRememberSession', args: [v] }), chooseSessionPersistence: () => {} };
});

const social = await import('../src/services/social');

beforeEach(() => {
  h.calls = [];
  h.next = {};
});

describe('password policy', () => {
  it('matches the server policy', () => {
    expect(social.passwordProblem('Short1A')).toMatch(/8 characters/); // 7 characters
    expect(social.passwordProblem('Eight1Ab')).toBeNull(); // exactly 8 is enough
    expect(social.passwordProblem('Nine1Abcd')).toBeNull();
    expect(social.passwordProblem('alllowercase1')).toMatch(/uppercase/);
    expect(social.passwordProblem('NoDigitsHereAtAll')).toMatch(/number/);
    expect(social.passwordProblem('x'.repeat(73) + 'A1')).toMatch(/72/);
    expect(social.passwordProblem('Good-Passw0rd')).toBeNull();
  });
});

describe('no account enumeration in the UI', () => {
  it('sign-up of an existing email looks like a normal sign-up', async () => {
    h.next.signUp = { data: { session: null }, error: { code: 'user_already_exists', message: 'User already registered', status: 422 } };
    await expect(social.signUp('a@b.co', 'Good-Passw0rd', 'valid_name')).resolves.toEqual({ needsConfirmation: true });
  });
  it('reset request never says whether the email exists', async () => {
    h.next.resetPasswordForEmail = { error: { message: 'User not found', status: 400 } };
    await expect(social.resetPassword('ghost@b.co')).resolves.toBeUndefined();
    h.next.resetPasswordForEmail = { error: { message: 'email rate limit exceeded', status: 429 } };
    await expect(social.resetPassword('a@b.co')).rejects.toThrow(/Too many attempts/);
  });
  it('sign-in failures use one generic message', async () => {
    h.next.signInWithPassword = { error: { message: 'Invalid login credentials', status: 400 } };
    await expect(social.signIn('a@b.co', 'x')).rejects.toThrow('Incorrect email, username or password.');
  });
  it('a username is traded for the email (only with the right password), then signs in with that email', async () => {
    h.next.rpc = { data: 'abbas@b.co', error: null };
    await social.signIn('  Abbas ', 'Pw-123456');
    expect(h.calls[0]).toEqual({ fn: 'rpc', args: ['email_for_sign_in', { p_username: 'Abbas', p_password: 'Pw-123456' }] });
    expect(h.calls[1]).toEqual({ fn: 'signInWithPassword', args: [{ email: 'abbas@b.co', password: 'Pw-123456' }] });
  });
  it('an unknown username or wrong password gets the same generic message and never reaches GoTrue', async () => {
    h.next.rpc = { data: null, error: null };
    await expect(social.signIn('nobody', 'x')).rejects.toThrow('Incorrect email, username or password.');
    expect(h.calls.map((c) => c.fn)).toEqual(['rpc']);
  });
  it('a rate-limited username sign-in says to wait', async () => {
    h.next.rpc = { data: null, error: { message: 'rate limited: too many requests, try again later' } };
    await expect(social.signIn('abbas', 'x')).rejects.toThrow(/Too many attempts. Sign in with your email address instead/);
  });
  it('an email sign-in skips the username lookup', async () => {
    await social.signIn('a@b.co', 'x');
    expect(h.calls.map((c) => c.fn)).not.toContain('rpc');
  });
  it('a failed sign-in never changes the saved "keep me signed in" preference; a successful one does', async () => {
    h.next.signInWithPassword = { error: { message: 'Invalid login credentials', status: 400 } };
    await expect(social.signIn('a@b.co', 'x', false)).rejects.toThrow();
    expect(h.calls.some((c) => c.fn === 'setRememberSession')).toBe(false);
    h.next.signInWithPassword = { data: {}, error: null };
    await social.signIn('a@b.co', 'Good-Passw0rd', false);
    expect(h.calls.filter((c) => c.fn === 'setRememberSession')).toEqual([{ fn: 'setRememberSession', args: [false] }]);
  });
});

describe('CAPTCHA tokens reach GoTrue (Attack Protection)', () => {
  const opts = (i: number) => (h.calls[i]!.args[0] as { options?: Record<string, unknown> }).options;
  it('email and username sign-in pass the token to signInWithPassword; the username lookup never sees it', async () => {
    await social.signIn('a@b.co', 'Good-Passw0rd', true, 'tok-1');
    expect(h.calls[0]).toEqual({ fn: 'signInWithPassword', args: [{ email: 'a@b.co', password: 'Good-Passw0rd', options: { captchaToken: 'tok-1' } }] });
    h.calls = [];
    h.next.rpc = { data: 'abbas@b.co', error: null };
    await social.signIn('abbas', 'Pw-123456', true, 'tok-2');
    expect(h.calls[0]).toEqual({ fn: 'rpc', args: ['email_for_sign_in', { p_username: 'abbas', p_password: 'Pw-123456' }] });
    expect(h.calls[1]).toEqual({ fn: 'signInWithPassword', args: [{ email: 'abbas@b.co', password: 'Pw-123456', options: { captchaToken: 'tok-2' } }] });
  });
  it('sign-up, resend and reset add the token next to their existing options', async () => {
    await social.signUp('a@b.co', 'Good-Passw0rd', 'valid_name', 'tok-3');
    expect(opts(0)).toEqual({ data: { username: 'valid_name' }, emailRedirectTo: `${window.location.origin}/profile`, captchaToken: 'tok-3' });
    h.calls = [];
    await social.resendConfirmation('a@b.co', 'tok-4');
    expect(opts(0)).toEqual({ emailRedirectTo: `${window.location.origin}/profile`, captchaToken: 'tok-4' });
    h.calls = [];
    await social.resetPassword('a@b.co', 'tok-5');
    expect(h.calls[0]!.args[1]).toEqual({ redirectTo: `${window.location.origin}/reset-password`, captchaToken: 'tok-5' });
  });
  it('re-authentication before a password change, email change or deletion passes the token', async () => {
    await social.changePassword('a@b.co', 'Old-Passw0rd', 'New-Passw0rd', 'tok-6');
    expect(opts(0)).toEqual({ captchaToken: 'tok-6' });
    h.calls = [];
    await social.changeEmail('a@b.co', 'Old-Passw0rd', 'new@b.co', 'tok-7');
    expect(opts(0)).toEqual({ captchaToken: 'tok-7' });
    h.calls = [];
    await social.deleteAccount('a@b.co', 'Old-Passw0rd', 'me', 'tok-8');
    expect(opts(0)).toEqual({ captchaToken: 'tok-8' });
  });
  it('without a token the requests are unchanged (CAPTCHA off)', async () => {
    await social.signIn('a@b.co', 'x');
    expect(h.calls[0]).toEqual({ fn: 'signInWithPassword', args: [{ email: 'a@b.co', password: 'x' }] });
  });
});

describe('recovery and sign-up requests', () => {
  it('reset links land on /reset-password on this origin', async () => {
    await social.resetPassword(' a@b.co ');
    expect(h.calls[0]).toEqual({ fn: 'resetPasswordForEmail', args: ['a@b.co', { redirectTo: `${window.location.origin}/reset-password` }] });
  });
  it('updatePassword validates first, then signs out other sessions', async () => {
    await expect(social.updatePassword('weak')).rejects.toThrow();
    expect(h.calls).toEqual([]);
    await social.updatePassword('Good-Passw0rd');
    expect(h.calls.map((c) => c.fn)).toEqual(['updateUser', 'signOut']);
    expect(h.calls[1]!.args).toEqual([{ scope: 'others' }]);
  });
  it('changing the password sends the current one, so the server can require it too', async () => {
    await social.changePassword('a@b.co', 'Old-Passw0rd', 'New-Passw0rd');
    expect(h.calls[1]).toEqual({ fn: 'updateUser', args: [{ password: 'New-Passw0rd', current_password: 'Old-Passw0rd' }] });
  });
  it('changing to an address that has an account looks the same as to a free one', async () => {
    h.next.updateUser = { error: { code: 'email_exists', status: 422, message: 'A user with this email address has already been registered' } };
    await expect(social.changeEmail('a@b.co', 'Old-Passw0rd', 'taken@b.co')).resolves.toBeUndefined();
  });
  it('sign-up sends only the username; privacy comes from the server defaults (public, on leaderboards)', async () => {
    await social.signUp('a@b.co', 'Good-Passw0rd', 'valid_name');
    expect((h.calls[0]!.args[0] as { options: { data: unknown } }).options.data).toEqual({ username: 'valid_name' });
  });
  it('account deletion re-authenticates before calling the server', async () => {
    await social.deleteAccount('a@b.co', 'pw', 'me');
    expect(h.calls.map((c) => c.fn)).toEqual(['signInWithPassword', 'rpc', 'signOut']);
    expect(h.calls[1]!.args).toEqual(['delete_my_account', { p_confirm: 'me' }]);
    h.calls = [];
    h.next.signInWithPassword = { error: { message: 'bad' } };
    await expect(social.deleteAccount('a@b.co', 'wrong', 'me')).rejects.toThrow(/Password is incorrect/);
    expect(h.calls.map((c) => c.fn)).toEqual(['signInWithPassword']);
  });
});
