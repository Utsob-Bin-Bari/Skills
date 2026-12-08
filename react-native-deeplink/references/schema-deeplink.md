# Schema-Based Deep Links — Full Implementation Reference

Based on the real implementation in a production booking app (`myapp://link/new-password#access_token=...`).

---

## app.json — minimum required config

```json
{
  "expo": {
    "name": "MyApp",
    "slug": "myapp",
    "scheme": "myapp",
    "ios": { "bundleIdentifier": "com.myapp" },
    "android": { "package": "com.myapp" }
  }
}
```

The `scheme` field registers `myapp://` as the custom URL protocol. Expo writes it to `Info.plist` and `AndroidManifest.xml` automatically during EAS Build — never edit those files directly.

---

## Folder structure

```
app/
├── link/
│   ├── _layout.tsx           ← Stack layout, no headers
│   ├── login.tsx             ← myapp://link/login
│   └── new-password.tsx      ← myapp://link/new-password#access_token=...
├── index.tsx                 ← cold-start router (auth guard + deep link yield)
└── _layout.tsx               ← root layout (splash + guard wired here)
lib/
├── hooks/
│   ├── use-deep-link-guard.hook.ts   ← blocks disallowed links
│   └── use-splash-manager.hook.ts    ← centralized splash hide
└── utils/
    └── deep-link.utils.ts            ← ALLOWED_PATHS whitelist
```

---

## `lib/utils/deep-link.utils.ts` — whitelist

```ts
const ALLOWED_PATHS = ['/link/login', '/link/new-password'] as const;

export function isAllowedDeepLink(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    // Normalise any custom scheme (myapp://) so new URL() can parse it
    const normalised = url.replace(/^[a-z][a-z0-9+\-.]*:\/\//i, 'https://placeholder/');
    const { pathname } = new URL(normalised);
    return ALLOWED_PATHS.some((p) => pathname.startsWith(p));
  } catch {
    return false;
  }
}
```

Every new deep link route must be added to `ALLOWED_PATHS`. Any URL not in the list is silently blocked with a `/+not-found` redirect.

---

## `lib/hooks/use-splash-manager.hook.ts`

```ts
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

const SPLASH_SCREEN_DELAY = 500; // ms — move to a shared constants file

export function useSplashManager() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Put token refresh or essential pre-load fetching here before setReady(true)
    const timer = setTimeout(() => setReady(true), SPLASH_SCREEN_DELAY);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
}
```

Splash is hidden exactly once, after the delay. **No other file calls `SplashScreen.hideAsync()`.**

---

## `lib/hooks/use-deep-link-guard.hook.ts`

```ts
import * as Linking from 'expo-linking';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { isAllowedDeepLink } from '~/lib/utils/deep-link.utils';

export function useDeepLinkGuard() {
  const router = useRouter();
  const blockedPending = useRef(false);

  // Cold-start: check the URL that launched the app
  useEffect(() => {
    const initialURL = Linking.getLinkingURL();
    if (initialURL && !isAllowedDeepLink(initialURL)) {
      blockedPending.current = true;
    }
  }, []);

  // Warm-start: listen for links while the app is already open
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (!isAllowedDeepLink(url)) blockedPending.current = true;
    });
    return () => sub.remove();
  }, []);

  // useSegments fires on every navigation — act on blocked flag once routing settles
  const segments = useSegments();
  useEffect(() => {
    if (!blockedPending.current) return;
    blockedPending.current = false;
    router.replace('/+not-found');
  }, [segments, router]);
}
```

Why `useSegments` instead of acting immediately: the router isn't ready at mount time — waiting for a segment change ensures the redirect fires after navigation is initialised.

---

## `app/_layout.tsx` — root layout

```tsx
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDeepLinkGuard } from '~/lib/hooks/use-deep-link-guard.hook';
import { useSplashManager } from '~/lib/hooks/use-splash-manager.hook';

// Module level — runs synchronously before any component mounts
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 500, fade: true });

export default function RootLayout() {
  useSplashManager();  // ← hides splash after delay
  useDeepLinkGuard();  // ← blocks disallowed links

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="link" />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
```

`SplashScreen.preventAutoHideAsync()` and `SplashScreen.setOptions()` must be at **module level**, not inside the component — they need to run before the first render.

---

## `app/index.tsx` — cold-start router

```tsx
import { getLinkingURL } from 'expo-linking';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { isAllowedDeepLink } from '~/lib/utils/deep-link.utils';

export default function Index() {
  // getLinkingURL() is sync — safe in useState initializer, no re-render
  const [initialURL] = useState<string | null>(() => getLinkingURL() ?? null);

  // Valid deep link cold start: yield to the /link/* handler, render nothing here
  if (isAllowedDeepLink(initialURL)) return null;

  // Normal routing: onboarding check, auth check, etc.
  return <Redirect href="/(tabs)" />;
}
```

---

## `app/link/_layout.tsx`

```tsx
import { Stack } from 'expo-router';
export default function LinkLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

---

## `app/link/new-password.tsx` — Supabase hash fragment extraction

```tsx
import { useLinkingURL } from 'expo-linking';
import { Redirect } from 'expo-router';
import { useEffect } from 'react';
import { setAccessToken } from '~/lib/stores/local/token.store';

export default function LinkNewPassword() {
  // Initialises with getLinkingURL() (cold start) + updates via URL event (warm start)
  const url = useLinkingURL();

  useEffect(() => {
    if (!url) return;
    // Supabase puts tokens in hash fragment, not query string
    // e.g. myapp://link/new-password#access_token=eyJ...&type=recovery
    const hash = url.includes('#') ? url.split('#')[1] : '';
    const accessToken = new URLSearchParams(hash).get('access_token') ?? '';
    setAccessToken(accessToken);
  }, [url]);

  if (!url) return null; // don't redirect until URL is available
  return <Redirect href="/(auth)/new-password" />;
}
```

---

## `app/link/login.tsx` — simple redirect

```tsx
import { Redirect } from 'expo-router';
export default function LinkLogin() {
  return <Redirect href="/(auth)/login" />;
}
```

---

## Adding a new deep link route — checklist

1. Add the path to `ALLOWED_PATHS` in `lib/utils/deep-link.utils.ts`
2. Create `app/link/<route-name>.tsx`
3. Use `useLinkingURL()` to receive the URL
4. Guard with `if (!url) return null` before rendering
5. Extract data (hash fragment for Supabase, query params for others)
6. Store data in the appropriate store/state
7. Return `<Redirect href="/(the-real-screen)" />`
8. Test cold start: kill app → tap link
9. Test warm start: app open → tap link
10. Test blocked link: send an unlisted URL → should land on `/+not-found`

---

## Common mistakes

| Mistake | Fix |
|---|---|
| Calling `SplashScreen.hideAsync()` in a link handler | Splash is managed by `useSplashManager` — never call it elsewhere |
| `SplashScreen.preventAutoHideAsync()` inside the component | Must be at module level, before first render |
| No `if (!url) return null` in link handler | Without it, redirects fire before URL is received — blank flash |
| Not adding new path to `ALLOWED_PATHS` | Link will be blocked and redirected to `/+not-found` |
| Using `?` query params for Supabase tokens | Supabase uses `#` hash fragments for all auth tokens |
| Checking `initialURL?.includes('/link/')` instead of `isAllowedDeepLink()` | `isAllowedDeepLink` normalises any scheme and uses proper URL parsing |
