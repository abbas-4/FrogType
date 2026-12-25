import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LegalPage from '../src/pages/LegalPage';
import { SignUpForm } from '../src/components/AuthForm';
import { privacy, terms } from '../src/domain/legal';

describe('Privacy and Terms', () => {
  it.each([['privacy', privacy], ['terms', terms]] as const)('/%s shows every section, its date and its links', (page, doc) => {
    render(<LegalPage page={page} />);
    expect(screen.getByRole('heading', { level: 1, name: doc.title })).toBeInTheDocument();
    expect(screen.getByText(`Last updated ${doc.updated}`)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(doc.sections.map((s) => s.title));
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(doc.links.map(([, href]) => href));
  });

  it('sign-up states the minimum age and links both, in a new tab so typed fields are kept', () => {
    render(
      <MemoryRouter>
        <SignUpForm />
      </MemoryRouter>,
    );
    expect(screen.getByText(/you confirm you are at least 13 and agree to the/)).toBeInTheDocument();
    for (const [name, href] of [[/^Terms/, '/terms'], [/^Privacy page/, '/privacy']] as const) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
    }
  });
});
