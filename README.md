# OTDS Browser SSO Example

A minimal TypeScript library demonstrating seamless Single Sign-On authentication with OpenText Directory Services (OTDS) using the OAuth 2.0 implicit grant flow.

## Overview

This library implements **seamless SSO** - users never see a login page. The flow is:

1. User navigates to your application
2. Application automatically redirects to OTDS
3. OTDS authenticates via existing session (Kerberos, SAML, etc.) - no user interaction
4. OTDS redirects back with access token in URL hash
5. Application extracts token and shows content - user is already logged in

The entire authentication happens transparently. From the user's perspective, they just open the app and they're in.

## Installation

```bash
npm install
```

## Usage

### Seamless SSO (Recommended)

Run this on every page load - authentication happens automatically:

```typescript
import { OtdsSso } from './src/otds-sso.js';

const sso = new OtdsSso({
  otdsUrl: 'https://otds.example.com/otdsws',
  clientId: 'my-application',
  redirectUri: window.location.origin + window.location.pathname
});

function handleAuthentication() {
  // Check if returning from OTDS
  const result = sso.handleReturn();

  if (result.token) {
    // Authenticated - show your app
    initializeApp(result.token);
    return;
  }

  if (result.error?.hasError) {
    // OTDS returned an error
    showError(result.error.error, result.error.description);
    return;
  }

  if (result.authFailedSilently) {
    // OTDS returned without token - user may not have access
    showError('Authentication failed');
    return;
  }

  // No token - redirect to OTDS (happens automatically, user won't see this)
  sso.redirectToLogin();
}

// Run on page load
handleAuthentication();
```

### Deep Link Protection

When a user bookmarks or shares a URL to a specific page:

```typescript
// In your auth guard or route handler
if (!isAuthenticated) {
  // Store where they were trying to go
  sso.storeRedirectUrl(window.location.pathname);
  sso.redirectToLogin();
}

// After authentication
const result = sso.handleReturn();
if (result.token && result.redirectUrl) {
  // Take them to their original destination
  window.location.href = result.redirectUrl;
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
| `redirectToLogin()` | Redirects browser to OTDS |
| `extractToken()` | Extracts access token from URL hash |
| `checkForError(hash?)` | Checks for OAuth error in URL hash |
| `clearUrlHash()` | Removes hash from URL without affecting history |
| `handleReturn()` | Complete flow handler for OTDS return |
| `storeRedirectUrl(url)` | Stores URL for post-auth redirect |
| `getStoredRedirectUrl()` | Retrieves stored redirect URL |

## Seamless SSO Flow

```
┌─────────┐                    ┌──────┐                    ┌──────────┐
│  User   │                    │ OTDS │                    │ Your App │
└────┬────┘                    └──┬───┘                    └────┬─────┘
     │                            │                             │
     │  1. Navigate to app        │                             │
     │ ─────────────────────────────────────────────────────────→│
     │                            │                             │
     │  2. Auto-redirect to OTDS  │                             │
     │ ←────────────────────────────────────────────────────────┤
     │ ──────────────────────────→│                             │
     │                            │                             │
     │  3. OTDS authenticates     │                             │
     │    (via Kerberos/SAML -    │                             │
     │     no user interaction)   │                             │
     │ ←─────────────────────────→│                             │
     │                            │                             │
     │  4. Redirect back          │                             │
     │ ←──────────────────────────│                             │
     │  #access_token=xxx         │                             │
     │ ─────────────────────────────────────────────────────────→│
     │                            │                             │
     │  5. App shows content      │                             │
     │ ←────────────────────────────────────────────────────────┤
     │                            │                             │
     │  User is logged in - never saw a login page              │
```

## Security Considerations

### Token in URL Hash

The implicit grant flow returns the token in the URL hash fragment (`#access_token=xxx`). The hash is:
- Not sent to servers in HTTP requests
- Visible in browser until cleared
- Potentially visible in browser history

**The library automatically clears the hash** after extracting the token via `handleReturn()`.

### Loop Protection

If OTDS fails to authenticate (user not registered, server error, etc.), it may return without a token or error. The library tracks redirect attempts via sessionStorage to prevent infinite redirect loops.

### Redirect URL Validation

Stored redirect URLs are validated:
- Must match current hostname
- Expire after 1 minute
- Cleared after use

## Testing

```bash
npm test
```

## OTDS Configuration

Register your application in OTDS Admin:

1. Navigate to OAuth Clients
2. Create a new client:
   - **Client ID**: Your chosen identifier
   - **Grant Type**: Implicit
   - **Redirect URI**: Your application URL

## License

MIT
