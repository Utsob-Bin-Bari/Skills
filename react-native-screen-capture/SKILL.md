---
name: react-native-screen-capture
description: How to block screenshots and screen recording in a production fintech Expo app with `expo-screen-capture` (SDK 58, ~58.0.6), and why the app currently has NO screen-capture guard (removed 2026-11-13 by product decision). Covers the library API and key semantics, Android (FLAG_SECURE) vs iOS (secure-canvas) behaviour, the iOS failure modes found while debugging ("screenshots still work"), the previous implementation (startup gate + per-route allow-list), a recommended re-implementation, tests, on-device verification, and the OTA trap of adding a native module. Use when re-adding a screen-capture guard, allowing capture on specific screens, adding app-switcher protection, or debugging why a guard does not block.
metadata:
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, expo-screen-capture, screenshot, screen-recording, FLAG_SECURE, security]
---

# Screen capture blocking (`expo-screen-capture`)

## 0. Status: removed. Read this first

As of **2026-11-13** the app blocks nothing: screenshots and screen recording are allowed in development, UAT (preview) and production builds, by product decision. `expo-screen-capture` is not a dependency. The "Startup security gate" bullet in `apps/mobile/AGENTS.md` records this.

Re-adding a guard is a **product and security decision**, not a refactor. Get it agreed first, then change that AGENTS.md bullet in the same change.

The last implementation lives on `develop` at commit **`d5c771ae2`**:

```bash
git show d5c771ae2:apps/mobile/lib/config/security/screen-guard.ts
git show d5c771ae2:apps/mobile/lib/hooks/use-screen-guard.hook.ts
```

[references/original-implementation.md](references/original-implementation.md) holds a verbatim copy of every file, test and mock, in case history is rewritten.

Run every Expo or EAS command from `apps/mobile`, never the repo root. `bunx expo prebuild --clean` at the root once rewrote the root `package.json`, adding `expo` and `react-native` and re-indenting it.

---

## 1. The library

`expo-screen-capture` is a **native module**. Adding or removing it needs a native rebuild (`bunx expo prebuild --clean`, then `bun run ios` / `bun run android`), not just a Metro reload. Its JS entry calls `requireNativeModule('ExpoScreenCapture')`, which **throws at import time** in a build that lacks the module (see §6).

| API                                                                   | What it does                                                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `preventScreenCaptureAsync(key = 'default')`                          | Blocks screenshots and recording until allowed again or the app restarts                                                     |
| `allowScreenCaptureAsync(key = 'default')`                            | Lifts the block for that key                                                                                                 |
| `usePreventScreenCapture(key?)`                                       | Hook: prevents while the component is mounted, allows on unmount                                                             |
| `enableAppSwitcherProtectionAsync(blur = 0.5)` / `disable…`           | **iOS only.** Blurs the app in the app switcher and background snapshots. Android gets this from `FLAG_SECURE` automatically |
| `addScreenshotListener(fn)` / `useScreenshotListener(fn)`             | Fires after the user takes a screenshot (detection, not prevention)                                                          |
| `isAvailableAsync()`, `getPermissionsAsync()`, `requestPermissionsAsync()` | Availability and the screenshot-listener permission                                                                     |

**Key semantics** (from `build/ScreenCapture.js`):

- The JS side keeps a set of active keys. Calling `preventScreenCaptureAsync` with a key that is already active does **nothing**: there is no native call, and the promise resolves at once.
- Each key must be allowed with that **same** key. A screen that allows capture must use the key that the app-wide guard prevented with.
- If the native call rejects, the key is removed from the set, so a retry with the same key really retries.

---

## 2. Android vs iOS

|                         | Android                                                        | iOS                                                                                                                                                         |
| ----------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mechanism               | `FLAG_SECURE` on the current activity's window                 | Screenshots: re-parents the **key window**'s layer into the canvas of a secure-entry `UITextField`. Recording: a black overlay while `UIScreen.isCaptured`. |
| User takes a screenshot | Refused by the system ("can't take screenshot…")               | **Still taken** (flash, saved to Photos), but the app area is black                                                                                         |
| Screen recording        | Black                                                          | Black overlay while recording or mirroring                                                                                                                  |
| Recents / app switcher  | Blank preview (comes free with `FLAG_SECURE`)                  | **Not covered.** Add `enableAppSwitcherProtectionAsync` if required                                                                                         |
| Can it fail?            | Only with no current activity                                  | **Yes.** It throws when there is no key window, or when the window is not attached to the screen yet. The library's own message: "Screenshots remain possible." |

Android gives the clearest test result. On iOS, "I can still take a screenshot" is expected even when the guard works, so open the image and check the app area is black.

---

## 3. Gotchas found while debugging (2026-11-13)

1. **iOS protects whichever window is key at the moment of the call.** The old code called it during bootstrap, right after store hydration and while the splash was still up. If the window is not ready, the native call throws, the wrapper caught and logged it, and **nothing retried**. Call it after the first screen is visible, and retry on failure (§5).
2. **Failures are invisible in release builds.** `lib/utils/logger.ts` prints only under `__DEV__`. A production guard failure leaves no trace, so report it somewhere that survives release builds if one exists.
3. **Debug builds with `expo-dev-client` mislead on iOS.** The dev menu has its own `UIWindow` and calls `makeKeyAndVisible` (`expo-dev-menu/ios/DevMenuManager.swift`), and it can open at launch. The guard then protects the dev-menu window and the app stays capturable. Symptoms seen with `bun run ios -d` on an iPhone: the bundle had `EXPO_PUBLIC_ENVIRONMENT: "preview"`, the guard ran, no error was logged, and screenshots still showed the app. **Never judge iOS from a debug build**: use `--configuration Release` or Android.
4. **The simulator can't prove anything.**
   - Mac-side captures (⌘S *Save Screen*, `xcrun simctl io booted screenshot`, ⌘⇧4) bypass iOS and always show the content.
   - Only *Device → Trigger Screenshot* goes through iOS.
   - Simulator rendering differs from a device anyway.
5. **The env value is baked into the bundle.** `EXPO_PUBLIC_ENVIRONMENT` (`development` | `preview` | `production`) comes from `apps/mobile/.env.mobile` (and `.env.mobile.local`), read when Metro starts.
   - In dev, Expo serves it from the `expo/virtual/env` module. Restart Metro with `bun run start -- -c` after changing it.
   - Quick check: the floating network-log button renders only when `isDevelopment` is true (`lib/providers/index.tsx`).
   - Definitive check: fetch the bundle from Metro and grep for `"EXPO_PUBLIC_ENVIRONMENT": { enumerable: true, value: "…" }`.
6. **Same-key no-op.** A second `preventScreenCaptureAsync()` with the default key does nothing, so "call it again to re-protect" silently does nothing. Retry only after a rejection, or after `allowScreenCaptureAsync` with that key.
7. **Android permissions ride along with the package.** Its manifest merges in:
   - `READ_EXTERNAL_STORAGE` (≤ API 32)
   - `READ_MEDIA_IMAGES` (API 33), which Play's photo/video permission policy scrutinises
   - `DETECT_SCREEN_CAPTURE` (API 34+)

   These exist only for the screenshot *listener*. If you only prevent capture, drop them with `android.blockedPermissions` in `app.config.ts`.
8. **An unread store flag.** The old `isScreenGuardActive` in `security.store` was written but never read by any UI. Don't re-add it unless something displays it.

---

## 4. The previous implementation (`d5c771ae2`)

| File                                                           | Role                                                                                                                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/config/security/screen-guard.ts`                          | `preventCapture()` / `allowCapture()` wrappers around the default key. `preventCapture` returned early when `isDevelopment`                                                           |
| `lib/config/security/security-gate.ts`                         | `runSecurityGate()`: jailbreak check, then `await preventCapture()` and `setScreenGuardActive(!isDevelopment)`. Run once by `useAppBootstrap` after store hydration                   |
| `lib/hooks/use-screen-guard.hook.ts`                           | Per-route **allow-list**: on focus of a route listed in `CAPTURE_ALLOWED_ROUTES`, `allowCapture()`; on blur, `preventCapture()`. Called by the close-account, security and transactions screens |
| `lib/constants/screen-guard.const.ts`                          | `CAPTURE_ALLOWED_ROUTES = []`, so no exceptions                                                                                                                                       |
| `lib/stores/security.store.ts`                                 | `isScreenGuardActive` + setter (never read)                                                                                                                                           |
| `jest.setup.js`                                                | Global mock of `expo-screen-capture`                                                                                                                                                  |
| `lib/config/security/__tests__/security-gate.test.ts`, `lib/hooks/__tests__/use-screen-guard.hook.test.ts` | Tests                                                                                                                                 |

Gate history:

- **`d5c771ae2`:** blocked in every build except `development`, so UAT and production were both blocked.
- **`1a844640d`** (branch `feat/enable-screenshot-uat`, may vanish after a squash-merge): added `isProduction = env.environment === 'production'` to `lib/config/env.ts` and blocked only in production, so UAT testers could capture evidence.
- Then everything was removed.

---

## 5. Re-implementing (recommended)

> The code below improves on §4 for gotchas 1, 2 and 6. It has **not** been run on a device yet, so verify it with §7 before shipping.

1. **Agree the scope:**
   - which builds (production only, or every non-development build),
   - app-wide or only some screens,
   - whether the iOS app switcher must be covered too.
2. **Add the package** from `apps/mobile` so Expo pins the SDK-compatible version:

   ```bash
   cd apps/mobile && bunx expo install expo-screen-capture
   ```

   Commit `apps/mobile/package.json` and the root `bun.lock` together.
3. **Bump `APP_VERSION` in `app.config.ts`.** Adding a native module needs new store builds, and the runtime version does not change on its own (§6).
4. **Gate flag** in `lib/config/env.ts`, next to `isDevelopment`:

   ```ts
   export const isProduction = env.environment === 'production'
   ```

5. **`lib/config/security/screen-guard.ts`:** one fixed key, and report whether the block applied:

   ```ts
   import * as ScreenCapture from 'expo-screen-capture'
   import { isProduction } from '@/config/env'
   import { logger } from '@/utils/logger'

   const SCREEN_GUARD_KEY = 'app'

   export const isScreenGuardEnabled = isProduction

   export async function preventCapture(): Promise<boolean> {
       if (!isScreenGuardEnabled) return false
       try {
           await ScreenCapture.preventScreenCaptureAsync(SCREEN_GUARD_KEY)
           return true
       } catch (error) {
           logger.error('preventScreenCaptureAsync failed', error)
           return false
       }
   }

   export async function allowCapture(): Promise<void> {
       if (!isScreenGuardEnabled) return
       try {
           await ScreenCapture.allowScreenCaptureAsync(SCREEN_GUARD_KEY)
       } catch (error) {
           logger.error('allowScreenCaptureAsync failed', error)
       }
   }
   ```

6. **Apply it once the UI is up, and retry until it sticks.** Use `lib/hooks/use-app-screen-guard.hook.ts`, called from `app/_layout.tsx` with the `isReady` that `useAppBootstrap()` already returns. Do **not** call it from `runSecurityGate`.

   ```ts
   import { useEffect } from 'react'
   import { AppState } from 'react-native'
   import { isScreenGuardEnabled, preventCapture } from '@/config/security/screen-guard'

   export function useAppScreenGuard(isReady: boolean): void {
       useEffect(() => {
           if (!isReady || !isScreenGuardEnabled) return
           let state: 'idle' | 'pending' | 'applied' = 'idle'
           const apply = async () => {
               if (state !== 'idle') return
               state = 'pending'
               state = (await preventCapture()) ? 'applied' : 'idle'
           }
           const frame = requestAnimationFrame(() => void apply())
           const subscription = AppState.addEventListener('change', next => {
               if (next === 'active') void apply()
           })
           return () => {
               cancelAnimationFrame(frame)
               subscription.remove()
           }
       }, [isReady])
   }
   ```

7. **Optional per-screen exceptions.** Restore the allow-list hook from §4. It must call `allowCapture()` / `preventCapture()` from step 5 so the **same key** is used. Remember that a listed route is capturable for anyone.
8. **Optional iOS app switcher.** Call `ScreenCapture.enableAppSwitcherProtectionAsync()` inside the same gate.
9. **Android permissions.** If you don't use the screenshot listener, add `blockedPermissions: ['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.READ_MEDIA_IMAGES', 'android.permission.DETECT_SCREEN_CAPTURE']` under `android` in `app.config.ts`.
10. **Tests.** Restore the `vitest.setup.ts` mock (references file). Unit-test that `preventCapture` returns `false` without calling the library when the gate is off, and that it passes the fixed key when the gate is on. Test that the hook retries after a `false` and stops after a `true`.
11. **Docs.** Rewrite the AGENTS.md "Startup security gate" bullet to say which builds block capture and where the code lives.

---

## 6. Shipping: the OTA trap

`app.config.ts` sets `runtimeVersion` to `APP_VERSION + '+' + <hash of the splash inputs>`. **It does not change when a native module is added.** An OTA update whose JS imports `expo-screen-capture` would therefore install on store builds that lack the module, and crash at startup: `requireNativeModule` throws on import.

- **Adding the guard:** bump `APP_VERSION`, ship new store builds, and only then publish OTA updates for the new version. Build with the GitHub "Trigger EAS Workflow" Action: `preview` for UAT (TestFlight / Play internal), `production` for the stores.
- **Removing the guard** is OTA-safe: old builds keep the native module, and nothing calls it.

---

## 7. Verify on a device

Set the gate's environment in `apps/mobile/.env.mobile` (for example `EXPO_PUBLIC_ENVIRONMENT=production`). Restart Metro with `-c` for debug builds; rebuild for release builds.

| Platform                     | Command (from `apps/mobile`)                       | Expected when blocked                                                                                    |
| ---------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Android device or emulator   | `bun run android -d`                               | Screenshot refused. Recording black. Recents preview blank                                               |
| iPhone                       | `bun run ios -d --configuration Release`           | Screenshot saved but the app area is black. Control Center recording is black                            |
| Gate off (e.g. `preview`)    | same                                               | Screenshot shows the app                                                                                 |

Before blaming the guard, confirm the build is in the mode you think: no floating log button outside development (gotcha 5). On iOS, also look for `preventScreenCaptureAsync failed` in Metro or Xcode logs (gotchas 1 and 2).
