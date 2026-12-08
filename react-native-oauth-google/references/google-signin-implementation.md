# Google Sign-In — Full Implementation Reference

Based on real implementation in `platforms/native` of an OTT streaming app.

---

## Prerequisites Checklist

- [ ] Google Cloud project exists (or Firebase project — they share credentials)
- [ ] OAuth 2.0 Client ID created: **Web application** type → `webClientId`
- [ ] OAuth 2.0 Client ID created: **iOS** type with bundle identifier → `iosClientId`
- [ ] Firebase project has both iOS and Android apps registered
- [ ] `GoogleService-Info.plist` downloaded and placed in project root
- [ ] `google-services.json` downloaded and placed in project root
- [ ] EAS project configured (`eas.json` exists, `extra.eas.projectId` set in `app.config.ts`)
- [ ] `@react-native-google-signin/google-signin` installed
- [ ] `expo-build-properties` installed
- [ ] `expo-secure-store` installed

---

## Google Cloud Console Setup

1. Go to Google Cloud Console → **APIs & Services** → **Credentials**
2. Click **Create Credentials** → **OAuth 2.0 Client ID**
3. Create **Web application** type:
   - Name: e.g. "My App Web"
   - No redirect URIs needed for mobile
   - Copy the **Client ID** → this is your `webClientId` / `EXPO_PUBLIC_APP_GOOGLE_WEB_CLIENT_ID`
4. Create **iOS** type:
   - Name: e.g. "My App iOS"
   - Bundle ID: matches `ios.bundleIdentifier` in `app.config.ts`
   - Copy the **Client ID** → this is your `iosClientId` / `EXPO_PUBLIC_APP_IOS_CLIENT_ID`
   - The string before `.apps.googleusercontent.com` (e.g. `123456789012-abc123`) is the prefix for `iosUrlScheme`

> **iosUrlScheme format**: `com.googleusercontent.apps.{NUMERIC_PREFIX}` — e.g. `com.googleusercontent.apps.123456789012-abcdefghijklmnopqrstuvwxyz012345`

---

## Full app.config.ts Plugin Configuration

```ts
plugins: [
  // Google Sign-In — writes URL scheme to Info.plist automatically
  ['@react-native-google-signin/google-signin', {
    iosUrlScheme: 'com.googleusercontent.apps.YOUR_IOS_CLIENT_ID_PREFIX',
  }],

  // Required for iOS build — without this the linker fails
  ['expo-build-properties', {
    ios: {
      useFrameworks: 'static',
    },
  }],
],
ios: {
  googleServicesFile: './GoogleService-Info.plist',  // project root, not ios/
},
android: {
  googleServicesFile: './google-services.json',      // project root, not android/
},
```

---

## Supabase Client Setup

**`lib/config/supabase/supabase.config.ts`**
```ts
import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';

export default createClient(
  process.env.EXPO_PUBLIC_APP_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_APP_SUPABASE_ANON_KEY!,
  {
    auth: {
      autoRefreshToken: false,  // set to true in production
      flowType: 'pkce',         // required for mobile OAuth
    },
  },
);

// Production-recommended config:
// {
//   auth: {
//     autoRefreshToken: true,
//     persistSession: true,
//     detectSessionInUrl: false,  // disable for React Native
//     flowType: 'pkce',
//   },
// }
```

`react-native-url-polyfill/auto` must be the **first import** — Supabase uses URL parsing internally.

---

## Token Management

**`lib/config/auth/token-management.ts`**
```ts
import { tokenKeys } from '~/lib/constants/token-keys';
import * as SecureStore from 'expo-secure-store';

class TokenService {
  private static TOKEN_KEY = tokenKeys.TOKEN_KEY;
  private static REFRESH_TOKEN_KEY = tokenKeys.REFRESH_TOKEN_KEY;

  static async setToken(token: string) {
    await SecureStore.setItemAsync(TokenService.TOKEN_KEY, token);
  }

  static async getToken(): Promise<string | null> {
    return await SecureStore.getItemAsync(TokenService.TOKEN_KEY);
  }

  static async setRefreshToken(token: string) {
    await SecureStore.setItemAsync(TokenService.REFRESH_TOKEN_KEY, token);
  }

  static async getRefreshToken(): Promise<string | null> {
    return await SecureStore.getItemAsync(TokenService.REFRESH_TOKEN_KEY);
  }

  static async clearTokens() {
    await SecureStore.deleteItemAsync(TokenService.TOKEN_KEY);
    await SecureStore.deleteItemAsync(TokenService.REFRESH_TOKEN_KEY);
  }
}

export default TokenService;
```

**`lib/constants/token-keys.ts`**
```ts
export const tokenKeys = {
  TOKEN_KEY: 'authToken',
  REFRESH_TOKEN_KEY: 'refreshToken',
} as const;
```

`expo-secure-store` uses the iOS Keychain and Android Keystore — tokens are hardware-protected.

---

## Social Create-User Mutation

**`lib/services/auth/use-auth.service.ts`** (relevant excerpt)
```ts
export function useSocialCreateUser() {
  return useMutation<{ message: string; isNewUser: boolean }, Error, string>({
    mutationFn: async (token: string) => {
      const response = await fetchClient.post(
        '/auth/create-user',
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Origin: env.APP_WEB_PUBLIC_URL,
          },
        },
      );
      return response; // { isNewUser: boolean, message: string }
    },
  });
}
```

Called with the **Supabase JWT access token** — not the raw Google ID token. The backend verifies the Supabase JWT and creates the user record if new.

---

## EAS Build Notes

After adding `@react-native-google-signin/google-signin` to plugins:

```bash
# Run a new EAS build — the plugin adds native code, OTA update won't work
npx eas build --platform ios
npx eas build --platform android

# For development builds (faster iteration):
npx eas build --profile development --platform ios
```

Store `GoogleService-Info.plist` securely:
```bash
# Add to .gitignore
echo "GoogleService-Info.plist" >> .gitignore
echo "google-services.json" >> .gitignore

# For CI/EAS: store via EAS Secrets or provide during build
eas secret:create --scope project --name GOOGLE_SERVICE_INFO_PLIST --type file --value ./GoogleService-Info.plist
```

---

## Error Codes Reference

| Code | Meaning | Recommended action |
|---|---|---|
| `SIGN_IN_CANCELLED` | User dismissed the Google dialog | Silent — no toast |
| `IN_PROGRESS` | Sign-in already in progress (double-tap) | Silent — debounce the button |
| `PLAY_SERVICES_NOT_AVAILABLE` | Android: Play Services not installed/outdated | SDK shows update dialog if `showPlayServicesUpdateDialog: true` |

---

## Platform Quirks — iOS Nonce (v16.x)

**Issue:** `@react-native-google-signin/google-signin` v16.x does not expose a `nonce` parameter to the iOS native `GIDSignIn` call. Supabase's `signInWithIdToken` requires a nonce on iOS for token verification security — without it the call fails on iOS. Android works without nonce (Google's Android SDK handles verification differently).

**Fix:** Requires two parts:

1. **Native patch** — `patches/@react-native-google-signin%2Fgoogle-signin@16.1.2.patch` modifies `ios/RNGoogleSignin.mm` to accept and forward a `nonce` option:
   ```objc
   NSString* nonce = options[@"nonce"];
   if (nonce) {
     [GIDSignIn.sharedInstance signInWithPresentingViewController:... nonce:nonce completion:...];
   } else {
     [GIDSignIn.sharedInstance signInWithPresentingViewController:... completion:...];
   }
   ```
   Register in root `package.json`:
   ```json
   "patchedDependencies": {
     "@react-native-google-signin/google-signin@16.1.2": "patches/@react-native-google-signin%2Fgoogle-signin@16.1.2.patch"
   }
   ```

2. **JS hook** — pass nonce only on iOS:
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

**Version:** Use `^16.1.2` + patch. Do not upgrade to v17.x+ without verifying native nonce support is built in.

---

## Common Mistakes

| Mistake | Fix |
|---|---|
| `GoogleService-Info.plist` placed in `ios/` subfolder | Must be in project root next to `app.config.ts` |
| `iosUrlScheme` missing from plugins config | URL scheme not written to `Info.plist` — sign-in returns then fails silently on iOS |
| `expo-build-properties` with `useFrameworks: 'static'` missing | iOS build fails with a use_frameworks linker error |
| Testing Google Sign-In in Expo Go | Requires a development build — Expo Go won't work |
| Committing `GoogleService-Info.plist` to git | Contains OAuth secrets — exclude via `.gitignore`, use EAS Secrets |
| `autoRefreshToken: false` kept in production | Tokens expire and users get logged out — set to `true` for production |
| Using `configure()` inside a `useEffect` | May not run before `signIn()` is called — call it synchronously in hook body |
