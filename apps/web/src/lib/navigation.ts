/**
 * Sends the browser to an external page (Stripe Checkout). Only https URLs are followed, so a
 * misconfigured backend cannot send customers to a javascript: or plain-http address.
 */
export function redirectTo(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  window.location.assign(parsed.href);
  return true;
}
