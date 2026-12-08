---
name: react-native-app-updates
description: How a production booking Expo app ships app updates. Documents the TWO complementary mechanisms — OTA updates via EAS Update / expo-updates (JS + asset pushes, no store release) and native store-update prompts via react-native-version-check-expo (App Store / Play Store) — both surfaced through one dismissible AppUpdatePrompt (store update prioritized over OTA) mounted in the centralized Providers. Covers app.config.ts + eas.json config, the update/build npm scripts, .eas CI workflows, the runtime hooks + prompt component, wiring, gotchas, and a from-scratch setup checklist. Use when publishing an OTA update, cutting a native build, changing the update prompt, or reproducing this setup in another Expo app.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, expo-updates, eas-update, ota, app-update, version-check]
---

# React Native App Updates (booking app)

> Pulled from and designed to stay consistent with a production booking app at
> `apps/mobile`. All code below is quoted verbatim from the codebase. Keep this
> skill and the implementation in sync — if you change the hooks/config, update
> this file.

---

## 0. The mental model — TWO mechanisms, one prompt

The app updates itself through **two independent channels**, and the user only ever
sees **one prompt** (`AppUpdatePrompt`) that decides which to show:

| Mechanism | Package | Delivers | Requires store review? | Triggers |
|-----------|---------|----------|------------------------|----------|
| **OTA update** | `expo-updates` (EAS Update) | JS bundle + assets | ❌ No | `eas update --channel …` |
| **Store update** | `react-native-version-check-expo` | A whole new native binary | ✅ Yes | new build submitted to store |

**Priority rule (hard-coded in the prompt):** if a **store** update is needed, show
the store prompt and **never** the OTA prompt. OTA only shows when no store update is
pending. Rationale: a native store update supersedes any OTA bundle (which is keyed to
the old app version — see §2).

```
              app launches
                   │
   ┌───────────────┴────────────────┐
   │ useAppVersionCheck()            │  ← react-native-version-check-expo
   │ needsStoreUpdate?               │
   └───────────────┬────────────────┘
        yes │                 │ no
            ▼                 ▼
   ┌────────────────┐  ┌──────────────────────────────┐
   │ "Update        │  │ useInAppUpdates()             │  ← expo-updates
   │  Available"    │  │ checkForUpdate→fetch→pending? │
   │ → open store   │  └───────────────┬───────────────┘
   └────────────────┘         ready │       │ not ready
                                    ▼       ▼
                          ┌────────────────┐  (nothing)
                          │ "Update Ready" │
                          │ → reloadAsync  │
                          └────────────────┘
```

---

## 1. Decision guide — OTA vs native build

**Publish an OTA update (`update-*` scripts)** when your change is **JS / TypeScript /
asset only** and the runtime version is unchanged:
- Business logic, screens, hooks, styling, copy, images/fonts already bundled.

**Cut a new native build (`workflow-*` scripts)** when the change touches native code
or anything the runtime version depends on:
- Adding/removing/upgrading a native dependency (anything with native modules).
- Editing `app.config.ts` native config (permissions, plugins, entitlements, icons/splash, scheme, bundle id).
- Bumping `version` (the runtime version — see §2).
- Anything requiring `expo prebuild` to change native folders.

> Rule of thumb: if `npx expo prebuild` would produce a diff, you need a native build,
> not an OTA. OTA can only swap the JS bundle + assets inside an already-installed binary.

---

## 2. Config — `app.config.ts`

```ts
name: 'MyApp',
version: '1.0.2',                 // ← the runtime version (policy: 'appVersion')
scheme: 'myapp',
ios: {
  appleTeamId: 'ABCDE12345',
  bundleIdentifier: 'com.example.app',
},
android: {
  package: 'com.example.app',
},
extra: {
  eas: { projectId: '00000000-0000-0000-0000-000000000000' },
},
owner: 'my-org',
runtimeVersion: {
  policy: 'appVersion',
},
updates: {
  url: 'https://u.expo.dev/00000000-0000-0000-0000-000000000000',
},
```

**What each line means for updates:**
- `updates.url` — the EAS Update endpoint the app polls for OTA bundles. Tied to EAS
  project `00000000-0000-0000-0000-000000000000` (owner `my-org`).
- `runtimeVersion.policy: 'appVersion'` — **critical.** The runtime version equals the
  app `version` (`1.0.2`). An OTA bundle is only delivered to installed builds whose
  runtime version **matches**. So:
  - OTA a fix → keep `version` the same → all `1.0.2` installs get it.
  - Bump `version` to `1.0.3` and ship a native build → old `1.0.2` installs **stop**
    receiving new OTA (they're a different runtime). Those users are moved forward by
    the **store** prompt instead. This is exactly why both mechanisms coexist.
- `appleTeamId` / `bundleIdentifier` / `package` — identify the app to the stores;
  `react-native-version-check-expo` uses the bundle id / package to look up the live
  store version.

> **No `updates.enabled: false`, no `checkAutomatically`, no `fallbackToCacheTimeout`**
> are set — EAS Update defaults apply. The runtime check is driven manually by the hook
> (§6), not by `checkAutomatically`.

---

## 3. Config — `eas.json`

```json
{
  "cli": {
    "version": ">= 18.0.1",
    "appVersionSource": "remote"
  },
  "build": {
    "base": {
      "node": "24.11.0",
      "bun": "1.3.5",
      "cache": { "disabled": true }
    },
    "development": {
      "extends": "base",
      "distribution": "store",
      "autoIncrement": true,
      "android": { "buildType": "app-bundle" },
      "environment": "development",
      "channel": "development"
    },
    "preview":    { "extends": "base", "distribution": "store", "autoIncrement": true, "android": { "buildType": "app-bundle" }, "environment": "preview",    "channel": "preview" },
    "production": { "extends": "base",                          "autoIncrement": true, "android": { "buildType": "app-bundle" }, "environment": "production", "channel": "production" }
  },
  "submit": {
    "development": { "ios": { "ascAppId": "1234567890", "groups": ["Development | MyApp"] }, "android": { "track": "internal",   "releaseStatus": "completed" } },
    "preview":     { "ios": { "ascAppId": "1234567890", "groups": ["Preview | MyApp"] },     "android": { "track": "internal",   "releaseStatus": "completed" } },
    "production":  { "ios": { "ascAppId": "1234567890" },                                                     "android": { "track": "production", "releaseStatus": "completed" } }
  }
}
```

**Key points:**
- **`appVersionSource: "remote"`** — build/version numbers live on EAS servers, not in
  the repo. Combined with `autoIncrement: true`, each build bumps the build number
  automatically. (Note: this increments the **build number**, not the semantic
  `version` in `app.config.ts` — bump that by hand when you intend a new runtime.)
- **Three channels, three profiles, matching names:** `development` / `preview` /
  `production`. The build's `channel` is what `eas update --channel X` targets — an OTA
  published to `preview` only reaches installs built with the `preview` profile.
- **`base` profile** pins the build toolchain (node 24.11.0, bun 1.3.5, cache disabled);
  every profile `extends` it.
- `submit` maps each profile to its store lane (TestFlight groups / Play tracks). iOS
  App Store Connect app id (`ascAppId`) is `1234567890`.

---

## 4. Release & OTA scripts (`package.json`)

Exact scripts (quote them, don't guess flags):

```json
"workflow-development": " eas workflow:run .eas/workflows/create-development-build.yaml",
"workflow-preview":     " eas workflow:run .eas/workflows/create-preview-build.yaml",
"workflow-production":  " eas workflow:run .eas/workflows/create-production-build.yaml",
"update-preview":       "eas update --channel preview --environment preview",
"update-production":    "eas update --channel production --environment production",
"update-promote":       "eas update:republish --destination-channel production"
```

Dependency versions: `expo` `~55.0.8`, `expo-updates` `~55.0.20`,
`react-native-version-check-expo` `^3.5.0`.

**Usage:**

- **Ship an OTA to staging:** `bun run update-preview`
  → publishes the current JS/asset bundle to the `preview` channel.
- **Ship an OTA to production:** `bun run update-production`
  → publishes to the `production` channel (live users on the matching runtime).
- **Promote an existing update to production:** `bun run update-promote`
  → `eas update:republish` re-points an already-published update (e.g. the one QA'd on
  `preview`) to the `production` channel — **no rebundle**, so prod ships the *exact*
  bytes that were tested. Prefer this over re-running `update-production` when you want
  the tested artifact promoted rather than a fresh build of `main`.
- **Cut native builds (build + submit):** `bun run workflow-development` /
  `workflow-preview` / `workflow-production` — see §5.

> Scripts run through `eas` CLI (`>= 18.0.1`). All shell commands in this repo go through
> **rtk** per the project CLAUDE.md — proxy `eas`/`bun` accordingly.

---

## 5. CI workflows (`.eas/workflows/*.yaml`)

Each workflow builds **both** platforms and then submits them. Triggered manually
(`workflow_dispatch`); the `push:` triggers are commented out. Branch → target mapping:

| Script / workflow | Branch | iOS submit target | Android submit target |
|---|---|---|---|
| `workflow-development` → `create-development-build.yaml` | `development` | TestFlight (Internal) | Play Internal Testing |
| `workflow-preview` → `create-preview-build.yaml` | `staging` | TestFlight (Client) | Play Internal Testing (Client) |
| `workflow-production` → `create-production-build.yaml` | `main` | App Store Connect (for Review) | Play Production (Live Release) |

Shape of each workflow (production shown):

```yaml
name: Create Production Build
on:
    workflow_dispatch:
        branches: ['main']
        paths:
            - apps/mobile/**
            - packages/**
jobs:
    build_ios:      { name: Build iOS App,     type: build,  params: { platform: ios,     profile: production } }
    build_android:  { name: Build Android App, type: build,  params: { platform: android, profile: production } }
    submit_ios:     { type: submit, needs: [build_ios],     params: { platform: ios,     profile: production, build_id: '${{ needs.build_ios.outputs.build_id }}' } }
    submit_android: { type: submit, needs: [build_android], params: { platform: android, profile: production, build_id: '${{ needs.build_android.outputs.build_id }}' } }
```

> These workflows handle **native builds + store submission only**. They do **not**
> publish OTA updates — OTA is the `update-*` scripts in §4.

---

## 6. Runtime — OTA hook

`apps/mobile/lib/hooks/use-store-updates.hook.ts`

```ts
import * as Updates from 'expo-updates';
import { useCallback, useEffect } from 'react';

export const useInAppUpdates = () => {
	const { isUpdateAvailable, isUpdatePending } = Updates.useUpdates();

	useEffect(() => {
		if (!Updates.isEnabled) return;
		Updates.checkForUpdateAsync().catch(() => {});
	}, []);

	useEffect(() => {
		if (isUpdateAvailable) {
			Updates.fetchUpdateAsync().catch(() => {});
		}
	}, [isUpdateAvailable]);

	const applyUpdate = useCallback(() => {
		Updates.reloadAsync().catch(() => {});
	}, []);

	return { isUpdateReady: isUpdatePending, applyUpdate };
};
```

Flow: on mount, **guard on `Updates.isEnabled`** (false in Expo Go / dev — see §11) →
`checkForUpdateAsync()`. When `isUpdateAvailable` flips true → auto `fetchUpdateAsync()`
(downloads in background). When downloaded, `isUpdatePending` (returned as
`isUpdateReady`) is true. `applyUpdate` calls `reloadAsync()` to restart into the new
bundle. Every call is `.catch(() => {})` — update failures never crash or interrupt the
user.

---

## 7. Runtime — store version hook

`apps/mobile/lib/hooks/use-app-version-check.hook.ts`

```ts
import { useEffect, useRef, useState } from 'react';
import VersionCheck from 'react-native-version-check-expo';

export const useAppVersionCheck = () => {
	const [storeUrl, setStoreUrl] = useState<string | null>(null);
	const checked = useRef(false);

	useEffect(() => {
		if (checked.current) return;
		checked.current = true;
		VersionCheck.needUpdate()
			.then((res) => {
				if (res?.isNeeded && res.storeUrl) setStoreUrl(res.storeUrl);
			})
			.catch(() => {});
	}, []);

	return { needsStoreUpdate: storeUrl !== null, storeUrl };
};
```

`VersionCheck.needUpdate()` compares the installed app version against the live store
listing (by bundle id / package). Runs **once** (`checked` ref guards StrictMode double
mount). If a newer version exists and a `storeUrl` is returned, expose it;
`needsStoreUpdate` is simply `storeUrl !== null`. Failures are swallowed. **No custom
backend version endpoint** — the store listing is the source of truth for "minimum
version".

---

## 8. UI — the prompt

`apps/mobile/lib/components/common/app-update-prompt.component.tsx`

```tsx
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { useAppVersionCheck } from '~/lib/hooks/use-app-version-check.hook';
import { useInAppUpdates } from '~/lib/hooks/use-store-updates.hook';
import { BottomModal } from '~/lib/ui/bottom-modal.ui';

export const AppUpdatePrompt: React.FC = () => {
	const { needsStoreUpdate, storeUrl } = useAppVersionCheck();
	const { isUpdateReady, applyUpdate } = useInAppUpdates();
	const [dismissed, setDismissed] = useState(false);

	const showStore = needsStoreUpdate && !dismissed;
	const showOta = !needsStoreUpdate && isUpdateReady && !dismissed;

	if (showStore) {
		return (
			<BottomModal
				visible
				onClose={() => setDismissed(true)}
				title="Update Available"
				description="Please update to the latest version of the app for the best experience."
				options={[
					{ name: 'Update', onPress: () => storeUrl && Linking.openURL(storeUrl) },
					{ name: 'Later', onPress: () => setDismissed(true) },
				]}
			/>
		);
	}

	if (showOta) {
		return (
			<BottomModal
				visible
				onClose={() => setDismissed(true)}
				title="Update Ready"
				description="A new version has been downloaded. Restart now to apply it."
				options={[
					{ name: 'Restart', onPress: applyUpdate },
					{ name: 'Later', onPress: () => setDismissed(true) },
				]}
			/>
		);
	}

	return null;
};
```

- **Store branch** ("Update Available"): primary → `Linking.openURL(storeUrl)` opens the
  App Store / Play listing; secondary "Later" dismisses.
- **OTA branch** ("Update Ready"): primary "Restart" → `applyUpdate()` (`reloadAsync`);
  secondary "Later" dismisses.
- Both use the shared **`BottomModal`** UI primitive (`~/lib/ui/bottom-modal.ui`) — a
  centered fade `Modal` with a dismissible backdrop, a ✕ close, up to two gradient
  `Button`s, themed via `useTheme()` / `theme.colors.*`. If you add a third option or
  danger styling, `BottomModal` already supports `isDanger` / `isLoading` per option.
- **Both prompts are dismissible** (`Later` / backdrop / ✕) — this is an *optional*
  update UX, not a hard force-update. See §11 for how to make it forced.

---

## 9. Wiring

`apps/mobile/lib/providers/index.tsx` — `AppUpdatePrompt` is mounted once in the
centralized `Providers` (which is mounted at the app root in `app/_layout.tsx`):

```tsx
export const Providers: React.FC<{ children: ReactNode }> = ({ children }) => {
	return (
		<ThemeProvider>
			<OrpcProvider>
				<SplashController />
				<AppUpdatePrompt />
				<OnlineManagerProvider>
					<KeyboardProvider>{children}</KeyboardProvider>
					<FlashMessageWrapper />
				</OnlineManagerProvider>
			</OrpcProvider>
		</ThemeProvider>
	);
};
```

- It sits **inside `ThemeProvider`** (so `BottomModal` can read `theme.colors`) and as a
  **sibling above the screen tree** — it renders globally over whatever screen is active,
  right after `SplashController`.
- Mounted app-wide, so the check runs once per cold start regardless of entry route.

---

## 10. Conventions to follow when extending

- **Hooks** live in `apps/mobile/lib/hooks/`, named `use-*.hook.ts`.
- **Import alias** is `~/lib/...` (not `@/`).
- **UI** uses the custom primitives — `BottomModal` (`~/lib/ui/bottom-modal.ui`),
  `Button` (`~/lib/ui/button.ui`), `Text` (`~/lib/ui/text.ui`). Never raw RN `Text` /
  ad-hoc modals.
- **Colors** come from `theme.colors.*` via `useTheme()` — no hex in components.
- **T-prefix types** per project standard (the current update hooks return inline object
  types; if you formalize them, use `TStoreUpdateState` etc.).
- **Failures are silent** — every update/version call is `.catch(() => {})`; never let an
  update check surface an error to the user.
- **No backend version endpoint** — rely on the store listing (`react-native-version-check-expo`)
  + EAS Update. Don't add a custom `/min-version` API unless the product requires a
  server-controlled kill switch.
- New global providers/prompts go into `lib/providers/index.tsx`, never directly into
  `app/_layout.tsx`.

---

## 11. Gotchas

- **OTA does nothing in Expo Go or plain dev.** `Updates.isEnabled` is `false` unless
  running a **dev-client** or a **release/EAS build**. Test OTA on an internal
  distribution build, not Expo Go.
- **Runtime version gating.** Because `runtimeVersion.policy = 'appVersion'`, an OTA only
  reaches installs on the **same** `version`. If you bump `version` for a native release,
  publish that native build first; old installs won't get new OTAs and rely on the store
  prompt to move forward. Keep `version` **unchanged** when you intend a pure OTA fix.
- **Channel ≠ environment.** OTA delivery is by **channel** (build-time). `--environment`
  in the scripts selects EAS env vars/secrets for the publish; `--channel` selects who
  receives it. Publishing to the wrong channel = no users get it (or the wrong cohort).
- **Store prompt beats OTA.** If `needsStoreUpdate` is true, the OTA prompt never shows
  (`showOta = !needsStoreUpdate && …`). Correct — the native update supersedes any OTA.
- **`update-promote` ships the tested bytes.** Use `eas update:republish` to promote the
  preview-QA'd update to production instead of re-publishing from source, avoiding a
  "rebuilt but slightly different" artifact.
- **Prompts are optional, not forced.** To make an update **mandatory**, remove the
  `Later`/dismiss path (drop the `dismissed` state and the second option) and, for OTA,
  optionally call `applyUpdate()` automatically once `isUpdateReady`. For a server-driven
  force, you'd need to introduce a minimum-version signal (currently none exists).
- **`autoIncrement` bumps the build number, not the semver.** Bump `version` in
  `app.config.ts` by hand when you want a new runtime / store release.

---

## 12. Setup-from-scratch checklist (reproduce in a fresh Expo app)

1. **Install:** `bun add expo-updates react-native-version-check-expo`
2. **`app.config.ts`:** add
   ```ts
   runtimeVersion: { policy: 'appVersion' },
   updates: { url: 'https://u.expo.dev/<EAS_PROJECT_ID>' },
   extra: { eas: { projectId: '<EAS_PROJECT_ID>' } },
   owner: '<eas-owner>',
   ```
   and set correct `version`, `ios.bundleIdentifier`, `android.package`.
3. **`eas.json`:** `cli.appVersionSource: "remote"`; `development` / `preview` /
   `production` build profiles each with a matching `channel` + `environment`, a shared
   `base` profile, and `submit` lanes.
4. **`package.json` scripts:** `update-preview`, `update-production`, `update-promote`,
   `workflow-development/preview/production` (see §4).
5. **`.eas/workflows/`:** one build+submit workflow per environment (see §5).
6. **Hooks:** create `lib/hooks/use-store-updates.hook.ts` (§6) and
   `lib/hooks/use-app-version-check.hook.ts` (§7).
7. **Prompt:** create `lib/components/common/app-update-prompt.component.tsx` (§8) using
   your `BottomModal` equivalent.
8. **Wire:** render `<AppUpdatePrompt />` in the centralized `Providers`, inside the theme
   provider, above the screen tree (§9).
9. **Verify:** build a dev-client/internal build (OTA is inert in Expo Go), publish
   `bun run update-preview`, relaunch, confirm the "Update Ready" prompt → Restart applies
   the bundle; bump the store version to test the "Update Available" store branch.
