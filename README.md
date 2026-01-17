# OTDS Browser SSO Example

A minimal TypeScript library demonstrating OpenText Directory Services (OTDS) Single Sign-On authentication using the OAuth 2.0 implicit grant flow in browser applications.

## Overview

This library provides a simple interface for authenticating users via OTDS in browser-based applications. It implements the OAuth 2.0 implicit grant flow where:

1. The browser redirects to OTDS login page
2. User authenticates with OTDS
3. OTDS redirects back with an access token in the URL hash fragment
4. The application extracts the token and uses it for API calls

## Installation

```bash
npm install
```

## Usage

### Basic Usage

```typescript
import { OtdsSso } from './src/otds-sso.js';

const sso = new OtdsSso({
  otdsUrl: 'https://otds.example.com/otdsws',
  clientId: 'my-application',
  redirectUri: 'https://myapp.example.com'
});

// On page load, check if we're returning from OTDS
const result = sso.handleReturn();

if (result.token) {
  // Authentication successful - use the token
  console.log('Authenticated with token:', result.token);

  // Navigate to original URL if available
  if (result.redirectUrl) {
    window.location.href = result.redirectUrl;
  }
} else if (result.error?.hasError) {
  // OTDS returned an error
  console.error('SSO Error:', result.error.error, result.error.description);
} else if (result.authFailedSilently) {
  // OTDS returned without token or error (e.g., user cancelled)
  console.error('SSO authentication failed');
} else {
  // No token found - redirect to OTDS login
  sso.redirectToLogin();
}
```

### Deep Link Protection

Store the user's intended URL before redirecting to SSO:

```typescript
// In your auth guard or route handler
if (!isAuthenticated) {
  sso.storeRedirectUrl(window.location.pathname);
  sso.redirectToLogin();
}

// After authentication
const result = sso.handleReturn();
if (result.token && result.redirectUrl) {
  // Redirect to original URL
  window.location.href = result.redirectUrl;
}
```

### Manual Flow Control

For more control over the authentication flow:

```typescript
// Check for errors first
const error = sso.checkForError();
if (error.hasError) {
  displayError(error.error, error.description);
  return;
}

// Extract token
const { token, redirectUrl } = sso.extractToken();
if (token) {
  // Clear token from URL (security best practice)
  sso.clearUrlHash();

  // Use the token
  authenticateUser(token);
}
```

## API Reference

### `OtdsSso`

#### Constructor

```typescript
new OtdsSso(config: OtdsConfig)
```

| Parameter | Type | Description |
|-----------|------|-------------|
| `config.otdsUrl` | `string` | OTDS server URL (e.g., `https://otds.example.com/otdsws`) |
| `config.clientId` | `string` | OAuth client ID registered in OTDS |
| `config.redirectUri` | `string` | Redirect URI where OTDS returns the user |

#### Methods

| Method | Description |
|--------|-------------|
| `buildLoginUrl()` | Returns the OTDS login URL with OAuth parameters |
| `redirectToLogin()` | Redirects browser to OTDS login page |
| `extractToken()` | Extracts access token from URL hash |
| `extractTokenFromHash(hash)` | Extracts token from a specific hash string |
| `checkForError(hash?)` | Checks for OAuth error in URL hash |
| `clearUrlHash()` | Removes hash from URL without affecting history |
| `handleReturn()` | Complete flow handler for OTDS return |
| `hasPendingRedirect()` | Checks if there's a pending SSO redirect |
| `clearPendingRedirect()` | Clears the pending redirect flag |
| `storeRedirectUrl(url, hostname?)` | Stores URL for post-auth redirect |
| `getStoredRedirectUrl(hostname?, maxAgeMs?)` | Retrieves stored redirect URL |
| `clearStoredRedirectUrl(hostname?)` | Clears stored redirect URL |

## OAuth Flow

```
┌─────────┐                    ┌──────┐                    ┌──────────┐
│ Browser │                    │ OTDS │                    │ Your App │
└────┬────┘                    └──┬───┘                    └────┬─────┘
     │                            │                             │
     │  1. User clicks login      │                             │
     │ ←──────────────────────────┼─────────────────────────────┤
     │                            │                             │
     │  2. Redirect to OTDS       │                             │
     │ ──────────────────────────→│                             │
     │  ?response_type=token      │                             │
     │  &client_id=xxx            │                             │
     │  &redirect_uri=xxx         │                             │
     │                            │                             │
     │  3. User authenticates     │                             │
     │ ←─────────────────────────→│                             │
     │                            │                             │
     │  4. Redirect back          │                             │
     │ ←──────────────────────────│                             │
     │  #access_token=xxx         │                             │
     │                            │                             │
     │  5. Extract token          │                             │
     │ ─────────────────────────────────────────────────────────→│
     │                            │                             │
     │  6. Clear URL hash         │                             │
     │ ←────────────────────────────────────────────────────────┤
     │                            │                             │
```

## Security Considerations

### Token Exposure

The implicit grant flow exposes the access token in the URL hash fragment. While this is by design (the hash is not sent to servers), the token may be visible in:

- Browser history (until cleared)
- Shoulder surfing
- Browser extensions with page access

**Mitigations:**
- Call `clearUrlHash()` immediately after extracting the token
- Use short-lived tokens
- Consider using the authorization code flow with PKCE for higher security requirements

### Redirect URL Validation

The library stores redirect URLs with hostname validation and expiry:

- URLs must match the current hostname
- Stored URLs expire after 1 minute (configurable)
- Only relative paths are recommended

### Loop Protection

The `hasPendingRedirect()` mechanism prevents infinite redirect loops when OTDS fails silently (returns without token or error).

## Testing

```bash
npm test
```

## Configuration

### OTDS Client Registration

Before using this library, register your application in OTDS:

1. Log into OTDS Admin
2. Navigate to OAuth Clients
3. Create a new client with:
   - Client ID: Your chosen identifier
   - Grant Type: Implicit
   - Redirect URI: Your application URL

## License

MIT
