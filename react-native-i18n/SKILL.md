---
name: react-native-i18n
description: How an OTT streaming Expo app built on JW Player's open-source @jwp/ott does internationalization with i18next + react-i18next — statically-bundled per-namespace locale JSON for en/de/es/fr/nl, an `initI18native()` bootstrap gated in the root `_layout`, `DEFINED_LANGUAGES`, and a `LanguageSwitcher`. Critically, in the base repo this whole stack is present but DORMANT (active language is hardcoded to `'en'`, the switcher is never mounted, `expo-localization` and AsyncStorage are installed but unused). This skill documents the architecture AND the exact runbook to enable i18n BY DEFAULT — resolve the initial language (persisted choice → device locale → env default → `en`), persist the user's choice, mount the switcher, and push supported languages to the config store. Use when turning on the dormant i18n, adding a language, wiring a language switcher, fixing a dangling namespace, or reproducing this setup in another Expo app.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, i18n, i18next, react-i18next, expo-localization, localization, expo-router]
---

# React Native i18n (OTT reference pattern)

The OTT reference app is an **Expo SDK 53 / expo-router** app inside the `@jwp/ott` yarn-workspaces monorepo (`platforms/native`). It already ships a complete i18next setup: translations for **5 locales (en, de, es, fr, nl)** are statically bundled per namespace, an async `initI18native()` bootstrap runs in the root `app/_layout.tsx` and gates the UI behind a loader until i18n is ready, and a `LanguageSwitcher` component exists.

The catch: in the base repo this machinery is **built but not turned on**. The active language is hardcoded to English, the switcher is never rendered, and the installed `expo-localization` + AsyncStorage are never used — so device language is ignored and a chosen language is not remembered. This skill explains the architecture and gives the precise steps to **enable it by default**.

> Unlike `platforms/web` (which loads translations over HTTP via `i18next-http-backend` + `i18next-browser-languagedetector`), **native bundles translations statically** and has **no language detector** out of the box. Do not copy the web's http-backend approach into native.

---

## Step 0: Repo Scan

Before changing anything, classify the current state — *dormant* vs *enabled*. Run from `platforms/native`:

```bash
# 1. Does the i18n config + generated namespaces exist?
ls lib/config/i18n/            # expect: config.ts  resources.ts
ls assets/locales/             # expect: en de es fr nl  (each with *.json + index.ts)

# 2. Is init actually called at app entry?
grep -n "initI18native" app/_layout.tsx

# 3. Is the language hardcoded? (the #1 tell of "dormant")
grep -n "lng:" lib/config/i18n/config.ts        # dormant if: lng: 'en'

# 4. Is the switcher mounted anywhere? (empty output = dormant)
grep -rn "LanguageSwitcher" lib app --include="*.tsx" | grep -v "language-switcher.component.tsx"

# 5. Is device-locale detection / persistence wired? (empty = not wired)
grep -rn "getLocales\|expo-localization" lib app
grep -rn "@i18n/language\|AsyncStorage" lib/config/i18n

# 6. Are supported languages pushed to the config store? (commented = dormant)
grep -n "supportedLanguages" lib/config/i18n/config.ts
```

**Diagnosis:** if init is present but `lng: 'en'` is hardcoded, the switcher grep is empty, and `getLocales` is unused → the setup is **dormant**. Proceed to *Enable by Default*.

---

## Onboarding Questions

Ask these before editing. Sensible defaults in **bold**.

1. **Enabled languages?** Which subset of `en, de, es, fr, nl` ships? (env `EXPO_PUBLIC_APP_ENABLED_LANGUAGES`, comma-separated. Default **`en,de,es,fr,nl`** or whatever the client wants.)
2. **Default / fallback language?** (env `EXPO_PUBLIC_APP_DEFAULT_LANGUAGE`. Default **`en`**. Must be one of `DEFINED_LANGUAGES`.)
3. **Detect the device locale on first launch?** (Default **yes** — via `expo-localization`, constrained to enabled languages.)
4. **Persist the user's chosen language across restarts?** (Default **yes** — AsyncStorage.)
5. **Where to mount the switcher?** (Default **the app header** — `lib/components/Header/header.component.tsx`, next to search/notifications/profile.)

---

## Architecture

Data flow and the canonical files (all paths under `platforms/native` unless noted):

```
env (EXPO_PUBLIC_APP_ENABLED_LANGUAGES / _DEFAULT_LANGUAGE)
  └─ packages/common/src/env.native.ts  →  ENV.APP_ENABLED_LANGUAGES / ENV.APP_DEFAULT_LANGUAGE
        │
        ▼
lib/config/i18n/config.ts            ← initI18native(): builds instance, DEFINED_LANGUAGES, translations{}
  ├─ imports NAMESPACES from lib/config/i18n/resources.ts   (auto-generated — do NOT hand-edit)
  └─ require()s assets/locales/{en,de,es,fr,nl}/index.ts    (barrel re-exporting the 12 namespace JSONs)
        │
        ▼
app/_layout.tsx                      ← useEffect → initI18native(); renders <ScreenLoader/> until ready,
                                       then <Providers/>. UI is gated on i18n being initialized.
        │
        ▼
useTranslation() everywhere          ← t('key') for UI strings; i18n.language for content localization
lib/components/Header/language-switcher.component.tsx  ← calls i18n.changeLanguage()
```

Key facts:
- **`resources.ts` is generated** by `i18next-workspaces` (`npx i18next-workspaces`). Header comment says "do not modify manually." The 12 namespaces are: `account, common, cookiebanner, country, demo, epg, error, menu, search, us_state, user, video`. `defaultNS` / `fallbackNS` = `common`.
- **Translations are bundled statically** via `require('../../../assets/locales/en')` etc. — each locale folder has an `index.ts` barrel (`import account from './account.json'; ... export { account, common, ... }`).
- **`DEFINED_LANGUAGES`** (in `config.ts`) is the master list of `{ code, displayName }`; the *enabled* subset comes from env. Mirrors `platforms/web/src/i18n/config.ts`.
- **`packages/i18n` is an intentionally-empty stub** (its README says it is currently unused). Native keeps its own copy of translations in `assets/locales`. Do **not** try to source native translations from `packages/i18n`.
- **Deps already installed** (`platforms/native/package.json`): `i18next ^25.0.2`, `react-i18next ^15.5.1`, `expo-localization ~16.1.6`, `@react-native-async-storage/async-storage 2.1.2`. No new installs needed to enable.

---

## Enable by Default (core runbook)

Goal: on a fresh install the app opens in the **best language automatically**, remembers the user's manual choice, and exposes a working switcher. Apply these edits in order.

### 1. Resolve the initial language + add a custom `languageDetector`

The base `config.ts` hardcodes `lng: 'en'`. Replace that with a resolver and an i18next `languageDetector` plugin. Resolution order: **persisted choice → device locale (if enabled) → env default → `en`**.

In `lib/config/i18n/config.ts`:

```ts
import { initReactI18next } from 'react-i18next';
import i18n from 'i18next';
import * as Localization from 'expo-localization';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { NAMESPACES } from '~/lib/config/i18n/resources';
import { filterSupportedLanguages } from '@jwp/ott-common/src/utils/i18n';
import { useConfigStore } from '@jwp/ott-common/src/stores/ConfigStore';
import ENV from '@jwp/ott-common/src/env';

const LANGUAGE_STORAGE_KEY = '@i18n/language';

export const translations = {
  en: require('../../../assets/locales/en'),
  de: require('../../../assets/locales/de'),
  es: require('../../../assets/locales/es'),
  fr: require('../../../assets/locales/fr'),
  nl: require('../../../assets/locales/nl'),
};

// keep in sync with platforms/web/src/i18n/config.ts
export const DEFINED_LANGUAGES = [
  { code: 'en', displayName: 'English' },
  { code: 'es', displayName: 'Español' },
  { code: 'nl', displayName: 'Nederlands' },
  { code: 'fr', displayName: 'Français' },
  { code: 'de', displayName: 'Deutsch' },
];

/** persisted → device (if enabled) → env default → 'en' */
const resolveInitialLanguage = async (enabled: string[], fallback: string): Promise<string> => {
  try {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && enabled.includes(saved)) return saved;
  } catch {
    // ignore storage errors — fall through to detection
  }

  const deviceCode = Localization.getLocales()?.[0]?.languageCode ?? undefined;
  if (deviceCode && enabled.includes(deviceCode)) return deviceCode;

  return enabled.includes(fallback) ? fallback : 'en';
};

const initI18native = async () => {
  const enabledLanguages = ENV.APP_ENABLED_LANGUAGES?.split(',')?.filter(Boolean) || ['en'];
  const defaultLanguage = ENV.APP_DEFAULT_LANGUAGE || 'en';

  if (!DEFINED_LANGUAGES.some(({ code }) => code === defaultLanguage)) {
    throw new Error(`Invalid default language: ${defaultLanguage}. Must be one of: ${DEFINED_LANGUAGES.map((l) => l.code).join(', ')}`);
  }

  // always include the default language in the enabled set
  const allEnabledLanguages = Array.from(new Set([...enabledLanguages, defaultLanguage]));

  // 2. push the supported languages to the shared config store (see step below)
  useConfigStore.setState({ supportedLanguages: filterSupportedLanguages(DEFINED_LANGUAGES, allEnabledLanguages) });

  const initialLanguage = await resolveInitialLanguage(allEnabledLanguages, defaultLanguage);

  // custom detector: persists the chosen language via cacheUserLanguage
  const languageDetector = {
    type: 'languageDetector' as const,
    async: true,
    detect: (cb: (lng: string) => void) => cb(initialLanguage),
    init: () => {},
    cacheUserLanguage: (lng: string) => {
      AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lng).catch(() => {});
    },
  };

  await i18n
    .use(languageDetector)
    .use(initReactI18next)
    .init({
      resources: translations,
      supportedLngs: allEnabledLanguages,
      // NO hardcoded `lng` — the detector supplies it (persisted → device → default → en)
      fallbackLng: defaultLanguage,
      // empty strings fall back to the default language instead of rendering blank (parity with web)
      returnEmptyString: false,
      ns: NAMESPACES,
      defaultNS: 'common',
      fallbackNS: 'common',
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
    });
};

export default initI18native;
```

> `Localization.getLocales()[0].languageCode` returns the primary device language (e.g. `'de'`). Constrain it with `enabled.includes(...)` so an unsupported device language falls through to the env default rather than showing missing keys.

### 2. Push supported languages to the config store

The base `config.ts` has `// useConfigStore.setState({ supportedLanguages });` commented out. Enable it (done inline above) using the existing helpers — **do not reimplement**:
- `filterSupportedLanguages(definedLanguages, enabledLanguages)` → `packages/common/src/utils/i18n.ts`
- `useConfigStore` (`supportedLanguages: LanguageDefinition[]`) → `packages/common/src/stores/ConfigStore.ts`

This mirrors `platforms/web/src/i18n/config.ts` exactly, so any shared UI that reads `supportedLanguages` from the store works on native too.

### 3. Persist on manual change

In `lib/components/Header/language-switcher.component.tsx`, `handleLanguageChange` currently only calls `i18n.changeLanguage(language)`. With the custom detector's `cacheUserLanguage` in place, i18next persists automatically — but be explicit and defensive:

```ts
import AsyncStorage from '@react-native-async-storage/async-storage';

const handleLanguageChange = async (language: string) => {
  await i18n.changeLanguage(language);
  await AsyncStorage.setItem('@i18n/language', language).catch(() => {});
  setOpenMenu(false);
};
```

The switcher already iterates `DEFINED_LANGUAGES`. Consider iterating the store's `supportedLanguages` instead so it only offers *enabled* languages.

### 4. Mount the switcher

This is the single most important "enable" step — `LanguageSwitcher` is never rendered in the base repo. Add it to the header action row in `lib/components/Header/header.component.tsx`, alongside the search / notifications / profile `IconButton`s:

```tsx
import { LanguageSwitcher } from '~/lib/components/Header/language-switcher.component';
// ...inside the header's right-side action row (near the search/notification/profile buttons):
<LanguageSwitcher />
```

### 5. Fix the dangling namespace

`lib/components/Shelf/shelflist.component.tsx` calls `useTranslation('title')`, but `'title'` is **not** in `NAMESPACES` and there is no `title.json`. Point it at a real namespace (usually `'common'`) or add `title` as a proper namespace + JSON in every locale and regenerate `resources.ts`.

### 6. (Optional) Re-enable the init-error fallback

In `app/_layout.tsx` the `ContainerError` fallback for i18n init failure (~lines 153–168) is commented out. Uncomment it so a failed `initI18native()` shows a recoverable error screen instead of silently proceeding.

---

## Adopting `t()` in the view layer

The infrastructure is far ahead of usage — only ~3 of ~158 `.tsx` files actually translate UI strings; most `useTranslation()` calls only read `i18n.language` to localize *content* from the JW API. To translate a screen/component:

```tsx
import { useTranslation } from 'react-i18next';

const { t } = useTranslation('common');       // pick the right namespace
// ...
<Text>{t('continue')}</Text>                   // key must exist in assets/locales/<code>/common.json
<Text>{t('greeting', { name })}</Text>         // interpolation
```

Guidance, not a mandate: migrate high-visibility strings first. The 12 namespaces + all 5 locale JSONs already exist to back the keys — add keys to **every** locale (or rely on `fallbackLng`). This is incremental; don't attempt a mass rewrite in one pass.

---

## Adding a new language

1. Create `assets/locales/<code>/` with one JSON per namespace (copy `en/` and translate).
2. Add an `index.ts` barrel that imports each JSON and re-exports them (match `en/index.ts`).
3. Register it in `config.ts`: add to `translations` (`<code>: require('../../../assets/locales/<code>')`) and to `DEFINED_LANGUAGES` (`{ code, displayName }`).
4. Add `<code>` to `EXPO_PUBLIC_APP_ENABLED_LANGUAGES`.
5. Run `npx i18next-workspaces` to refresh `resources.ts` if namespaces changed.

---

## From-scratch checklist (reproduce in another Expo app)

1. **Install** `i18next react-i18next expo-localization @react-native-async-storage/async-storage`.
2. **Config dir** `lib/config/i18n/` with `config.ts` (the `initI18native` above) + `resources.ts` (namespace list).
3. **Locales** `assets/locales/<code>/*.json` + an `index.ts` barrel per locale; `require()` them into `translations`.
4. **Env** `EXPO_PUBLIC_APP_ENABLED_LANGUAGES` (comma-separated) and `EXPO_PUBLIC_APP_DEFAULT_LANGUAGE`, read in your env module.
5. **Gate init in the root layout** — call `initI18native()` in a `useEffect` in `app/_layout.tsx`, show a loader until it resolves, then render the app (do NOT render UI before i18n is ready with `useSuspense:false`).
6. **Resolver + custom `languageDetector`** — persisted → device (`Localization.getLocales()`) → env default → `en`; persist via `cacheUserLanguage` / on manual change.
7. **Mount a `LanguageSwitcher`** that calls `i18n.changeLanguage()` and persists.

---

## Key rules / Gotchas

- **Never hardcode `lng`.** The whole "dormant" problem is `lng: 'en'` overriding everything. Let the detector resolve it.
- **Native bundles translations statically** (`require`) — there is **no http-backend and no auto language detector** like web. You must supply the detector yourself.
- **Constrain the device locale** to enabled languages; otherwise an unsupported device language yields missing keys. Always keep the default language in the enabled set.
- **`useSuspense: false`** and gating init in `_layout` go together — rendering before init resolves shows keys instead of text.
- **`resources.ts` is generated** — edit namespaces via locale JSON + `npx i18next-workspaces`, not by hand.
- **`packages/i18n` is an empty stub by design** — its README says so. Native's translations live in `platforms/native/assets/locales`; don't move them into the stub.
- **Reuse the shared helpers** — `filterSupportedLanguages` and `useConfigStore` from `@jwp/ott-common`; don't duplicate them in native.
- **This skill is documentation of the OTT reference setup**; keep the web config (`platforms/web/src/i18n/config.ts`) as the parity reference for `DEFINED_LANGUAGES` and store wiring.
- **Global skill discovery:** the folder name under `~/.claude/skills/` must equal the frontmatter `name` (`react-native-i18n`).
