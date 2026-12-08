---
name: react-native-oauth-google
description: Set up Google Sign-In in Expo apps using @react-native-google-signin/google-signin with Supabase, Firebase, or a custom backend. Always scans the repo first, then asks about credentials and routing before writing any code.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, oauth, google-signin, supabase, authentication, eas]
---

# Google Sign-In Setup (Expo — Managed Workflow / EAS Build)

---

## Step 0: Repo Scan — Always Do This First (no prompt needed)

Before asking the user anything, read these files to detect existing Google Sign-In setup:

| File to read | What to look for |
|---|---|
| `app.config.ts` / `app.json` | `@react-native-google-signin/google-signin` in `plugins` with `iosUrlScheme`; `ios.googleServicesFile`; `android.googleServicesFile` |
| `package.json` | `@react-native-google-signin/google-signin`, `@supabase/supabase-js`, `expo-secure-store` |
| `lib/services/auth/` or similar | Existing `useGoogleSignIn` hook or `GoogleSignin.configure()` call |
| `.env` / `.env.example` | `EXPO_PUBLIC_APP_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_APP_IOS_CLIENT_ID` |
| Project root | `GoogleService-Info.plist` (iOS), `google-services.json` (Android) |

**If implementation already exists:** Summarize what's found, ask what the user wants to change or add. Do not re-implement.

**If NOT found:** Proceed with Q1.

---

## Onboarding Questions — Ask Before Writing Any Code

### Q1: Auth Backend
> "Which auth backend will receive the Google ID token — **Supabase**, Firebase, or a **custom backend**?"

- **Supabase** → use `supabase.auth.signInWithIdToken({ provider: 'google', token: idToken })`
- **Firebase** → use `firebase.auth().signInWithCredential(GoogleAuthProvider.credential(idToken))`
- **Custom backend** → POST idToken to your own endpoint for server-side verification

---

### Q2: Google Cloud Credentials
> "Do you have your **Google Web Client ID** and **iOS Client ID** ready from Google Cloud Console → APIs & Services → Credentials?"

- **Yes** → proceed to Q3
- **Not yet** → walk through: Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID. Create **two**: one type "Web application" (gives `webClientId`), one type "iOS" with your bundle identifier (gives `iosClientId`). The numeric prefix of the iOS Client ID becomes your `iosUrlScheme`.

---

### Q3: Firebase Service Files
> "Do you have `GoogleService-Info.plist` (iOS) and `google-services.json` (Android) in the **project root** (same folder as `app.config.ts`)?"

- **Yes** → proceed to Q4
- **No / only one platform** → download from Firebase Console → Project Settings → Your Apps → select the platform → download config file. Place in project root (not in `ios/` or `android/` — Expo reads them from root during EAS Build).

---

### Q4: Custom User Creation Endpoint
> "After Google sign-in, does your app call a **custom backend endpoint** to create or fetch the user (e.g. `POST /auth/create-user`)? If yes, does it return `{ isNewUser: boolean }`?"

- **Yes, returns `isNewUser`** → include new-vs-returning user branch in hook
- **Yes, different response shape** → ask for the shape, then adapt
- **No, Supabase-only** → skip backend call, store tokens and route directly

---

### Q5: Post-Auth Routing
> "Where should the app route **new users** after Google sign-in? And where for **returning users**? (e.g. new → `/auth/preferences`, returning → `/`)"

Capture both destinations — these become the `router.replace()` targets.

---

## Pattern — Google Sign-In (Supabase backend)

See `references/google-signin-implementation.md` for full implementation details.

### Install
```bash
bun add @react-native-google-signin/google-signin
bun add expo-secure-store        # if not already installed
bun add expo-build-properties    # if not already installed
```

### app.config.ts additions
```ts
ios: {
  googleServicesFile: './GoogleService-Info.plist',
},
android: {
  googleServicesFile: './google-services.json',
},
plugins: [
  ['@react-native-google-signin/google-signin', {
    iosUrlScheme: 'com.googleusercontent.apps.YOUR_IOS_CLIENT_ID_PREFIX',
  }],
  ['expo-build-properties', {
    ios: { useFrameworks: 'static' },
  }],
]
```

### Env vars (.env.example)
```
EXPO_PUBLIC_APP_GOOGLE_WEB_CLIENT_ID=xxxxx.apps.googleusercontent.com
EXPO_PUBLIC_APP_IOS_CLIENT_ID=xxxxx.apps.googleusercontent.com
```

### `lib/services/auth/use-google-auth.service.ts`
```ts
import { useGetCurrentUser, useSocialCreateUser } from './use-auth.service';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import TokenService from '~/lib/config/auth/token-management';
import { showMessage } from 'react-native-flash-message';
import supabase from '~/lib/config/supabase/supabase.config';
import { router } from 'expo-router';

export const useGoogleSignIn = () => {
  // configure() called synchronously before every sign-in — not in useEffect
  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_APP_GOOGLE_WEB_CLIENT_ID,
    iosClientId: process.env.EXPO_PUBLIC_APP_IOS_CLIENT_ID,
  });

  const socialCreateUserMutation = useSocialCreateUser();
  const { mutateAsync: getCurrentUser, isPending: getCurrentUserLoading } = useGetCurrentUser();

  const signInWithGoogle = async () => {
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const userInfo = await GoogleSignin.signIn();

      if (!userInfo?.data?.idToken) return;

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: userInfo.data.idToken,
      });
      if (error) {
        showMessage({ message: 'Something went wrong while signing in with Google', type: 'danger' });
        return;
      }
      if (data?.session?.access_token && data?.session?.refresh_token) {
        await TokenService.setToken(data.session.access_token);
        await TokenService.setRefreshToken(data.session.refresh_token);
        const response = await socialCreateUserMutation.mutateAsync(data.session.access_token);
        if (response?.isNewUser) {
          router.replace('/auth/preferences');   // ← Q5 new-user destination
        } else {
          await getCurrentUser(data.session.access_token);
          router.replace('/');                    // ← Q5 returning-user destination
        }
      }
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) return;          // silent
      if (error.code === statusCodes.IN_PROGRESS) return;                // silent
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return; // SDK shows dialog
      showMessage({ message: 'Something went wrong while signing in with Google', type: 'danger' });
    }
  };

  const signOutWithGoogle = async () => {
    try {
      await GoogleSignin.signOut();
      await TokenService.clearTokens();
    } catch {
      showMessage({ message: 'Something went wrong while signing out with Google', type: 'danger' });
    }
  };

  return {
    signInWithGoogle,
    signOutWithGoogle,
    googleAuthLoading: socialCreateUserMutation.isPending || getCurrentUserLoading,
  };
};
```

### Component wiring
```tsx
const { signInWithGoogle, googleAuthLoading } = useGoogleSignIn();
<SocialButton provider="google" onPress={signInWithGoogle} disabled={googleAuthLoading} />
```

---

## Sign-Out & Delete-Account wiring (REQUIRED)

`GoogleSignin.signOut()` **must** be called on BOTH the app's logout flow and the delete-account flow — not just logout. Skipping it on delete-account leaves the native Google session cached, so the next "Sign in with Google" silently reuses the old Google account without showing the account picker (the user cannot switch accounts, and a deleted account appears to "come back").

**How it wires up:**

1. **Persist the login provider on sign-in.** When `signInWithGoogle` succeeds, record which provider was used (e.g. `setLoginProvider('google')` in a persisted auth store). Logout/delete read this back to know whether to call `signOutWithGoogle()`. Without it you'd call Google sign-out for email/Apple users too.

2. **Call `signOutWithGoogle()` in the logout flow**, gated on the persisted provider, BEFORE clearing local session/tokens:
   ```ts
   // inside useLogout mutationFn
   if (loginProvider === 'google') await signOutWithGoogle();
   if (loginProvider === 'apple')  await signOutWithApple(appleUserId);
   await api.logout();            // then revoke the backend session
   ```

3. **Call `signOutWithGoogle()` in the delete-account flow too**, same gate, BEFORE hitting the delete endpoint:
   ```ts
   // inside useDeleteAccount mutationFn
   if (loginProvider === 'google') await signOutWithGoogle();
   if (loginProvider === 'apple')  await signOutWithApple(appleUserId);
   await api.deleteAccount();
   ```

`signOutWithGoogle` itself must **never throw** — a failed native sign-out must not block logout/delete. Swallow the error (best-effort):
```ts
const signOutWithGoogle = async () => {
  try {
    await GoogleSignin.signOut();
  } catch {
    // best-effort — never block logout/delete on native sign-out
  }
};
```

> Both `useLogout` and `useDeleteAccount` call `useGoogleSignIn()` only to pull `signOutWithGoogle` — the hook's synchronous `GoogleSignin.configure()` makes that safe to reuse.

---

## Key Rules
- `GoogleSignin.configure()` must be called **synchronously in the hook body** (not in `useEffect`) — it runs before every sign-in attempt
- `hasPlayServices()` must precede `signIn()` on Android — safe to include on iOS too, it's a no-op
- `iosUrlScheme` = `com.googleusercontent.apps.{IOS_CLIENT_ID_PREFIX}` — Expo auto-writes this URL scheme to `Info.plist` during EAS Build; without it sign-in fails silently on iOS
- `GoogleService-Info.plist` and `google-services.json` must be in **project root** (next to `app.config.ts`), not in `ios/` or `android/`
- `expo-build-properties` with `ios.useFrameworks: 'static'` is a **hard requirement** — iOS builds fail without it
- Google Sign-In does **not** work in Expo Go — requires a development build
- After adding the plugin, a **new EAS build** is required (not an OTA update)
- Never commit `GoogleService-Info.plist` to git — use EAS Secrets or exclude via `.gitignore`
- `SIGN_IN_CANCELLED` and `IN_PROGRESS` error codes are **not errors** — handle silently, no toast
- `GoogleSignin.signOut()` MUST run on **both** logout AND delete-account (gated on the persisted `loginProvider === 'google'`) — see "Sign-Out & Delete-Account wiring". It must be best-effort (never throw) so it can't block the flow.

---

## Known Version Issues

### `@react-native-google-signin/google-signin` v16.x — iOS Nonce

**Version to use:** `^16.1.2` with a native patch (see below). Android works without the patch; iOS does not.

**Issue:** v16.x does not expose a `nonce` parameter through the JS `signIn()` call to the iOS native layer (`GIDSignIn`). Supabase requires a matching nonce to verify the Google ID token on iOS — without it, `signInWithIdToken` fails on iOS while Android works fine (Android's Google SDK handles token verification differently, so nonce is not required there).

**Fix:** Apply a native patch to `ios/RNGoogleSignin.mm` that adds nonce forwarding, and conditionally pass the nonce only on iOS in JS.

Patch registration in root `package.json`:
```json
"patchedDependencies": {
  "@react-native-google-signin/google-signin@16.1.2": "patches/@react-native-google-signin%2Fgoogle-signin@16.1.2.patch"
}
```

The patch adds an `if (nonce)` branch to `signInWithPresentingViewController:` in `RNGoogleSignin.mm` so the nonce is forwarded to `GIDSignIn` only when provided.

**Conditional nonce hook pattern** (iOS gets nonce, Android does not):
```ts
import { Platform } from 'react-native';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';

const rawNonce = randomUUID();
const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce);
const isIOS = Platform.OS === 'ios';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const userInfo = await (GoogleSignin.signIn as any)(isIOS ? { nonce: hashedNonce } : {});

const { data, error } = await supabase.auth.signInWithIdToken({
  provider: 'google',
  token: userInfo.data.idToken,
  ...(isIOS && { nonce: rawNonce }),
});
```

> Do NOT use v16.x without the patch — iOS sign-in will fail silently at the Supabase `signInWithIdToken` step. Do NOT upgrade to v17.x+ without verifying native nonce support is built in.
