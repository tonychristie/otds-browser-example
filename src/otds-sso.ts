import type {
  OtdsConfig,
  TokenExtractionResult,
  SsoErrorResult,
  RedirectData,
} from './types.js';

/**
 * OTDS SSO Authentication Service
 *
 * Implements OAuth 2.0 implicit grant flow for browser-based SSO authentication
 * with OpenText Directory Services (OTDS).
 *
 * Flow:
 * 1. Call `redirectToLogin()` to send user to OTDS login page
 * 2. OTDS authenticates user and redirects back with token in URL hash
 * 3. Call `extractToken()` to get the access token from the URL
 * 4. Call `clearUrlHash()` to remove the token from browser history
 *
 * @example
 * ```typescript
 * const sso = new OtdsSso({
 *   otdsUrl: 'https://otds.example.com/otdsws',
 *   clientId: 'my-app',
 *   redirectUri: 'https://myapp.example.com'
 * });
 *
 * // Check for token on page load
 * const result = sso.extractToken();
 * if (result.token) {
 *   sso.clearUrlHash();
 *   // Use token for API calls
 * } else if (!sso.checkForError().hasError) {
 *   // No token and no error - redirect to login
 *   sso.redirectToLogin();
 * }
 * ```
 */
export class OtdsSso {
  private static readonly SSO_REDIRECT_PENDING_KEY = 'otds_sso_pending';
  private static readonly REDIRECT_URL_PREFIX = 'otds_redirect_';

  constructor(private readonly config: OtdsConfig) {}

  /**
   * Build the OTDS login URL with OAuth parameters
   */
  buildLoginUrl(): string {
    const params = new URLSearchParams({
      response_type: 'token',
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
    });

    return `${this.config.otdsUrl}/login?${params.toString()}`;
  }

  /**
   * Redirect the browser to OTDS login page
   *
   * Sets a pending flag in sessionStorage to detect failed authentication
   * attempts (where OTDS returns without a token or error).
   */
  redirectToLogin(): void {
    this.setPendingRedirect();
    window.location.href = this.buildLoginUrl();
  }

  /**
   * Extract access token from URL hash fragment
   *
   * OTDS returns tokens in the format: #access_token=xxx&token_type=bearer&...
   *
   * @param hash - URL hash to parse (defaults to current window.location.hash)
   */
  extractTokenFromHash(hash: string = window.location.hash): string | null {
    if (!hash?.includes('access_token=')) {
      return null;
    }

    const tokenMatch = /access_token=([^&]+)/.exec(hash);
    return tokenMatch?.[1] ?? null;
  }

  /**
   * Extract token and redirect URL from current page URL
   *
   * @returns Token extraction result with optional stored redirect URL
   */
  extractToken(): TokenExtractionResult {
    const token = this.extractTokenFromHash();

    if (!token) {
      return { token: null };
    }

    const redirectUrl = this.getStoredRedirectUrl();
    return { token, redirectUrl };
  }

  /**
   * Check for OAuth error in URL hash
   *
   * OTDS returns errors in the format: #error=access_denied&error_description=...
   *
   * Standard OAuth error codes:
   * - access_denied: User denied access or doesn't have permission
   * - invalid_request: Malformed request
   * - server_error: OTDS internal error
   *
   * @param hash - URL hash to parse (defaults to current window.location.hash)
   */
  checkForError(hash: string = window.location.hash): SsoErrorResult {
    if (!hash || !hash.includes('error=')) {
      return { hasError: false };
    }

    const params = new URLSearchParams(hash.substring(1));
    const error = params.get('error');

    if (!error) {
      return { hasError: false };
    }

    const description = params.get('error_description') ?? undefined;
    return { hasError: true, error, description };
  }

  /**
   * Clear the URL hash without affecting browser history
   *
   * Call this after extracting the token to prevent it from being
   * visible in browser history or accidentally shared.
   */
  clearUrlHash(): void {
    history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search
    );
  }

  /**
   * Check if there's a pending SSO redirect
   *
   * Used to detect when OTDS returns without a token or error,
   * which indicates a failed authentication (e.g., user cancelled,
   * network error, or OTDS misconfiguration).
   */
  hasPendingRedirect(): boolean {
    try {
      return sessionStorage.getItem(OtdsSso.SSO_REDIRECT_PENDING_KEY) === 'true';
    } catch {
      return false;
    }
  }

  /**
   * Mark that we're about to redirect to OTDS
   */
  private setPendingRedirect(): void {
    try {
      sessionStorage.setItem(OtdsSso.SSO_REDIRECT_PENDING_KEY, 'true');
    } catch {
      // sessionStorage unavailable - continue without loop protection
    }
  }

  /**
   * Clear the pending redirect flag
   *
   * Call this when handling the return from OTDS, regardless of success or failure.
   */
  clearPendingRedirect(): void {
    try {
      sessionStorage.removeItem(OtdsSso.SSO_REDIRECT_PENDING_KEY);
    } catch {
      // sessionStorage unavailable
    }
  }

  /**
   * Store a redirect URL for deep link protection
   *
   * When an unauthenticated user tries to access a protected route,
   * store the URL so they can be redirected back after authentication.
   *
   * @param url - The URL path to store
   * @param hostname - Current hostname (for validation on retrieval)
   */
  storeRedirectUrl(url: string, hostname: string = window.location.hostname): void {
    const redirectData: RedirectData = {
      url,
      timestamp: Date.now(),
      hostname,
    };

    try {
      const key = `${OtdsSso.REDIRECT_URL_PREFIX}${hostname}`;
      localStorage.setItem(key, JSON.stringify(redirectData));
    } catch {
      // localStorage unavailable
    }
  }

  /**
   * Get stored redirect URL if valid
   *
   * @param hostname - Current hostname (must match stored hostname)
   * @param maxAgeMs - Maximum age of stored data (default: 1 minute)
   */
  getStoredRedirectUrl(
    hostname: string = window.location.hostname,
    maxAgeMs: number = 60000
  ): string | undefined {
    try {
      const key = `${OtdsSso.REDIRECT_URL_PREFIX}${hostname}`;
      const data = localStorage.getItem(key);

      if (!data) {
        return undefined;
      }

      const redirectData = JSON.parse(data) as RedirectData;

      // Validate hostname matches
      if (redirectData.hostname !== hostname) {
        this.clearStoredRedirectUrl(hostname);
        return undefined;
      }

      // Check expiry
      if (Date.now() - redirectData.timestamp > maxAgeMs) {
        this.clearStoredRedirectUrl(hostname);
        return undefined;
      }

      return redirectData.url;
    } catch {
      return undefined;
    }
  }

  /**
   * Clear stored redirect URL
   */
  clearStoredRedirectUrl(hostname: string = window.location.hostname): void {
    try {
      const key = `${OtdsSso.REDIRECT_URL_PREFIX}${hostname}`;
      localStorage.removeItem(key);
    } catch {
      // localStorage unavailable
    }
  }

  /**
   * Handle the complete SSO return flow
   *
   * Convenience method that handles the full flow when returning from OTDS:
   * 1. Clears the pending redirect flag
   * 2. Checks for errors
   * 3. Extracts the token
   * 4. Clears the URL hash
   *
   * @returns Object with token, error info, and whether auth failed silently
   */
  handleReturn(): {
    token: string | null;
    redirectUrl?: string;
    error?: SsoErrorResult;
    authFailedSilently: boolean;
  } {
    const wasPending = this.hasPendingRedirect();
    this.clearPendingRedirect();

    // Check for error first
    const error = this.checkForError();
    if (error.hasError) {
      this.clearUrlHash();
      return { token: null, error, authFailedSilently: false };
    }

    // Extract token
    const result = this.extractToken();

    if (result.token) {
      this.clearUrlHash();
      this.clearStoredRedirectUrl();
      return { ...result, authFailedSilently: false };
    }

    // No token and no error - check if we were redirected
    // If wasPending is true, OTDS returned without token or error = silent failure
    return {
      token: null,
      authFailedSilently: wasPending,
    };
  }
}
