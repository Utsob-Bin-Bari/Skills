# Apple Sign-In — Full Implementation Reference

Based on real implementation in `platforms/native` of an OTT streaming app.

---

## Prerequisites Checklist

- [ ] Apple Developer account with active membership
- [ ] Sign In with Apple capability enabled in Apple Developer portal for the app's bundle identifier
- [ ] `usesAppleSignIn: true` in `app.config.ts` under `ios`
- [ ] `'expo-apple-authentication'` added to `plugins` array in `app.config.ts`
- [ ] `expo-apple-authentication` installed
- [ ] `expo-secure-store` installed
- [ ] EAS project configured (`eas.json` exists)

---

## Apple Developer Portal Setup

1. Go to [developer.apple.com](https://developer.apple.com) → **Certificates, Identifiers & Profiles**
2. Click **Identifiers** → select your App ID (must match `ios.bundleIdentifier` in `app.config.ts`)
3. Click **Edit** (or the App ID name)
4. Under **Capabilities**, find **Sign In with Apple** → check the box → **Save**

> This step is separate from `usesAppleSignIn: true` in `app.config.ts`. Both are required — the portal capability must be enabled before the entitlement in the built app will work.

---

## Full app.config.ts additions

```ts
ios: {
  usesAppleSignIn: true,    // writes com.apple.developer.applesignin entitlement
  bundleIdentifier: 'com.yourapp.bundle',
  // ... other ios config
},
plugins: [
  'expo-apple-authentication',  // required alongside usesAppleSignIn
  // ... other plugins
],
```

Both entries are required. `usesAppleSignIn: true` adds the entitlement; the plugin handles the capability provisioning during EAS Build.

---

## The First-Sign-In Email & Full Name Problem

This is the most important gotcha with Apple Sign-In:

- **First sign-in only**: `credential.email` and `credential.fullName` are populated
- **All subsequent sign-ins**: both are `null` — Apple does not send them again

**What this means in practice:**

```ts
const credential = await AppleAuthentication.signInAsync({ ... });

// credential.email — only populated on FIRST sign-in
// credential.fullName?.givenName — only populated on FIRST sign-in
// credential.user — stable opaque identifier, always present
```

**Recommended approach:**
- Use `data.session.user.email` from the Supabase session for the email (Supabase stores it after first sign-in)
- If you need `fullName`, send `credential.fullName?.givenName` to your backend on first sign-in only:

```ts
const response = await socialCreateUserMutation.mutateAsync({
  token: data.session.access_token,
  firstName: credential.fullName?.givenName ?? undefined,
});
```

The backend can detect first sign-in from the `isNewUser` flag and store the name then.

---

## Supabase Client Setup

Same client configuration as Google Sign-In. See `../react-native-oauth-google/references/google-signin-implementation.md` — Section "Supabase Client Setup" for the full `lib/config/supabase/supabase.config.ts` implementation.

Key points:
- `flowType: 'pkce'` is required for mobile OAuth
- `react-native-url-polyfill/auto` must be the first import
- Set `autoRefreshToken: true` in production

---

## Token Management

Same `TokenService` class used for Google Sign-In. See `../react-native-oauth-google/references/google-signin-implementation.md` — Section "Token Management" for the full `lib/config/auth/token-management.ts` implementation.

---

## Social Create-User Mutation

Same `POST /auth/create-user` pattern as Google Sign-In. See `../react-native-oauth-google/references/google-signin-implementation.md` — Section "Social Create-User Mutation".

The Supabase JWT (`data.session.access_token`) is passed as the `Authorization: Bearer` header — the backend verifies it and creates/finds the user record.

---

## Platform Guard — iOS Only

```tsx
import { Platform } from 'react-native';

// In your sign-in screen:
{Platform.OS === 'ios' && (
  <SocialButton provider="apple" onPress={signInWithApple} disabled={appleAuthLoading} />
)}
```

Do **not** use `AppleAuthentication.isAvailableAsync()` as the render condition — it adds async complexity to the render path and is unnecessary in Expo managed workflow. `Platform.OS === 'ios'` is the correct guard.

`expo-apple-authentication` will throw if called on Android regardless of the guard, so the `Platform.OS` check in the render prevents the button from appearing, and you should also avoid calling `signInAsync` outside the `Platform.OS === 'ios'` branch.

---

## Full Sign-Out Sequence

Apple's `signOutAsync` is **client-side only** — it does not revoke the server-side token. A complete sign-out requires:

```ts
const signOutWithApple = async () => {
  try {
    // 1. Client-side Apple session
    await AppleAuthentication.signOutAsync({
      user: storedAppleUserId,  // the credential.user value stored at sign-in
    });
    // 2. Supabase session
    await supabase.auth.signOut();
    // 3. Stored tokens
    await TokenService.clearTokens();
  } catch (error) {
    // signOutAsync can fail if the session has already been cleared
    // still clear local state
    await supabase.auth.signOut();
    await TokenService.clearTokens();
  }
};
```

Store `credential.user` at sign-in time — it's the stable Apple user identifier needed for `signOutAsync`:

```ts
// At sign-in, after successful auth:
await SecureStore.setItemAsync('appleUserId', credential.user);
```

---

## EAS Build Notes

- Adding `usesAppleSignIn: true` and `expo-apple-authentication` plugin requires a **new EAS build** — OTA updates cannot change entitlements
- Testing on **physical iPhone** is recommended (more reliable than Simulator)
- Simulator supports Apple Sign-In if you're signed into iCloud on the Simulator
- TestFlight builds work for Apple Sign-In testing
- Apple Sign-In does **not** work in Expo Go

```bash
npx eas build --platform ios
# or for development:
npx eas build --profile development --platform ios
```

---

## Error Handling Reference

| Error code | Meaning | Recommended action |
|---|---|---|
| `ERR_REQUEST_CANCELED` | User tapped Cancel | Silent — no toast |
| `ERR_INVALID_RESPONSE` | Apple returned malformed credential | Show generic error toast |
| `ERR_REQUEST_FAILED` | Network or Apple server issue | Show "try again" toast |
| No error but `identityToken` is null | Edge case — credential without token | Show generic error, do not proceed with auth |

---

## Common Mistakes

| Mistake | Fix |
|---|---|
| Apple button shown on Android | `Platform.OS === 'ios'` guard is mandatory — `expo-apple-authentication` is iOS only |
| Not storing `email`/`fullName` immediately on first sign-in | Apple only provides them once — store on first sign-in via backend |
| Using `credential.email` for returning users | `null` after first sign-in — use `data.session.user.email` from Supabase instead |
| Missing `'expo-apple-authentication'` in `plugins[]` | Entitlement not written to native project during EAS Build |
| `usesAppleSignIn: true` without portal capability enabled | App crashes at sign-in with "Sign in with Apple is not available" |
| Testing in Expo Go | Apple Sign-In requires a development build |
| Expecting `signOutAsync` to revoke server-side token | Client-side only — also call `supabase.auth.signOut()` and clear tokens |
| Not storing `credential.user` at sign-in | Can't call `signOutAsync` later without the user identifier |
