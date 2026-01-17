/**
 * OTDS SSO Configuration
 */
export interface OtdsConfig {
  /** OTDS server URL (e.g., https://otds.example.com/otdsws) */
  otdsUrl: string;
  /** OAuth client ID registered in OTDS */
  clientId: string;
  /** Redirect URI - where OTDS returns the user after authentication */
  redirectUri: string;
}

/**
 * Result of token extraction from URL hash
 */
export interface TokenExtractionResult {
  /** The access token, or null if not found */
  token: string | null;
  /** Stored redirect URL to navigate to after authentication */
  redirectUrl?: string;
}

/**
 * OAuth error returned by OTDS in URL hash
 */
export interface OAuthError {
  /** Error code (e.g., 'access_denied', 'invalid_request') */
  error: string;
  /** Human-readable error description */
  errorDescription?: string;
}

/**
 * Result of checking for SSO errors in URL
 */
export interface SsoErrorResult {
  hasError: boolean;
  error?: string;
  description?: string;
}

/**
 * Stored redirect data for deep link protection
 */
export interface RedirectData {
  /** The original URL path the user was trying to access */
  url: string;
  /** Timestamp when the redirect was stored */
  timestamp: number;
  /** Hostname where the redirect was stored (for validation) */
  hostname: string;
}
