/** The footer's Support link target, or '' when unset or not an https URL, so the link is hidden rather than broken. */
export function safeDonationUrl(raw: string | undefined): string {
  try {
    const url = new URL((raw ?? '').trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

export const DONATION_URL = safeDonationUrl(import.meta.env.VITE_DONATION_URL as string | undefined);
