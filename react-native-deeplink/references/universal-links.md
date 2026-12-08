# Universal Links (iOS) + App Links (Android) — Full Reference

Based on real implementations in:
- **a sports-streaming app**: `associatedDomains` + notification-driven links
- **lolerflow**: `intentFilters` + `assetlinks.json` in web project

---

## What Universal Links / App Links do

When a user taps an `https://` link on a device that has your app installed, the OS intercepts it and opens your app directly instead of the browser — but only if the app and domain are verified against each other.

- **iOS**: Verified via `apple-app-site-association` (AASA) file hosted on your domain
- **Android**: Verified via `assetlinks.json` file hosted on your domain

Schema links (`myapp://`) remain as the fallback for cases where the web verification hasn't fired (simulators, first installs, low-connectivity).

---

## app.json — full web-based config

```json
{
  "expo": {
    "scheme": "myapp",
    "ios": {
      "bundleIdentifier": "com.myapp",
      "associatedDomains": [
        "applinks:yourdomain.com",
        "applinks:www.yourdomain.com"
      ]
    },
    "android": {
      "package": "com.myapp",
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [
            { "scheme": "https", "host": "yourdomain.com", "pathPrefix": "/verify-email" },
            { "scheme": "https", "host": "yourdomain.com", "pathPrefix": "/reset-password" },
            { "scheme": "https", "host": "yourdomain.com", "pathPrefix": "/invite" }
          ],
          "category": ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  }
}
```

`autoVerify: true` generates `android:autoVerify="true"` in AndroidManifest.xml automatically — Expo handles this, no manual native file edit needed.

---

## Web verification files

Both files live in your **web project** (not the mobile repo). They are not part of the app bundle.

| Platform | Filename | Path in web project | Served URL |
|---|---|---|---|
| iOS | `apple-app-site-association` | `public/.well-known/apple-app-site-association` | `https://yourdomain.com/.well-known/apple-app-site-association` |
| Android | `assetlinks.json` | `public/.well-known/assetlinks.json` | `https://yourdomain.com/.well-known/assetlinks.json` |

> The AASA file has **no file extension**. Servers must return `Content-Type: application/json` for both files.

---

## AASA file (iOS) — `public/.well-known/apple-app-site-association`

```json
{
  "applinks": {
    "apps": [],
    "details": [
      {
        "appID": "TEAM_ID.com.myapp",
        "paths": [
          "/verify-email",
          "/reset-password",
          "/invite*",
          "/m/*"
        ]
      }
    ]
  }
}
```

- `TEAM_ID` is your Apple Developer Team ID (10-char alphanumeric, found in Apple Developer portal)
- `paths` must match the URL paths registered in `associatedDomains` routes
- Use `*` wildcard for dynamic segments: `/media/*` matches `/media/123`, `/media/abc`

---

## assetlinks.json (Android) — `public/.well-known/assetlinks.json`

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.myapp",
      "sha256_cert_fingerprints": [
        "AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34:56:78"
      ]
    }
  }
]
```

Get the SHA256 fingerprint from your keystore:
```bash
# From your release keystore
keytool -list -v -keystore release.keystore -alias your_key_alias

# From EAS — download the keystore first, or use:
eas credentials
```

---

## How to verify backend has deployed the files

Run these after asking the backend/web team to deploy:

```bash
# Both should return: HTTP/2 200 + content-type: application/json
curl -I https://yourdomain.com/.well-known/apple-app-site-association
curl -I https://yourdomain.com/.well-known/assetlinks.json

# Validate the JSON is well-formed (no parse errors = file is valid)
curl -s https://yourdomain.com/.well-known/apple-app-site-association | python3 -m json.tool
curl -s https://yourdomain.com/.well-known/assetlinks.json | python3 -m json.tool
```

If `curl -I` returns 404 → file not deployed yet.
If JSON parse fails → file format is wrong (trailing comma, missing bracket, etc.).

**Online validators:**
- iOS AASA: https://branch.io/resources/aasa-validator/
- Android App Links: https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://yourdomain.com&relation=delegate_permission/common.handle_all_urls

---

## App folder structure — match web routes exactly

Expo Router generates routes from the `app/` file tree. The deep link URL path must map directly to a file:

```
app/
├── verify-email.tsx        ← https://yourdomain.com/verify-email?token=...
├── reset-password.tsx      ← https://yourdomain.com/reset-password#access_token=...
├── invite.tsx              ← https://yourdomain.com/invite?code=...
├── m/
│   └── [mediaId].tsx       ← https://yourdomain.com/m/123
```

If the backend sends `https://yourdomain.com/verify-email`, the file must be `app/verify-email.tsx` (or `app/verify-email/index.tsx`). Mismatch = link opens browser instead of app screen.

---

## Extracting params in route handlers

### Query params (custom backend / Firebase)
```tsx
// app/verify-email.tsx
// URL: https://yourdomain.com/verify-email?token=abc123&email=user@email.com
import { useLocalSearchParams } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

export default function VerifyEmailScreen() {
  const { token, email } = useLocalSearchParams<{ token: string; email: string }>();

  useEffect(() => {
    if (!token || !email) return;
    verifyEmail({ token, email })
      .then(() => router.replace('/(auth)/login'))
      .finally(() => SplashScreen.hideAsync());
  }, [token, email]);

  return <LoadingScreen />;
}
```

### Hash fragment (Supabase)
```tsx
// app/reset-password.tsx
// URL: https://yourdomain.com/reset-password#access_token=eyJ...&type=recovery
import { useLinkingURL } from 'expo-linking';

export default function ResetPasswordScreen() {
  const url = useLinkingURL();

  useEffect(() => {
    if (!url) return;
    const hash = url.includes('#') ? url.split('#')[1] : '';
    const accessToken = new URLSearchParams(hash).get('access_token') ?? '';
    tokenStore.setAccessToken(accessToken);
    SplashScreen.hideAsync();
  }, [url]);

  return <Redirect href="/(auth)/new-password" />;
}
```

---

## Notification-driven deep links (from a sports-streaming app)

When a push notification carries a deep link payload, open it programmatically:

```ts
// lib/services/NotificationService.ts
import { Linking } from 'react-native';

private async handleDeepLink(data: NotificationPayload['data']): Promise<void> {
  const { type, id } = data;
  let url = '';

  switch (type) {
    case 'media':   url = `myapp://media/${id}`; break;
    case 'article': url = `myapp://insights/${id}`; break;
    case 'live':    url = `myapp://media/${id}`; break;
    default: return;
  }

  // Always guard with canOpenURL before openURL
  const canOpen = await Linking.canOpenURL(url);
  if (canOpen) await Linking.openURL(url);
}
```

---

## Web share URL utility

When sharing content from the app, generate web URLs (not schema URLs) so the link works for users who don't have the app installed:

```ts
// lib/utils/share-url.ts
export function getShareUrl(path: 'media' | 'article', idOrSlug: string): string {
  const base = process.env.EXPO_PUBLIC_WEB_BASE_URL;
  if (path === 'media') return `${base}/m/${idOrSlug}`;
  return `${base}/articles?insight=${encodeURIComponent(idOrSlug)}`;
}
```

---

## Testing checklist

| Test | How |
|---|---|
| iOS Universal Links (cold start) | Kill app → tap link in Notes or Safari → should open app |
| iOS Universal Links (warm start) | App in background → tap link → should open app |
| Android App Links (cold start) | Kill app → tap link in Chrome → should open app directly (not chooser) |
| Schema fallback | Use `myapp://path` link in simulator |
| AASA deployed correctly | `curl -I` returns 200, JSON valid |
| assetlinks.json deployed | `curl -I` returns 200, JSON valid |
| Correct route opens | Check the screen that loads, not just that the app opens |
| Token stored correctly | Check store after link handles Supabase hash token |
| Splash screen dismissed | No stuck splash after deep link processing |

**Simulator limitation:** Universal Links and App Links do **not** work in iOS Simulator or Android Emulator. Always test on a physical device with a production or TestFlight/internal testing build.

---

## Common mistakes

| Mistake | Fix |
|---|---|
| `assetlinks.json` in mobile repo | It must be hosted on the web server — mobile repo only has app.json config |
| AASA file has `.json` extension | Must be named exactly `apple-app-site-association` with no extension |
| Wrong Team ID in AASA | `TEAM_ID` is from Apple Developer portal, not app bundle prefix |
| Testing Universal Links on simulator | Use physical device only |
| `intentFilters` without `autoVerify: true` | Android won't verify domain ownership — links open in browser chooser |
| App folder path doesn't match web URL path | Expo Router file path must match the URL path segment exactly |
| Query params for Supabase tokens | Supabase uses hash fragments (`#`), not query params (`?`) |
