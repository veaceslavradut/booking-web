import { afterEach, describe, expect, it, vi } from 'vitest';
import { redirectTo } from './navigation';

describe('redirectTo', () => {
  const assign = vi.fn();

  afterEach(() => {
    vi.unstubAllGlobals();
    assign.mockClear();
  });

  it('follows https URLs', () => {
    vi.stubGlobal('location', { assign });

    expect(redirectTo('https://checkout.stripe.com/c/pay/cs_1')).toBe(true);
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_1');
  });

  it.each(['javascript:alert(1)', 'http://checkout.example', '/relative', 'not a url'])(
    'refuses %s',
    (url) => {
      vi.stubGlobal('location', { assign });

      expect(redirectTo(url)).toBe(false);
      expect(assign).not.toHaveBeenCalled();
    },
  );
});
