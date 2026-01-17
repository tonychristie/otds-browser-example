import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { OtdsSso } from './otds-sso.js';

describe('OtdsSso', () => {
  const config = {
    otdsUrl: 'https://otds.example.com/otdsws',
    clientId: 'test-app',
    redirectUri: 'https://myapp.example.com',
  };

  let sso: OtdsSso;

  beforeEach(() => {
    sso = new OtdsSso(config);
    // Clear storage
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('buildLoginUrl', () => {
    it('should build correct OTDS login URL with OAuth parameters', () => {
      const url = sso.buildLoginUrl();

      expect(url).toBe(
        'https://otds.example.com/otdsws/login?response_type=token&client_id=test-app&redirect_uri=https%3A%2F%2Fmyapp.example.com'
      );
    });

    it('should URL-encode special characters in redirect URI', () => {
      const customSso = new OtdsSso({
        ...config,
        redirectUri: 'https://app.example.com/path?param=value',
      });

      const url = customSso.buildLoginUrl();

      expect(url).toContain('redirect_uri=https%3A%2F%2Fapp.example.com%2Fpath%3Fparam%3Dvalue');
    });
  });

  describe('extractTokenFromHash', () => {
    it('should extract token from valid hash', () => {
      const hash = '#access_token=abc123xyz&token_type=bearer&expires_in=3600';

      const token = sso.extractTokenFromHash(hash);

      expect(token).toBe('abc123xyz');
    });

    it('should return null for hash without access_token', () => {
      const hash = '#error=access_denied';

      const token = sso.extractTokenFromHash(hash);

      expect(token).toBeNull();
    });

    it('should return null for empty hash', () => {
      expect(sso.extractTokenFromHash('')).toBeNull();
      expect(sso.extractTokenFromHash('#')).toBeNull();
    });

    it('should handle token with special characters', () => {
      const hash = '#access_token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0&token_type=bearer';

      const token = sso.extractTokenFromHash(hash);

      expect(token).toBe('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0');
    });

    it('should handle token at end of hash without trailing parameters', () => {
      const hash = '#access_token=simpletoken';

      const token = sso.extractTokenFromHash(hash);

      expect(token).toBe('simpletoken');
    });
  });

  describe('checkForError', () => {
    it('should detect access_denied error', () => {
      const hash = '#error=access_denied&error_description=User+not+authorized';

      const result = sso.checkForError(hash);

      expect(result.hasError).toBe(true);
      expect(result.error).toBe('access_denied');
      expect(result.description).toBe('User not authorized');
    });

    it('should detect error without description', () => {
      const hash = '#error=server_error';

      const result = sso.checkForError(hash);

      expect(result.hasError).toBe(true);
      expect(result.error).toBe('server_error');
      expect(result.description).toBeUndefined();
    });

    it('should return hasError=false for hash without error', () => {
      const hash = '#access_token=abc123';

      const result = sso.checkForError(hash);

      expect(result.hasError).toBe(false);
    });

    it('should return hasError=false for empty hash', () => {
      expect(sso.checkForError('').hasError).toBe(false);
      expect(sso.checkForError('#').hasError).toBe(false);
    });

    it('should handle URL-encoded error description', () => {
      const hash = '#error=invalid_request&error_description=Missing%20required%20parameter';

      const result = sso.checkForError(hash);

      expect(result.description).toBe('Missing required parameter');
    });
  });

  describe('pending redirect tracking', () => {
    it('should track pending redirect state', () => {
      expect(sso.hasPendingRedirect()).toBe(false);

      // Simulate what redirectToLogin does internally
      sessionStorage.setItem('otds_sso_pending', 'true');

      expect(sso.hasPendingRedirect()).toBe(true);

      sso.clearPendingRedirect();

      expect(sso.hasPendingRedirect()).toBe(false);
    });
  });

  describe('redirect URL storage', () => {
    it('should store and retrieve redirect URL', () => {
      sso.storeRedirectUrl('/dashboard', 'localhost');

      const url = sso.getStoredRedirectUrl('localhost');

      expect(url).toBe('/dashboard');
    });

    it('should reject redirect URL from different hostname', () => {
      sso.storeRedirectUrl('/dashboard', 'app1.example.com');

      const url = sso.getStoredRedirectUrl('app2.example.com');

      expect(url).toBeUndefined();
    });

    it('should reject expired redirect URL', () => {
      // Store with a very old timestamp
      const redirectData = {
        url: '/dashboard',
        timestamp: Date.now() - 120000, // 2 minutes ago
        hostname: 'localhost',
      };
      localStorage.setItem('otds_redirect_localhost', JSON.stringify(redirectData));

      const url = sso.getStoredRedirectUrl('localhost', 60000); // 1 minute max age

      expect(url).toBeUndefined();
    });

    it('should clear stored redirect URL', () => {
      sso.storeRedirectUrl('/dashboard', 'localhost');

      sso.clearStoredRedirectUrl('localhost');

      expect(sso.getStoredRedirectUrl('localhost')).toBeUndefined();
    });
  });

  describe('handleReturn', () => {
    it('should handle successful token return', () => {
      // Mock window.location.hash
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        hash: '#access_token=valid_token&token_type=bearer',
        hostname: 'localhost',
        pathname: '/',
        search: '',
      } as Location);

      // Mock history.replaceState
      const replaceStateSpy = vi.spyOn(history, 'replaceState').mockImplementation(() => {});

      const result = sso.handleReturn();

      expect(result.token).toBe('valid_token');
      expect(result.authFailedSilently).toBe(false);
      expect(result.error).toBeUndefined();
      expect(replaceStateSpy).toHaveBeenCalled();
    });

    it('should handle error return', () => {
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        hash: '#error=access_denied&error_description=No+access',
        hostname: 'localhost',
        pathname: '/',
        search: '',
      } as Location);

      vi.spyOn(history, 'replaceState').mockImplementation(() => {});

      const result = sso.handleReturn();

      expect(result.token).toBeNull();
      expect(result.error?.hasError).toBe(true);
      expect(result.error?.error).toBe('access_denied');
      expect(result.authFailedSilently).toBe(false);
    });

    it('should detect silent auth failure when pending and no token/error', () => {
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        hash: '',
        hostname: 'localhost',
        pathname: '/',
        search: '',
      } as Location);

      // Simulate pending redirect
      sessionStorage.setItem('otds_sso_pending', 'true');

      const result = sso.handleReturn();

      expect(result.token).toBeNull();
      expect(result.authFailedSilently).toBe(true);
      expect(sso.hasPendingRedirect()).toBe(false); // Should be cleared
    });

    it('should not report silent failure when not pending', () => {
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        hash: '',
        hostname: 'localhost',
        pathname: '/',
        search: '',
      } as Location);

      const result = sso.handleReturn();

      expect(result.token).toBeNull();
      expect(result.authFailedSilently).toBe(false);
    });
  });

  describe('clearUrlHash', () => {
    it('should clear hash while preserving path and query', () => {
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        pathname: '/app/dashboard',
        search: '?tab=settings',
      } as Location);

      const replaceStateSpy = vi.spyOn(history, 'replaceState').mockImplementation(() => {});

      sso.clearUrlHash();

      expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/app/dashboard?tab=settings');
    });
  });
});
