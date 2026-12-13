/**
 * Returns `target` only if it is a same-origin path, so a crafted `?from=` or router state
 * cannot send the user to another site after signing in.
 */
export function safeRedirectPath(target: unknown, fallback: string): string {
  if (typeof target !== 'string') return fallback;
  // Browsers drop tabs/newlines and treat "\" as "/" in URLs, so "/\t/evil.com" means "//evil.com".
  if (!target.startsWith('/') || target.startsWith('//') || hasUnsafeChar(target)) {
    return fallback;
  }
  return target;
}

function hasUnsafeChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f || code === 0x5c) return true; // controls, DEL, backslash
  }
  return false;
}
