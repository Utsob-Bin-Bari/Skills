# Project Setup & Build Patterns — React Native / Expo

## Bootstrapping Checklist

```bash
# 1. Create project with bare TypeScript template
npx create-expo-app@latest AppName --template expo-template-bare-typescript

# 2. Switch to bun
rm package-lock.json
bun install

# 3. Install always-on packages (single command)
bun add \
  react-native-screens react-native-gesture-handler \
  react-native-safe-area-context react-native-flash-message \
  react-native-device-info react-native-reanimated \
  "react-native-worklets@>=7.0.0" react-native-keyboard-controller \
  react-dom \
  expo-router expo-linking \
  @react-navigation/elements @react-navigation/native \
  expo-file-system zustand \
  react-native-svg-transformer react-native-svg \
  @react-native-community/netinfo \
  @react-native-async-storage/async-storage \
  zod react-hook-form @hookform/resolvers \
  expo-image expo-font \
  expo-screen-orientation expo-splash-screen \
  expo-build-properties \
  expo-dev-client expo-system-ui \
  expo-constants expo-application expo-status-bar

# After install: verify react-dom version in package.json matches react exactly
# e.g. if react is "19.2.0", set react-dom to "19.2.0" — Metro bundles fail if they differ

# 4. Install icon library (one of):
bun add @expo/vector-icons           # decentralized
bun add @hugeicons/react-native @hugeicons/core-free-icons react-native-svg  # HugeIcons

# 5. Init EAS
eas init
eas build:configure
```

---

## app.json / expo config

```json
{
  "expo": {
    "name": "AppName",
    "slug": "appname",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/images/icon.png",
    "scheme": "appname",
    "userInterfaceStyle": "automatic",
    "ios": {
      "supportsTablet": false,
      "bundleIdentifier": "com.company.appname",
      "buildNumber": "1"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/images/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      },
      "package": "com.company.appname",
      "versionCode": 1,
      "permissions": []
    },
    "web": {
      "bundler": "metro",
      "favicon": "./assets/images/favicon.png"
    },
    "plugins": [
      "expo-router",
      [
        "expo-font",
        {
          "fonts": [
            "./assets/fonts/DMSans-Regular.ttf",
            "./assets/fonts/DMSans-Medium.ttf",
            "./assets/fonts/DMSans-Bold.ttf"
          ]
        }
      ],
      [
        "expo-splash-screen",
        { "image": "./assets/images/splash-icon.png", "resizeMode": "contain", "backgroundColor": "#ffffff" }
      ],
      [
        "expo-build-properties",
        {
          "ios": { "deploymentTarget": "15.1", "newArchEnabled": true },
          "android": { "compileSdkVersion": 35, "targetSdkVersion": 35, "minSdkVersion": 24, "newArchEnabled": true }
        }
      ],
      "expo-system-ui"
    ],
    "experiments": {
      "typedRoutes": true
    }
  }
}
```

---

## EAS Build Configuration

```json
// eas.json
{
  "cli": { "version": ">= 10.0.0", "promptToConfigurePush": false },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": { "simulator": true },
      "env": {
        "EXPO_PUBLIC_ENV": "development",
        "EXPO_PUBLIC_API_URL": "https://api.dev.example.com"
      }
    },
    "staging": {
      "distribution": "internal",
      "channel": "staging",
      "env": {
        "EXPO_PUBLIC_ENV": "staging",
        "EXPO_PUBLIC_API_URL": "https://api.staging.example.com"
      }
    },
    "production": {
      "distribution": "store",
      "channel": "production",
      "env": {
        "EXPO_PUBLIC_ENV": "production",
        "EXPO_PUBLIC_API_URL": "https://api.example.com"
      }
    }
  },
  "submit": {
    "production": {
      "ios": { "appleId": "you@example.com", "ascAppId": "123456789", "appleTeamId": "AAABBBCCC" },
      "android": { "serviceAccountKeyPath": "./secrets/google-service-account.json", "track": "internal" }
    }
  }
}
```

---

## Environment Variables

```bash
# .env.development
EXPO_PUBLIC_ENV=development
EXPO_PUBLIC_API_URL=https://api.dev.example.com

# .env.staging
EXPO_PUBLIC_ENV=staging
EXPO_PUBLIC_API_URL=https://api.staging.example.com

# .env.production
EXPO_PUBLIC_ENV=production
EXPO_PUBLIC_API_URL=https://api.example.com
```

```ts
// lib/constants/env.ts  (or shared/constants/env.ts)
import Constants from 'expo-constants';

export const ENV = {
  API_URL:        process.env.EXPO_PUBLIC_API_URL ?? '',
  ENVIRONMENT:    (process.env.EXPO_PUBLIC_ENV ?? 'development') as 'development' | 'staging' | 'production',
  APP_VERSION:    Constants.expoConfig?.version ?? '0.0.0',
  BUILD_NUMBER:   Constants.expoConfig?.ios?.buildNumber ?? '0',
  IS_DEV:         __DEV__,
  IS_PRODUCTION:  process.env.EXPO_PUBLIC_ENV === 'production',
} as const;
```

Rules:
- All client-side env vars must be prefixed `EXPO_PUBLIC_`
- Never commit `.env.*` files — add to `.gitignore`
- Secret server keys go in EAS Secrets, not in env files
- Validate env shape at startup using Zod

---

## TypeScript Configuration

```json
// tsconfig.json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": false,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./*"]
    }
  },
  "include": ["**/*.ts", "**/*.tsx", ".expo/types/**/*.d.ts", "expo-env.d.ts"]
}
```

```js
// babel.config.js
module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ['module-resolver', {
        root: ['.'],
        alias: { '@': '.' },
      }],
      'react-native-reanimated/plugin',  // must be last
    ],
  };
};
```

---

## Metro Config (SVG + inline requires)

```js
// metro.config.js
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// SVG transformer
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

// Defer module loading for faster cold starts
config.transformer.inlineRequires = true;

module.exports = config;
```

---

## New Architecture (Fabric + JSI)

Enabled via `expo-build-properties` in app.json (see above). Key points:

- New Architecture is stable as of Expo SDK 52 / React Native 0.74
- `react-native-reanimated` 3.x, `react-native-gesture-handler` 2.x fully support it
- `react-native-screens` and `react-native-safe-area-context` support it
- Check new arch compatibility before adding a new native package: [react-native-directory.expo.dev](https://reactnative.directory)

---

## In-App Updates (expo-in-app-updates)

Triggers native store update flows — Google Play In-App Updates on Android, App Store version prompt on iOS.

```bash
bun add expo-in-app-updates
```

```ts
// lib/hooks/use-store-updates.ts
import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import * as ExpoInAppUpdates from 'expo-in-app-updates';

export const useInAppUpdates = () => {
  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web') return;

    const checkForUpdates = async () => {
      try {
        const result = await ExpoInAppUpdates.checkForUpdate();
        if (!result.updateAvailable) return;

        Alert.alert(
          'Update available',
          'A new version of the app is available. Would you like to update now?',
          [
            {
              text: 'Update',
              isPreferred: true,
              onPress: async () => {
                try { await ExpoInAppUpdates.startUpdate(); }
                catch (err) { console.error('Failed to start update:', err); }
              },
            },
            { text: 'Cancel' },
          ],
        );
      } catch (err) {
        console.error('Update check failed:', err);
      }
    };

    checkForUpdates();
  }, []);
};
```

```json
// app.json — iOS needs App Store URL for version query
{
  "expo": {
    "ios": {
      "appStoreUrl": "https://apps.apple.com/app/idYOUR_APP_ID"
    }
  }
}
```

Called via `useInAppUpdates()` at the top of `lib/providers/index.tsx` — no screen-level wiring needed.

---

## Deep Linking (expo-router)

expo-router handles deep links automatically via file-based routing — **no manual `linking` config object is needed** (that pattern belongs to React Navigation's `NavigationContainer`, not expo-router).

```ts
// app.json — register URL scheme
{ "expo": { "scheme": "appname" } }
// Deep link: appname://post/123 → app/post/[id].tsx automatically
```

```tsx
// Universal links (https) — add intentFilters to app.json
{
  "expo": {
    "android": {
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [{ "scheme": "https", "host": "example.com" }],
          "category": ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  }
}
// iOS Associated Domains are set in app.json under ios.associatedDomains
```

```ts
// Read incoming link params — expo-router populates these automatically
import { useLocalSearchParams } from 'expo-router';
const { id } = useLocalSearchParams<{ id: string }>();

// Build a shareable link programmatically
import * as Linking from 'expo-linking';
const url = Linking.createURL('/post/123'); // appname://post/123
```

---

## Expo Config Plugins (custom native config)

Use config plugins to modify native code without ejecting.

```ts
// plugins/withCustomAndroidPermissions.ts
import { ConfigPlugin, withAndroidManifest } from 'expo/config-plugins';

const withCustomAndroidPermissions: ConfigPlugin = (config) => {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    if (!manifest['uses-permission']) manifest['uses-permission'] = [];
    manifest['uses-permission'].push(
      { $: { 'android:name': 'android.permission.VIBRATE' } }
    );
    return mod;
  });
};

export default withCustomAndroidPermissions;
```

```json
// app.json
{ "expo": { "plugins": ["./plugins/withCustomAndroidPermissions"] } }
```

---

## patch-package

Use when a third-party package has a bug you can't wait for upstream to fix.

```bash
# 1. Modify node_modules/package-name/src/File.js
# 2. Create the patch
npx patch-package package-name
# 3. Add postinstall hook
```

```json
// package.json
{
  "scripts": {
    "postinstall": "patch-package"
  }
}
```

All patches live in `patches/` directory — commit them.

---

## CI/CD (GitHub Actions + EAS)

```yaml
# .github/workflows/build.yml
name: EAS Build

on:
  push:
    branches: [main, staging]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - uses: expo/expo-github-action@v8
        with:
          eas-version: latest
          token: ${{ secrets.EXPO_TOKEN }}
      - name: Build (staging)
        if: github.ref == 'refs/heads/staging'
        run: eas build --platform all --profile staging --non-interactive
      - name: Build (production)
        if: github.ref == 'refs/heads/main'
        run: eas build --platform all --profile production --non-interactive
```

---

## Project Setup Checklist

```
Initial setup:
- [ ] PROJECT_IDEA.md created (project concept, target users, core features)
- [ ] Created with: npx create-expo-app@latest AppName --template expo-template-bare-typescript
- [ ] package-lock.json deleted, ran bun install to switch to bun
- [ ] package.json scripts block replaced with standard scripts (start, android, ios, type-check, etc.)
- [ ] All always-install packages added via bun add
- [ ] Icon library chosen and installed
- [ ] Folder structure chosen (Layered/Default/Modular) and scaffolded
- [ ] tsconfig.json with strict:true and path aliases (@/*)
- [ ] babel.config.js with module-resolver + reanimated plugin (last)
- [ ] metro.config.js with SVG transformer + inlineRequires
- [ ] app/ files contain only navigation config + screen imports (no UI content in app/)

Configuration:
- [ ] app.json with correct bundleIdentifier / package name
- [ ] expo-build-properties: iOS deploymentTarget, Android compileSdk + newArchEnabled
- [ ] eas.json with development / staging / production profiles
- [ ] .env files per environment (never committed)
- [ ] ENV constants file with Zod or typed validation
- [ ] expo-system-ui configured (root background color)

Native:
- [ ] expo-splash-screen configured in app.json plugins
- [ ] expo-font plugin in app.json with all font file paths (PostScript-named .ttf files)
- [ ] fonts.constants.ts created with typed font family names
- [ ] No Font.loadAsync in _layout.tsx — fonts are embedded at build time
- [ ] GestureHandlerRootView wraps entire app
- [ ] SafeAreaProvider wraps entire app
- [ ] FlashMessage rendered at root (above all screens)

Updates & CI:
- [ ] expo-in-app-updates installed (feature-based — add when submitting to stores)
- [ ] app.json ios.appStoreUrl set for iOS version query
- [ ] useInAppUpdates() called in lib/providers/index.tsx
- [ ] GitHub Actions workflow for EAS builds
- [ ] patch-package postinstall script if patches/ directory exists
```
