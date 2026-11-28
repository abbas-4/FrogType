// useCaptcha with a stubbed Cloudflare Turnstile: no key = no widget; with a key it waits for a token, and reset()
// renders a fresh widget (tokens are single-use in GoTrue).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

type Captcha = { token?: string; ready: boolean; reset: () => void; widget: React.ReactNode };

function Harness({ useCaptcha }: { useCaptcha: () => Captcha }) {
  const c = useCaptcha();
  return (
    <div>
      {c.widget}
      <p data-testid="state">{`${c.ready}:${c.token ?? ''}`}</p>
      <button onClick={c.reset}>reset</button>
    </div>
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  delete window.turnstile;
});

describe('useCaptcha', () => {
  it('without a site key there is no widget and nothing to wait for', async () => {
    const { useCaptcha } = await import('../src/components/Captcha');
    render(<Harness useCaptcha={useCaptcha} />);
    expect(screen.getByTestId('state').textContent).toBe('true:');
  });

  it('with a site key it waits for a token, and reset() renders a fresh widget for the next one', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '1x00000000000000000000AA'); // Cloudflare's always-pass test site key
    let n = 0;
    const turnstile = {
      render: vi.fn((_el: HTMLElement, o: Record<string, unknown>) => {
        n += 1;
        (o.callback as (t: string) => void)(`tok-${n}`);
        return `w${n}`;
      }),
      remove: vi.fn(),
    };
    window.turnstile = turnstile;
    const { useCaptcha } = await import('../src/components/Captcha');
    render(<Harness useCaptcha={useCaptcha} />);
    expect(await screen.findByText('true:tok-1')).toBeInTheDocument();
    expect(turnstile.render.mock.calls[0]![1]).toMatchObject({ sitekey: '1x00000000000000000000AA' });
    await act(async () => screen.getByRole('button', { name: 'reset' }).click());
    expect(await screen.findByText('true:tok-2')).toBeInTheDocument();
    expect(turnstile.remove).toHaveBeenCalledWith('w1');
  });
});
