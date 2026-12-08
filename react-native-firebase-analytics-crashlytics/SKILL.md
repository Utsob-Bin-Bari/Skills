---
name: react-native-firebase-analytics-crashlytics
description: How to add consent-gated Google Analytics for Firebase and always-on Firebase Crashlytics to an Expo (SDK 58, new architecture) app with React Native Firebase 27.x modular API, as built in a production fintech app from an OTT reference app (which used Sentry + GA). Covers the reference app's feature inventory and what to keep, drop or add, the firebase.json privacy defaults, config plugins (withoutAdIdSupport, Crashlytics dSYM/Gradle), a single telemetry module (consent, screen tracking by route pattern, typed event catalogue, PII-free error reporting with 4xx/network filtering), the consent store and its UI (sign-up checkbox + settings switch), jest mocks, credentials and where they go, verification with DebugView and test crashes, and the gotchas. Use when adding or changing analytics or crash reporting in an Expo app, adding a tracked event, debugging missing analytics/crash data, or porting this setup to another app.
metadata:
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, firebase, analytics, crashlytics, google-analytics, consent, gdpr, privacy, sentry]
---

# React Native Firebase Analytics + Crashlytics (consent-gated)

Built 2026-12-07 in `apps/mobile` (Expo SDK 58.1, RN 0.88.1, `newArchEnabled: true`, CNG, `useFrameworks: 'dynamic'`), ported from an OTT reference app.

## 1. Reference: what the reference app has

| Feature | reference app | Verdict for a regulated (finance/health) app |
| --- | --- | --- |
| Crash/error reporting | Sentry (`@sentry/react-native`), `Sentry.init` in `app/_layout.tsx`, `Sentry.wrap(RootLayout)`, `getSentryExpoConfig` in metro, Sentry config plugin (org/project) | **Replace with Crashlytics** when the org standard is Firebase (free, same SDK family as FCM). Keep Sentry if the web already uses it and one tool is wanted. |
| `sendDefaultPii: true` | sends IP, user, headers | **Drop.** Never send PII. |
| Session Replay (10% sessions, 100% on error) | `mobileReplayIntegration()` | **Drop.** Records screens with personal/financial data. |
| Spotlight in dev | `spotlight: __DEV__` | Drop (Sentry-only). |
| Error boundary with 15-taps-in-4s `Alert` showing the stack | hidden debug | **Drop** (`Alert` is banned here; stack shown in dev only). Boundaries **report** instead. |
| `ErrorHandlerService` singleton: normalise, categorise (NETWORK/AUTH/PLAYER/VALIDATION/PERMISSION/API/UNKNOWN), severity, user message, retry hint, fingerprint (category+context+first 100 chars) | `lib/services/error-handler/` | **Keep the idea, shrink it:** one `isReportable()` filter + an id-free endpoint. User messages already come from the app's own `getErrorMessage`. |
| React Query error hooks (`useQueryErrorHandler`, `useMutationErrorHandler`, …) | per-hook | **Replace** with `QueryCache.onError` + `MutationCache.onError`: one place, nothing to forget. |
| GA (`@react-native-firebase/analytics`) + `-FIRDebugEnabled` scheme arg | commit 7d118ec8 | **Keep**, but consent-gated, with no ad ids, and manual screen tracking. |
| FCM messaging | yes | unrelated, already present. |

**Added beyond the reference app:** analytics opt-in consent (default off) with settings switch; Google Consent Mode v2 (`setConsent`); ad id / SSAID / IDFV / ad personalisation off; iOS built without AdSupport (no ATT prompt); screen views by route pattern; typed event catalogue; Crashlytics attributes (market, environment, OTA update id); 4xx/network/cancel filtering; endpoint ids replaced by `:id`.

## 2. Packages (latest stable, new-arch compatible)

All RNFirebase packages must be the **same exact version**:

```bash
cd apps/mobile && bun add --exact @react-native-firebase/app@latest @react-native-firebase/analytics@latest @react-native-firebase/crashlytics@latest @react-native-firebase/messaging@latest
```

27.2.0 at the time of writing (modular API, TurboModules). Native change → **store build, never OTA**.

## 3. Native config

`app.config.ts` plugins (after `@react-native-firebase/app`):

```ts
['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }], // Podfile: $RNFirebaseAnalyticsWithoutAdIdSupport = true
'@react-native-firebase/crashlytics', // Gradle plugin + iOS dSYM upload phase
```

`apps/mobile/firebase.json` (next to `app.config.ts`; keys validated against `node_modules/@react-native-firebase/app/firebase-schema.json`):

```json
{
    "react-native": {
        "analytics_auto_collection_enabled": false,
        "analytics_default_allow_analytics_storage": false,
        "analytics_default_allow_ad_storage": false,
        "analytics_default_allow_ad_user_data": false,
        "analytics_default_allow_ad_personalization_signals": false,
        "analytics_idfv_collection_enabled": false,
        "google_analytics_adid_collection_enabled": false,
        "google_analytics_ssaid_collection_enabled": false,
        "google_analytics_registration_with_ad_network_enabled": false,
        "google_analytics_automatic_screen_reporting_enabled": false,
        "crashlytics_auto_collection_enabled": true,
        "crashlytics_is_error_generation_on_js_crash_enabled": true,
        "crashlytics_javascript_exception_handler_chaining_enabled": true
    }
}
```

Validate: `node -e 'const s=require("./node_modules/@react-native-firebase/app/firebase-schema.json").properties["react-native"].properties;for(const k in require("./apps/mobile/firebase.json")["react-native"]) if(!s[k]) console.log("UNKNOWN",k)'`

## 4. Code (source app layout)

- `lib/config/telemetry/telemetry.ts`: the **only** importer of the two SDKs.
  - `startTelemetry()`, called at module top of `app/_layout.tsx` next to `installGlobalErrorHandler()` so Crashlytics' JS handler is installed before anything can crash. Sets Crashlytics collection `!__DEV__`, attributes `environment` and `ota_update` (`Updates.updateId ?? 'embedded'`), applies stored consent after the consent store hydrates and on every change, and mirrors the market to a Crashlytics attribute + GA user property via `useMarketStore.subscribe`.
  - `applyAnalyticsConsent(granted)`: `setConsent({ analytics_storage: granted, ad_*: false })`, `setAnalyticsCollectionEnabled(granted)`, and `resetAnalyticsData()` on revoke.
  - `screenName(segments)`: route groups dropped, dynamic segments as written (`transaction/[id]`). `AuthGate` calls `trackScreen(screenName(useSegments()))` in an effect keyed on the name (dedupes itself).
  - `trackLogin(method)`, `trackSignUp()`, `trackEvent('beneficiary_added' | 'transfer_created')`: a typed catalogue, called in the mutations' `onSuccess`. No params with personal data or amounts.
  - `isReportable(error)`: false for `isCancel`, axios with status < 500 or no response (network); true for axios 5xx and `TypeError`/`RangeError`/`ReferenceError`/`SyntaxError`/`ZodError`. App control-flow errors (`MfaRequiredError`, cancellations) are therefore never reported.
  - `reportError(error, source)`: an HTTP error is recorded as `new Error('<status> <METHOD> <endpoint with :id>')` (query dropped); JS bugs as themselves. Wired in `createQueryClient()` as `QueryCache.onError` and `MutationCache.onError`.
  - `reportBoundaryError(error)`: `useEffect` in both `ErrorFallback` and `RootErrorFallback` (boundaries never reach the global handler).
- `lib/stores/analytics-consent.store.ts`: zustand `persist` under `persistKeys.ANALYTICS_CONSENT`, `granted` default `false`. Add it to the `useAppBootstrap` hydration list and document the key in `apps/mobile/AGENTS.md` (persistKeys is an exhaustive list).
- UI: unticked `Checkbox` on the registration terms step (`terms.analyticsConsent`) and a `SecurityRow` toggle in a "Privacy" section of Security (`security.privacySection`, `analyticsLabel`, `analyticsOn`, `analyticsOff`). The off value says crash reports still go, for transparency. Keys in all 8 locales with each register (formal de/nl/fr/pt/bn, informal es/it), brand via `{{brandName}}`.
- `vitest.setup.ts`: mock both modules (every exported function used, `getAnalytics`/`getCrashlytics` return `{}`). Tests: `lib/config/telemetry/__tests__/telemetry.test.ts` pins `screenName`, `endpointPattern`, `isReportable` and the recorded HTTP message.

Firebase drops events while collection is off, so callers never check consent.

## 5. Credentials and where they go

| What | Where to get it | Where it goes |
| --- | --- | --- |
| `GoogleService-Info.plist` per iOS bundle id | Firebase console → Project settings → Your apps → iOS app → download | `apps/mobile/brands/<brand>/GoogleService-Info{,.uat,.development}.plist` (suffix picked by `APP_VARIANT` in `app.config.ts`) |
| `google-services.json` per Android package | same, Android app | `apps/mobile/brands/<brand>/google-services{,.uat,.development}.json` |
| GA link | Firebase console → Project settings → Integrations → Google Analytics → Link (choose/create the GA4 property, data region) | console only; re-download both files afterwards: the plist gets `IS_ANALYTICS_ENABLED`/`GOOGLE_APP_ID` measurement wiring and the json an `analytics_service` block |
| Crashlytics enabled | Firebase console → Crashlytics → Enable for each app | console only |
| Data retention / Google signals | GA4 Admin → Data settings: retention 14 months max, **Google signals off**, ads personalisation off for all regions | console only |

No API key or DSN lives in env; the Firebase files are the credentials. Check each file's `BUNDLE_ID` / `package_name` matches the variant's app id: The production files were registered to `com.example.app.dev` while production ships `com.example.app`, so production needed new app registrations.

## 6. Verify on a device

- iOS DebugView: run with launch argument `-FIRDebugEnabled` (Xcode scheme → Arguments; the reference app committed it to the xcscheme, but `ios/` is generated here, so add it per run). Android: `adb shell setprop debug.firebase.analytics.app <package>`; `adb shell setprop debug.firebase.analytics.app .none.` to stop.
- Tick the consent, move between screens: `screen_view` with `transaction/[id]`-style names appears in DebugView within seconds. Untick: events stop.
- Crashlytics: a release build (collection is off under Metro). Force a test crash temporarily (`crash(getCrashlytics())`), relaunch the app (reports send on next launch), check the console within ~5 minutes. Remove the test crash.
- iOS: confirm the dSYM upload build phase ran (otherwise crashes show "missing dSYM").

## 7. Gotchas

- **Version skew** between RNFirebase packages fails the native build; bump all together.
- **Native-only change**: an OTA update that imports the new modules crashes builds that lack them.
- `analytics_auto_collection_enabled: false` is persisted natively by Firebase once `setAnalyticsCollectionEnabled` runs; reapplying on each launch is idempotent and keeps it in step with the store.
- iOS automatic screen reporting logs UIViewController class names (useless with RN): keep it off and track route patterns.
- Never `logScreenView` with `usePathname()`: it contains ids.
- Every 5xx shares one stack in `reportError`, so Crashlytics groups them as one issue whose events name the endpoint; split per endpoint if that hides a trend.
- Keep the choice on the account, not only the device: a device-only store means every reinstall or new phone starts opted out and existing customers are never asked. The source app sends it with sign-up, saves changes through `PATCH /profile` (optimistic on the device, reverted on failure), and `startTelemetry` copies `user.analyticsConsent` to the device store when the signed-in user's value changes (compared with the previous user, so an unrelated user update never undoes a switch in flight).
- Crashlytics is legitimate-interest (no consent) under UK GDPR/PECR only if it stays strictly necessary and PII-free: keep `setUserId` unused and never put names, emails, phones, amounts or row ids in messages or attributes. Mention crash reporting and analytics in the privacy policy.
