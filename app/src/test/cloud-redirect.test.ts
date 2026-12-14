import { afterEach, describe, expect, it } from 'vitest';
import { authRedirectUrl } from '../domain/cloud/supabaseClient';

const originalUrl = window.location.href;

function setPath(path: string): void {
  window.history.replaceState({}, '', path);
}

afterEach(() => {
  window.history.replaceState({}, '', originalUrl);
});

describe('authRedirectUrl', () => {
  it('mantém a subpasta do GitHub Pages', () => {
    setPath('/notacao-musical/');
    expect(authRedirectUrl()).toBe(
      `${window.location.origin}/notacao-musical/`,
    );
  });

  it('funciona na raiz (dev local)', () => {
    setPath('/');
    expect(authRedirectUrl()).toBe(`${window.location.origin}/`);
  });

  it('descarta o arquivo quando a URL é index.html', () => {
    setPath('/notacao-musical/index.html');
    expect(authRedirectUrl()).toBe(
      `${window.location.origin}/notacao-musical/`,
    );
  });
});
