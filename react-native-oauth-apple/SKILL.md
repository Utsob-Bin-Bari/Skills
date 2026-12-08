---
name: react-native-oauth-apple
description: Set up Apple Sign-In in Expo apps using expo-apple-authentication with Supabase or a custom backend. iOS only. Always scans the repo first, then asks about capabilities and routing before writing any code.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, oauth, apple-signin, supabase, authentication, ios]
---

# Apple Sign-In Setup (Expo — Managed Workflow / EAS Build)

---

## Step 0: Repo Scan — Always Do This First (no prompt needed)

Before asking the user anything, read these files to detect existing Apple Sign-In setup:

| File to read | What to look for |
|---|---|
| `app.config.ts` / `app.json` | `ios.usesAppleSignIn: true`; `'expo-apple-authentication'` in `plugins` array |
| `package.json` | `expo-apple-authentication`, `@supabase/supabase-js`, `expo-secure-store` |
| `lib/services/auth/` or similar | Existing `useAppleSignIn` hook or `AppleAuthentication.signInAsync()` call |
| Any sign-in screen component | `Platform.OS === 'ios'` guard around Apple button |

**If implementation already exists:** Summarize what's found, ask what the user wants to change or add. Do not re-implement.

**If NOT found:** Proceed with Q1.

---

## Onboarding Questions — Ask Before Writing Any Code

### Q1: Auth Backend
> "Which backend will receive the Apple identity token — **Supabase** or a **custom backend**?"

- **Supabase** → use `supabase.auth.signInWithIdToken({ provider: 'apple', token: identityToken })`
- **Custom backend** → POST `identityToken` to your JWT verification endpoint
- **Firebase** → requires additional server-side setup; Apple Sign-In + Firebase Auth needs a service account key for the token exchange. Confirm before proceeding.

---

### Q2: Apple Developer Capability
> "Has **Sign In with Apple** been enabled as a capability in your Apple Developer account for this app's bundle identifier?"

- **Yes** → proceed to Q3
- **Not sure / No** → check + enable: Apple Developer Console → Certificates, Identifiers & Profiles → Identifiers → select your App ID → edit → Capabilities → Sign In with Apple → Save. Note: `usesAppleSignIn: true` in `app.config.ts` writes the entitlement to the native project, but the **portal capability must also be enabled** independently — both are required.

---

### Q3: Custom User Creation Endpoint
> "After Apple sign-in, does your app call a **custom backend endpoint** to create or fetch the user (e.g. `POST /auth/create-user`)? If yes, does it return `{ isNewUser: boolean }`?"

- **Yes, returns `isNewUser`** → include new-vs-returning user branch in hook
- **Yes, different response shape** → ask for the shape, then adapt
- **No, Supabase-only** → store tokens and route directly

---

### Q4: Post-Auth Routing
> "Where should the app route **new users** after Apple sign-in? And where for **returning users**? (e.g. new → `/auth/preferences`, returning → `/`)"

Capture both destinations — these become the `router.replace()` targets.

---

## Pattern — Apple Sign-In (Supabase backend)

See `references/apple-signin-implementation.md` for full implementation details.

### Install
```bash
bun add expo-apple-authentication
bun add expo-secure-store    # if not already installed
```

### app.config.ts additions
```ts
ios: {
  usesAppleSignIn: true,   // writes com.apple.developer.applesignin entitlement
},
plugins: [
  'expo-apple-authentication',
]
```

### `lib/services/auth/use-apple-auth.service.ts`
```ts
import { useGetCurrentUser, useSocialCreateUser } from './use-auth.service';
import * as AppleAuthentication from 'expo-apple-authentication';
import TokenService from '~/lib/config/auth/token-management';
import { showMessage } from 'react-native-flash-message';
import supabase from '~/lib/config/supabase/supabase.config';
import { router } from 'expo-router';

export const useAppleSignIn = () => {
  const socialCreateUserMutation = useSocialCreateUser();
  const { mutateAsync: getCurrentUser, isPending: getCurrentUserLoading } = useGetCurrentUser();

  const signInWithApple = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      // Persist the stable Apple user id — signOutAsync() needs it later, and it is
      // only available here at sign-in time. Store it in your persisted auth store.
      setAppleUserId(credential.user);

      if (!credential.identityToken) {
        showMessage({ message: 'Something went wrong while signing in with Apple', type: 'danger' });
        return;
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error) {
        showMessage({ message: 'Something went wrong while signing in with Apple', type: 'danger' });
        return;
      }

      await TokenService.setToken(data?.session?.access_token);
      await TokenService.setRefreshToken(data?.session?.refresh_token);
      const response = await socialCreateUserMutation.mutateAsync(data?.session?.access_token);
      if (response?.isNewUser) {
        router.replace('/auth/preferences');   // ← Q4 new-user destination
      } else {
        await getCurrentUser(data?.session?.access_token);
        router.replace('/');                   // ← Q4 returning-user destination
      }
    } catch (e: any) {
      if (e.code === 'ERR_REQUEST_CANCELED') return; // silent — user tapped Cancel
      showMessage({ message: 'Something went wrong while signing in with Apple', type: 'danger' });
    }
  };

  // Pass the stored Apple user id (credential.user) captured at sign-in — NOT a
  // hardcoded string. Best-effort: never throw, so it can't block logout/delete.
  const signOutWithApple = async (appleUserId: string) => {
    if (!appleUserId) return;
    try {
      await AppleAuthentication.signOutAsync({ user: appleUserId });
    } catch {
      // best-effort — session may already be cleared; do not block the flow
    }
  };

  return {
    signInWithApple,
    signOutWithApple,
    appleAuthLoading: socialCreateUserMutation.isPending || getCurrentUserLoading,
  };
};
```

### Component wiring (iOS only — mandatory guard)
```tsx
const { signInWithApple, appleAuthLoading } = useAppleSignIn();

{Platform.OS === 'ios' && (
  <SocialButton provider="apple" onPress={signInWithApple} disabled={appleAuthLoading} />
)}
```

---

## Sign-Out & Delete-Account wiring (REQUIRED)

`AppleAuthentication.signOutAsync()` **must** be called on BOTH the app's logout flow and the delete-account flow — not just logout. Skipping it on delete-account leaves the native Apple credential state associated with the app, so the app's reported credential state stays stale for that Apple user.

**How it wires up:**

1. **Persist the Apple user id on sign-in.** `signOutAsync({ user })` requires the stable `credential.user` string — and Apple returns it ONLY at sign-in time. Store it (e.g. `setAppleUserId(credential.user)` in a persisted auth store) the moment `signInAsync` resolves. Also persist the login provider (e.g. `setLoginProvider('apple')`) so logout/delete know whether to call Apple sign-out. Without the stored id you cannot sign out later.

2. **Call `signOutWithApple(appleUserId)` in the logout flow**, gated on the persisted provider, BEFORE clearing local session/tokens:
   ```ts
   // inside useLogout mutationFn
   if (loginProvider === 'google') await signOutWithGoogle();
   if (loginProvider === 'apple')  await signOutWithApple(appleUserId);
   await api.logout();            // then revoke the backend session
   ```

3. **Call `signOutWithApple(appleUserId)` in the delete-account flow too**, same gate, BEFORE hitting the delete endpoint:
   ```ts
   // inside useDeleteAccount mutationFn
   if (loginProvider === 'google') await signOutWithGoogle();
   if (loginProvider === 'apple')  await signOutWithApple(appleUserId);
   await api.deleteAccount();
   ```

`signOutWithApple` must **never throw** — a failed native sign-out (e.g. session already cleared) must not block logout/delete. Read both `loginProvider` and the stored `appleUserId` from your persisted auth store; no-op when `appleUserId` is falsy.

> `signOutAsync` is client-side only — it does not revoke the server-side token. The backend logout/delete calls above (plus `TokenService.clearTokens()` / your session reset) complete the sign-out. See the full sequence in `references/apple-signin-implementation.md`.

---

## Key Rules
- Apple Sign-In is **iOS only** — always guard with `Platform.OS === 'ios'` before rendering the button and before calling `signInAsync`
- Apple provides `email` and `fullName` **only on the very first sign-in** — they are `null` on all subsequent sign-ins; store them immediately on first sign-in
- For returning users, use `data.session.user.email` from the Supabase session (not `credential.email`) — Supabase retains the email
- `ERR_REQUEST_CANCELED` = user tapped Cancel — **handle silently**, no toast
- `usesAppleSignIn: true` in `app.config.ts` is required — writes the `com.apple.developer.applesignin` entitlement to the native project
- `'expo-apple-authentication'` in `plugins[]` is also required — **both** config entries are needed
- Sign In with Apple capability must be **enabled in Apple Developer portal** for the app's bundle identifier (separate from the `app.config.ts` entitlement)
- Apple Sign-In does **not** work in Expo Go — requires a development build
- Apple sign-out (`signOutAsync`) is **client-side only** — it does not revoke the server-side token; also call `supabase.auth.signOut()` and `TokenService.clearTokens()` for a full sign-out
- `signOutAsync({ user })` needs the **stored `credential.user`** captured at sign-in (never a hardcoded string) — persist it on sign-in or you cannot sign out later
- `signOutAsync()` MUST run on **both** logout AND delete-account (gated on the persisted `loginProvider === 'apple'`) — see "Sign-Out & Delete-Account wiring". It must be best-effort (never throw) so it can't block the flow.
