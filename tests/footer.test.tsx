import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '../src/components/Layout';
import AboutPage from '../src/pages/AboutPage';
import { safeDonationUrl } from '../src/domain/donation';

const donation = vi.hoisted(() => ({ url: '' }));
vi.mock('../src/domain/donation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/domain/donation')>()),
  get DONATION_URL() {
    return donation.url;
  },
}));

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="about" element={<AboutPage />} />
          <Route path="*" element={<h1>page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return within(screen.getByRole('navigation', { name: 'Footer' }));
}

describe('safeDonationUrl', () => {
  it('accepts only https URLs', () => {
    expect(safeDonationUrl(' https://ko-fi.com/example ')).toBe('https://ko-fi.com/example');
    for (const bad of [undefined, '', '   ', 'ko-fi.com/example', 'http://ko-fi.com/example', 'javascript:alert(1)']) expect(safeDonationUrl(bad)).toBe('');
  });
});

describe('footer', () => {
  it('hides Support when no donation URL is configured', () => {
    donation.url = '';
    const footer = renderAt('/');
    expect(footer.queryByRole('link', { name: /support/i })).toBeNull();
    expect(footer.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/about', '/privacy', '/terms', '/profile', '/settings']); // guests have no account dropdown
  });

  it('puts Support before About and opens the donation page in a new tab', () => {
    donation.url = 'https://ko-fi.com/example';
    const footer = renderAt('/');
    const [support, info] = footer.getAllByRole('link');
    expect(support).toHaveAccessibleName('Support (opens in a new tab)');
    expect(support).toHaveAttribute('href', 'https://ko-fi.com/example');
    expect(support).toHaveAttribute('target', '_blank');
    expect(support).toHaveAttribute('rel', 'noopener noreferrer');
    expect(info).toHaveAccessibleName('About');
  });

  it('About opens the About page', async () => {
    donation.url = '';
    const footer = renderAt('/');
    await userEvent.setup().click(footer.getByRole('link', { name: 'About' }));
    expect(screen.getByRole('heading', { level: 1, name: 'About FrogType' })).toBeInTheDocument();
    expect(footer.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
  });
});
