---
name: react-native-architecture
description: Production-grade React Native / Expo architecture. Covers project bootstrapping, package selection, folder structures (Layered/Default/Modular), state management, API layer, navigation, TypeScript patterns, offline support, and testing. Always asks about project idea, monorepo setup, icon library, and folder structure before starting. Uses bun, blank-typescript template, and keeps all screen content in lib/ — app/ is navigation only.
metadata:
  author: Utsob
  version: 3.1.0
  category: mobile-development (react-native)
  tags: [react-native, expo, architecture, state-management, typescript, testing, expo-router]
---

# React Native Architecture (Expo Standard)

---

## Onboarding Questions — Ask BEFORE Starting Any New Project

### Q0: Project Idea
> "Do you have a project idea already, or would you like to brainstorm one together?"

- If they have one: ask for a brief description, then create a `PROJECT_IDEA.md` file in the project root capturing the app concept, target users, core features, and technical scope before writing any code.
- If they want to brainstorm: propose 3–5 concrete app ideas, let them pick, then create `PROJECT_IDEA.md` before proceeding.

**Never skip this step for new projects.** The idea doc becomes the north star for all architectural decisions.

---

### Q0.5: Monorepo
> "Is this a monorepo, or a standalone React Native project?"

**If standalone:** proceed normally — all files, packages, and config live in the project root.

**If monorepo:**
- The React Native / Expo app lives inside a `mobile/` (or `native/`) subfolder. Ask the user what the subfolder is named.
- **Never create or modify any files outside that subfolder.**
- Use bun workspaces to hoist all packages to the **root** `node_modules` so `mobile/` can resolve them from there.
- Provide the root-level config files the user must add themselves (workspace `package.json`, root `bunfig.toml`) — output them as code blocks for the user to paste; do not write them outside the mobile folder.

**Monorepo workspace setup (output as code blocks for the user to add at root):**

```json
// root package.json — user adds this at repo root
{
  "private": true,
  "workspaces": ["mobile"],
  "scripts": {
    "mobile": "bun run --cwd mobile"
  }
}
```

```toml
# root bunfig.toml — user adds this at repo root
[install]
# Hoist all packages from workspace members to root node_modules
hoist = true
```

```js
// mobile/metro.config.js — extend to watch root node_modules
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);

// Watch root node_modules so Metro can resolve hoisted packages
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// SVG transformer
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

// Defer module loading for faster cold starts
config.transformer.inlineRequires = true;

module.exports = config;
```

**How install works in monorepo mode:**
- `bun install` at repo root → installs everything (root + all workspaces) into root `node_modules`
- `cd mobile && bun install` → bun detects the workspace root, installs into root `node_modules`
- `mobile/` resolves packages from root `node_modules` automatically

**Everything else (Q1 onwards, bootstrapping, folder structure, code) applies only inside the `mobile/` folder.**

---

### Q1: Icon Library
> "Are icons centralized from a specific library, or decentralized?"

**If HugeIcons:**
```bash
bun add @hugeicons/core-free-icons @hugeicons/react-native react-native-svg
```
```tsx
import { HugeiconsIcon } from '@hugeicons/react-native';
import { Home01Icon } from '@hugeicons/core-free-icons';

<HugeiconsIcon icon={Home01Icon} size={24} color="#000" />
```

**If a different specific library:** Search the web for the correct package(s), installation, and usage before proceeding.

**If decentralized (mixed/general):**
```bash
bun add @expo/vector-icons
```
```tsx
import { Ionicons } from '@expo/vector-icons';
<Ionicons name="home" size={24} color="#000" />
```

---

### Q2: Folder Structure
> "Which folder structure do you prefer: **Layered**, **Default**, or **Modular**?"

Once the user answers, create that structure immediately and maintain it consistently throughout the project — never mix patterns.

---

### Q3: Custom Fonts
> "Do you want to use custom fonts in this project?"

- **If yes:** Tell the user:
  > "Great! Please add your font files to `assets/fonts/`. Each file **must be named using its PostScript name** (e.g. `DMSans-Bold.ttf`, not `DM Sans Bold.ttf`).
  > To find the PostScript name on macOS: open **Font Book** → select the font → click `ⓘ` → look for the **PostScript name** field.
  > Once all font files are in place, let me know and I'll set everything up."

  Then wait for the user to confirm fonts are added, then proceed with the full **Font Architecture** steps (Steps 1–5 in the Font Architecture section below).

- **If no:** Skip the Font Architecture section entirely. Do not create `fonts.constants.ts`, do not register any expo-font plugin in `app.json`, and do not reference `Fonts.*` anywhere.

**Never skip this question.** Font setup is opt-in — do not add any font configuration unless the user explicitly says yes here.

---

## Project Bootstrapping

### Rule 1 — Always Expo over bare React Native
New projects must use Expo for CI/CD pipeline compatibility, native in-app updates (expo-in-app-updates), and EAS Build.

### Rule 2 — Standard init command
```bash
# 1. Create the project with blank TypeScript template
npx create-expo-app@latest AppName --template blank-typescript

# 2. Switch to bun (delete npm lockfile, install with bun)
rm package-lock.json
bun install
```

> **Why blank TypeScript?** The `blank-typescript` template gives a clean slate with TypeScript pre-configured and no opinionated navigation boilerplate. All routing and navigation structure is added intentionally per the architecture pattern.

### Rule 3 — Always install these packages first
```bash
# Core / Always Install
bun add \
  expo-secure-store \
  react-native-screens \
  react-native-gesture-handler \
  react-native-safe-area-context \
  react-native-flash-message \
  react-native-device-info \
  react-native-reanimated \
  "react-native-worklets@>=7.0.0" \
  react-native-keyboard-controller \
  react-dom \
  expo-router \
  expo-linking \
  @react-navigation/elements \
  @react-navigation/native \
  expo-file-system \
  zustand \
  react-native-svg \
  @react-native-community/netinfo \
  @react-native-async-storage/async-storage \
  zod \
  react-hook-form \
  @hookform/resolvers \
  expo-image \
  expo-font \
  expo-screen-orientation \
  expo-splash-screen \
  expo-build-properties \
  expo-dev-client \
  expo-system-ui \
  expo-constants \
  expo-application \
  expo-status-bar

# Dev dependencies
bun add --dev \
  react-native-svg-transformer
```

> **After install:** Open `package.json` and verify `react-dom` is set to the **exact same version** as `react`. Expo SDK pins `react` to a specific version (e.g. `"19.2.0"`) — set `react-dom` to match. Metro will fail to bundle on any platform if they differ (Expo SDK 55+ statically imports `react-dom/client`).

### Rule 4 — Set package.json scripts
Replace the default scripts block with these. Use the actual project name for any workspace-specific scripts (e.g. `open-xcode`):

```json
"scripts": {
  "start": "expo start",
  "reset-project": "node ./scripts/reset-project.js",
  "clean-android": "expo prebuild --clean --platform android",
  "clean-ios": "expo prebuild --clean --platform ios",
  "clean-prebuild": "expo prebuild --clean",
  "prebuild": "expo prebuild",
  "android": "expo run:android",
  "ios": "expo run:ios",
  "type-check": "tsc --noEmit",
  "ios-release": "expo run:ios --configuration Release",
  "android-release": "expo run:android --variant=release",
  "open-xcode": "open ios/AppName.xcworkspace",
  "open-studio": "open android/app/build.gradle",
  "web": "expo start --web",
  "lint": "expo lint",
  "postinstall": "patch-package"
}
```

> Replace `AppName` in `open-xcode` with the actual `.xcworkspace` filename. The `postinstall` script requires `patch-package` to be installed — add it only when a `patches/` directory exists.

---

### Feature-based additions (install only when needed)
| Feature | Package(s) |
|---------|-----------|
| In-App Update | `expo-in-app-updates` |
| Gradient | `expo-linear-gradient` |
| Sound | `react-native-sound` |
| Push Notifications | `@notifee/react-native @react-native-firebase/app @react-native-firebase/messaging` |
| Local DB | `react-native-sqlite-storage` |
| Camera | `react-native-vision-camera` |
| Gallery | `expo-image-picker` |
| Bottom Tabs | `@react-navigation/bottom-tabs` |
| In-App Browser | `expo-web-browser` |
| Patching | `patch-package` |
| WebView | `react-native-webview` |
| iOS Symbols | `expo-symbols` |
| Date Utilities | `date-fns` |
| Haptics | `expo-haptics` |
| Analytics | `expo-insights` |

### Rule 5 — Run lint after every feature
After completing each feature (new screen, component, hook, API integration, etc.), always run:
```bash
bun run lint
```
Fix all lint errors before moving on. Do not skip or defer lint fixes.

---

### Known packages (use when project already has them)
```
@inplayer-org/inplayer.js        @inversifyjs/reflect-metadata-utils
@jwplayer/jwplayer-react-native  @portabletext/react
inversify                        react-native-credit-card-input
react-native-web                 reflect-metadata
@react-native-community/datetimepicker
@react-native-masked-view/masked-view
@react-navigation/stack          @reduxjs/toolkit
redux                            axios
diff-match-patch                 react-error-boundary
```

---

## Folder Structures

### Option A — Layered (DDD-inspired)
Best for: complex apps with sync, offline, multiple data sources, domain-heavy logic.

```
assets/
├── svgs/
├── images/
└── fonts/

app/                                  ← expo-router file-based routing
├── _layout.tsx                       ← Root layout (providers, fonts, splash)
├── +not-found.tsx
├── (auth)/
│   ├── _layout.tsx
│   ├── login.tsx
│   └── signup.tsx
├── (tabs)/
│   ├── _layout.tsx                   ← Tab bar config
│   ├── index.tsx                     ← Home
│   ├── explore.tsx
│   └── settings.tsx
└── [feature]/
    ├── _layout.tsx
    ├── index.tsx
    └── [id].tsx

lib/                                  ← All architecture layers
├── types/                            ← Pure TS types & interfaces (no logic)
│   ├── [domain]/
│   │   └── *.ts
│   ├── store/                        ← Zustand store state shape types
│   │   └── *.ts
│   ├── declarations/                 ← Third-party .d.ts module declarations
│   │   ├── globals.d.ts
│   │   └── *.d.ts
│   └── index.ts
│
├── application/                      ← Business logic
│   ├── store/                        ← Zustand stores (state + actions)
│   │   ├── authStore.ts
│   │   └── index.ts
│   ├── services/
│   │   ├── auth/
│   │   │   ├── login/
│   │   │   ├── logout/
│   │   │   ├── signup/
│   │   │   └── index.ts
│   │   └── [domain]/
│   │       └── *.ts
│   ├── validators/
│   │   ├── loginValidator.ts
│   │   └── index.ts
│   ├── context/                      ← React contexts + hooks (no UI)
│   │   ├── ThemeContext.tsx
│   │   ├── OnlineContext.tsx
│   │   └── index.ts
│   ├── providers/                    ← Context providers + centralized Providers
│   │   ├── index.tsx                 ← Centralized <Providers> wrapper
│   │   ├── theme.provider.tsx
│   │   ├── online-manager.provider.tsx
│   │   └── *.provider.tsx
│   └── hooks/                        ← App-level hooks (non-UI, e.g. useInAppUpdates)
│       ├── use-store-updates.ts
│       └── *.ts
│
├── infrastructure/                   ← External world adapters
│   ├── api/
│   │   ├── config/
│   │   │   └── apiConfig.ts
│   │   ├── endpoints/
│   │   │   └── *.ts
│   │   └── requests/
│   │       └── [domain]/
│   ├── storage/
│   │   ├── DatabaseInit.ts
│   │   ├── DatabaseSchema.ts
│   │   └── index.ts
│   └── utils/
│       ├── NetworkService.ts
│       └── index.ts
│
└── presentation/                     ← All UI: screens, components, hooks, styles
    ├── screens/                      ← Full screen components (imported by app/ routes)
    │   ├── home/
    │   │   └── HomeScreen.tsx
    │   ├── auth/
    │   │   ├── LoginScreen.tsx
    │   │   └── SignupScreen.tsx
    │   └── [feature]/
    │       └── *.tsx
    ├── components/
    │   ├── svgs/
    │   └── *.tsx
    ├── ui/                           ← Primitive UI elements (text.ui, button.ui, etc.)
    │   └── *.ui.tsx
    ├── wrappers/                     ← UI wrappers (e.g. flash-message.wrapper)
    │   └── *.wrapper.tsx
    ├── hooks/                        ← UI hooks that connect store → component
    │   └── *.ts
    ├── constants/
    │   └── colors.ts
    ├── styles/
    │   └── commonStyles.ts
    └── utils/
        ├── spacing.ts
        ├── statusBarConfig.ts
        └── index.ts
```

**Layer rules:**
- `types/` — zero logic, only interfaces and type aliases
- `application/` — business rules, Zustand stores, validators, React contexts, providers, app-level hooks
- `application/context/` — React context definitions + context hooks (e.g. `useTheme`, `useOnline`); no JSX
- `application/providers/` — context provider components; `providers/index.tsx` is the centralized `<Providers>` wrapper
- `application/hooks/` — non-UI app-level hooks (e.g. `useInAppUpdates`); called from providers or services, not from screens
- `infrastructure/` — all I/O (network, storage, device APIs)
- `presentation/screens/` — full screen components; `app/` route files import from here (1–3 lines each)
- `presentation/components/` — reusable sub-components, never whole screens
- `presentation/ui/` — primitive UI elements (Text, Button, Input, etc.)
- `presentation/wrappers/` — UI wrappers that render alongside screen content (e.g. FlashMessageWrapper)
- `app/` files are navigation-only wrappers — they never contain UI or logic directly

**Import path mapping by structure** — always use the path for the chosen structure:

| Concept | Layered | Default / Modular |
|---|---|---|
| Context files | `@/lib/application/context/` | `@/lib/contexts/` |
| Providers | `@/lib/application/providers` | `@/lib/providers` |
| App-level hooks | `@/lib/application/hooks/` | `@/lib/hooks/` |
| UI primitives | `@/lib/presentation/ui/` | `@/lib/ui/` |
| Wrappers | `@/lib/presentation/wrappers/` | `@/lib/wrappers/` |
| Screens | `@/lib/presentation/screens/` | `@/lib/screens/` |

> When writing any import path or file-path comment in code, always substitute the correct path for the active structure. Never hardcode Layered paths in Default/Modular projects or vice versa.

---

### Option B — Default (Component-by-screen)
Best for: mid-size apps, teams familiar with classic React patterns, fast onboarding.

```
app/                                  ← expo-router file-based routing
├── _layout.tsx
├── index.tsx
├── +not-found.tsx
├── (auth)/
│   ├── _layout.tsx
│   ├── login.tsx
│   ├── register.tsx
│   ├── forgot-password.tsx
│   └── reset-password.tsx
├── (tabs)/
│   ├── _layout.tsx
│   ├── index.tsx
│   └── [tab].tsx
└── [feature]/
    ├── index.tsx
    └── [id].tsx

lib/
├── screens/                          ← Full screen components (imported by app/ routes)
│   ├── home/
│   │   └── HomeScreen.tsx
│   ├── auth/
│   │   ├── LoginScreen.tsx
│   │   └── RegisterScreen.tsx
│   └── [feature]/
│       └── *.tsx
├── components/                       ← Screen-level component folders
│   ├── [screen-name]/
│   │   └── *.tsx
│   ├── reusable/                     ← Shared layout components
│   └── wrappers/                     ← Flash-message, keyboard, etc.
├── ui/                               ← Primitive UI atoms
│   ├── button.ui.tsx
│   ├── input.ui.tsx
│   ├── text.ui.tsx
│   └── *.ui.tsx
├── services/
│   ├── AuthService.ts
│   ├── StorageService.ts
│   └── *.ts
├── hooks/
│   └── use-*.hook.ts
├── contexts/
│   └── *.tsx
├── providers/
│   ├── index.tsx
│   └── *.provider.tsx
├── wrappers/
│   └── *.wrapper.tsx
├── styles/
│   ├── colors.style.ts
│   ├── theme.style.ts
│   ├── variables.style.ts
│   ├── global.text.style.ts
│   └── global.container.style.ts
├── types/
│   └── *.ts
├── constants/
│   ├── config.ts
│   ├── env.ts
│   └── fonts.constants.ts
└── utils/
    └── *.ts

assets/
├── fonts/
├── images/
└── svgs/

patches/                              ← patch-package patches
app.json
eas.json
babel.config.js
metro.config.js
tsconfig.json
```

**Layer rules:**
- `screens/` — full-page screen components; `app/` route files import from here and re-export as default
- `ui/` — stateless primitives only (Button, Input, Text, Tag)
- `components/[screen]/` — screen-specific composite components used by screens
- `components/reusable/` — shared composites used across multiple screens
- `services/` — all business logic and I/O
- `hooks/` — bridge between services and components
- `app/` files never contain JSX — they are 1–3 line import/re-export wrappers only

---

### Option C — Modular (Feature-module isolation)
Best for: large teams, multiple product areas, micro-frontend thinking, long-lived codebases.

```
app/                                  ← expo-router file-based routing
├── _layout.tsx
├── index.tsx
├── +not-found.tsx
├── (auth)/
│   ├── _layout.tsx
│   └── *.tsx
├── (tabs)/
│   ├── _layout.tsx
│   └── *.tsx
└── [feature]/
    └── *.tsx

modules/                              ← Isolated feature modules
├── auth/
│   ├── screens/                      ← Screen components (exported via index.ts)
│   │   ├── LoginScreen.tsx
│   │   └── SignupScreen.tsx
│   ├── components/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── types/
│   ├── validators/
│   └── index.ts                      ← Public API only (exports screens + public hooks)
├── [feature]/
│   ├── screens/
│   │   └── *.tsx
│   ├── components/
│   ├── hooks/
│   ├── services/
│   ├── store/
│   ├── types/
│   └── index.ts
└── ...

shared/                               ← Cross-module shared code
├── ui/                               ← Primitive UI atoms
│   ├── Button.tsx
│   ├── Input.tsx
│   ├── Text.tsx
│   └── index.ts
├── components/                       ← Generic composites
│   └── *.tsx
├── hooks/
│   └── *.ts
├── services/
│   ├── api/
│   │   ├── apiClient.ts
│   │   └── endpoints/
│   └── storage/
│       └── storageService.ts
├── store/                            ← App-level Zustand slices
│   └── appStore.ts
├── styles/
│   ├── colors.ts
│   ├── spacing.ts
│   └── theme.ts
├── types/
│   ├── declarations/
│   └── index.ts
├── constants/
│   └── *.ts
└── utils/
    └── *.ts

assets/
├── fonts/
├── images/
└── svgs/

patches/
app.json
eas.json
babel.config.js
metro.config.js
tsconfig.json
```

**Module rules:**
- Modules **never import from each other** — shared code lives in `shared/`
- Each module's `index.ts` is its only public API — screens are exported from there
- `app/` route files import screen components from `modules/[name]` (via index.ts) and re-export as default — they contain no UI
- Cross-cutting concerns (auth token, network) go in `shared/services/`

---

## API Layer

### API client (native `fetch` — preferred over axios)
```ts
// shared/services/api/apiClient.ts  (or lib/infrastructure/api/config/apiConfig.ts)
import { useAuthStore } from '@/modules/auth/store/authStore'; // adjust path per structure

const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

// Prevents multiple simultaneous refresh calls (token refresh lock)
let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

async function refreshAccessToken(): Promise<string> {
  const { refreshToken, setToken, clearAuth } = useAuthStore.getState();
  if (!refreshToken) { clearAuth(); throw new Error('No refresh token'); }

  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) { clearAuth(); throw new Error('Session expired'); }
  const { token } = await res.json();
  setToken(token);
  return token;
}

async function request<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const token = useAuthStore.getState().token;

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  // Token refresh + retry on 401
  if (res.status === 401 && retry) {
    if (isRefreshing) {
      // Queue this request until refresh completes
      const newToken = await new Promise<string>((resolve) => refreshQueue.push(resolve));
      return request<T>(path, options, false);
    }

    isRefreshing = true;
    try {
      const newToken = await refreshAccessToken();
      refreshQueue.forEach((resolve) => resolve(newToken));
      refreshQueue = [];
      return request<T>(path, options, false); // retry once with new token
    } finally {
      isRefreshing = false;
    }
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error?.message ?? `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  get:    <T>(path: string) => request<T>(path),
  post:   <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put:    <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  patch:  <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
```

### Endpoints pattern
```ts
// infrastructure/api/endpoints/AuthEndpoints.ts
export const AuthEndpoints = {
  login:   '/auth/login',
  signup:  '/auth/signup',
  logout:  '/auth/logout',
  refresh: '/auth/refresh',
} as const;
```

### Request function pattern
```ts
// infrastructure/api/requests/auth/loginRequest.ts
import { api } from '../config/apiClient';
import { AuthEndpoints } from '../endpoints/AuthEndpoints';
import type { LoginDTO, AuthResponse } from '@/lib/types/auth';

export async function loginRequest(dto: LoginDTO): Promise<AuthResponse> {
  return api.post<AuthResponse>(AuthEndpoints.login, dto);
}
```

---

## State Management (Zustand)

```ts
// Auth tokens must use expo-secure-store (Keychain on iOS / Keystore on Android).
// AsyncStorage is unencrypted — never store tokens there.
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Secure storage adapter for Zustand persist middleware
const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  setAuth: (token: string, refreshToken: string, user: User) => void;
  setToken: (token: string) => void;
  clearAuth: () => void;
}

// Token + refreshToken persisted to Keychain/Keystore via expo-secure-store
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      refreshToken: null,
      user: null,
      setAuth: (token, refreshToken, user) => set({ token, refreshToken, user }),
      setToken: (token) => set({ token }),
      clearAuth: () => set({ token: null, refreshToken: null, user: null }),
    }),
    {
      name: 'auth-secure',
      storage: createJSONStorage(() => secureStorage),
      // Non-sensitive user profile can live in AsyncStorage for speed
      partialize: (state) => ({
        token: state.token,
        refreshToken: state.refreshToken,
        user: state.user,
      }),
    }
  )
);

// Subscribe to only what you need — prevent unnecessary re-renders
const token = useAuthStore((s) => s.token);
```

> **Rule:** Tokens → `expo-secure-store`. Non-sensitive prefs/settings → `AsyncStorage`. Never mix them up.

---

## Form Validation (React Hook Form + Zod)

```ts
// application/validators/loginValidator.ts
import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Min 8 characters'),
});

export type LoginDTO = z.infer<typeof LoginSchema>;
```

```ts
// lib/presentation/hooks/useLogin.ts — form logic in a hook, NOT in the screen component
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginDTO } from '@/lib/application/validators/loginValidator';
import { loginService } from '@/lib/application/services/auth/login';
import { useAuthStore } from '@/lib/application/store/authStore';
import { showMessage } from 'react-native-flash-message';
import { router } from 'expo-router';

export function useLogin() {
  const setAuth = useAuthStore((s) => s.setAuth);

  const form = useForm<LoginDTO>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit(async (dto) => {
    try {
      const { token, refreshToken, user } = await loginService(dto);
      setAuth(token, refreshToken, user);
      router.replace('/(tabs)');
    } catch (err) {
      showMessage({ message: (err as Error).message, type: 'danger' });
    }
  });

  return { form, onSubmit };
}

// Screen component stays thin — just wires the hook
// const { form, onSubmit } = useLogin();
```

> Never put `useForm` directly in a screen component. Always wrap it in a dedicated hook in the `hooks/` layer. This keeps screens thin and logic testable.

---

## Screen Content Rule — `app/` is navigation only

**The `app/` directory is exclusively for routing/navigation configuration.** It must never contain screen UI or business logic directly.

| What goes in `app/` | What goes in `lib/` (or `modules/`) |
|---|---|
| `_layout.tsx` files (Stack, Tabs config) | Actual screen components (`HomeScreen`, `LoginScreen`) |
| `index.tsx` redirects | All UI components, hooks, styles |
| Route files that **import and render** a screen | All business logic |

```tsx
// ✅ CORRECT — app/(tabs)/index.tsx (Default structure)
import { HomeScreen } from '@/lib/screens/home/HomeScreen';
export default HomeScreen;

// ✅ CORRECT — app/(tabs)/index.tsx (Layered structure)
import { HomeScreen } from '@/lib/presentation/screens/home/HomeScreen';
export default HomeScreen;

// ✅ CORRECT — app/(tabs)/index.tsx (Modular structure)
import { HomeScreen } from '@/modules/home';   // exported via module's index.ts
export default HomeScreen;

// ❌ WRONG — UI/logic directly in app/
export default function Home() {
  return <View><Text>My content</Text></View>; // NO
}
```

Every route file in `app/` should be 1–3 lines: import the screen component, re-export it as default. Nothing more.

---

## Navigation (expo-router + typed params)

```tsx
// app/_layout.tsx — Root layout with providers
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Providers } from '@/lib/providers';                 // Default/Modular
// import { Providers } from '@/lib/application/providers'; // Layered

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Providers>
          <Stack screenOptions={{ headerShown: false }} />
        </Providers>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
```

```tsx
// Auth-gated redirect in app/index.tsx
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/lib/application/store/authStore';

export default function Index() {
  const token = useAuthStore((s) => s.token);
  return <Redirect href={token ? '/(tabs)' : '/(auth)/login'} />;
}
```

```tsx
// Typed navigation
import { router, useLocalSearchParams } from 'expo-router';

// Navigate
router.push('/(tabs)');
router.push({ pathname: '/task/[id]', params: { id: '123' } });

// Read params
const { id } = useLocalSearchParams<{ id: string }>();
```

---

## SVG Setup (react-native-svg-transformer)

```js
// metro.config.js
const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);

config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

// Defer module loading until first use — faster cold start
config.transformer.inlineRequires = true;

module.exports = config;
```

```tsx
// Usage
import Logo from '@/assets/svgs/logo.svg';
<Logo width={120} height={40} />
```

---

## Environment Variables

```ts
// lib/constants/env.ts  (or shared/constants/env.ts)
import Constants from 'expo-constants';

export const ENV = {
  API_URL:     process.env.EXPO_PUBLIC_API_URL ?? '',
  APP_VERSION: Constants.expoConfig?.version ?? '0.0.0',
  IS_DEV:      __DEV__,
} as const;
```

`.env` / `.env.staging` / `.env.production` — prefix all client vars with `EXPO_PUBLIC_`.

---

## Network & Offline

Online state is a first-class provider — not a per-component hook — so any part of the app can read connectivity without re-subscribing to NetInfo.

**Step 1 — context**
```ts
// lib/application/context/OnlineContext.tsx
import { createContext, useContext } from 'react';

interface OnlineContextType {
  isOnline: boolean;
}

export const OnlineContext = createContext<OnlineContextType | undefined>(undefined);

export const useOnline = (): OnlineContextType => {
  const context = useContext(OnlineContext);
  if (!context) throw new Error('useOnline must be used within OnlineManagerProvider');
  return context;
};
```

**Step 2 — provider** (single NetInfo subscription, flash message on change)
```tsx
// lib/application/providers/online-manager.provider.tsx
import React, { ReactNode, useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { showMessage } from 'react-native-flash-message';
import { OnlineContext } from '@/lib/application/context/OnlineContext';

export const OnlineManagerProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Seed initial state
  useEffect(() => {
    NetInfo.fetch().then((state) => setIsOnline(!!state.isConnected));
  }, []);

  // Subscribe and notify on change
  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      const next = !!state.isConnected;
      if (next !== isOnline) {
        setIsOnline(next);
        showMessage({
          message: next ? 'Back online' : 'You are offline',
          type: next ? 'success' : 'warning',
        });
      }
    });
  }, [isOnline]);

  return <OnlineContext.Provider value={{ isOnline }}>{children}</OnlineContext.Provider>;
};
```

**Step 3 — FlashMessage wrapper** (respects safe area insets)
```tsx
// lib/presentation/wrappers/flash-message.wrapper.tsx
import React from 'react';
import FlashMessage from 'react-native-flash-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const FlashMessageWrapper: React.FC = () => {
  const { top } = useSafeAreaInsets();
  return <FlashMessage statusBarHeight={top} />;
};
```

**Step 4 — add both to centralized Providers** (see full `Providers` in Keyboard Handling section)

**Step 5 — usage anywhere in the app**
```ts
const { isOnline } = useOnline();
```

---

## Keyboard Handling

`react-native-keyboard-controller` replaces the built-in `KeyboardAvoidingView`. It provides gesture-driven avoidance on iOS and a unified API on Android.

**Step 1 — add `KeyboardProvider` to Providers**
```tsx
// lib/application/providers/index.tsx
import React, { ReactNode } from 'react';
import { ThemeProvider } from './theme.provider';
import { OnlineManagerProvider } from './online-manager.provider';
import { FlashMessageWrapper } from '@/lib/presentation/wrappers/flash-message.wrapper';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useInAppUpdates } from '../hooks/use-store-updates';

export const Providers: React.FC<{ children: ReactNode }> = ({ children }) => {
  useInAppUpdates();
  return (
    <ThemeProvider>
      <OnlineManagerProvider>
        <KeyboardProvider>
          {children}
        </KeyboardProvider>
        <FlashMessageWrapper />
      </OnlineManagerProvider>
    </ThemeProvider>
  );
};
```

**Step 2 — create `KeyboardAvoidingComponent` wrapper**

`KEYBOARD_AVOIDING_VIEW` is defined in `variables.style.ts` (see Global Container Styles section).

```tsx
// lib/components/wrappers/keyboard.wrapper.tsx
import React from 'react';
import {
  KeyboardAwareScrollView,
  KeyboardGestureArea,
  type KeyboardAwareScrollViewProps,
} from 'react-native-keyboard-controller';
import { useTheme } from '@/lib/contexts/ThemeContext';
import { useGlobalContainerStyles } from '@/lib/styles/global.container.style';
import { KEYBOARD_AVOIDING_VIEW } from '@/lib/styles/variables.style';

type KeyboardAvoidingComponentProps = {
  children: React.ReactNode | React.ReactNode[];
  bottomOffset?: number;
} & KeyboardAwareScrollViewProps;

export const KeyboardAvoidingComponent: React.FC<KeyboardAvoidingComponentProps> = ({
  children,
  contentContainerStyle,
  bottomOffset = KEYBOARD_AVOIDING_VIEW.keyboardVerticalOffset,
  ...rest
}) => {
  const { theme } = useTheme();
  const globalContainerStyles = useGlobalContainerStyles(theme);

  return (
    <KeyboardGestureArea interpolator="ios" style={{ flex: 1 }}>
      <KeyboardAwareScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        bottomOffset={bottomOffset}
        keyboardShouldPersistTaps="handled"
        {...rest}
        style={[globalContainerStyles.wrapper, { flex: 1 }]}
        contentContainerStyle={[{ flexGrow: 1 }, contentContainerStyle]}
      >
        {children}
      </KeyboardAwareScrollView>
    </KeyboardGestureArea>
  );
};
```

**Step 3 — usage in screens**

Wrap screen content in `KeyboardAvoidingComponent`. The outer `View` handles background color and padding; `KeyboardAvoidingComponent` owns all scrolling and keyboard avoidance:
```tsx
import { KeyboardAvoidingComponent } from '@/lib/components/wrappers/keyboard.wrapper';

export const LoginScreen: React.FC = () => {
  const { theme } = useTheme();
  const globalContainerStyles = useGlobalContainerStyles(theme);

  return (
    <View style={[globalContainerStyles.wrapperFlexWithPaddingToHeader, { backgroundColor: theme.colors.authBackground }]}>
      <HeaderBack title="" />
      <KeyboardAvoidingComponent>
        <View style={globalContainerStyles.keyboardContentContainer}>
          {/* form content */}
        </View>
      </KeyboardAvoidingComponent>
    </View>
  );
};
```

### Rules
- **Never** use React Native's built-in `KeyboardAvoidingView` — use `KeyboardAvoidingComponent`
- `KeyboardProvider` must be in `Providers` — never added directly in `_layout.tsx`
- `bottomOffset` default lives in `variables.style.ts` — never hardcoded at call sites
- `KeyboardGestureArea` uses `interpolator="ios"` for gesture-driven avoidance on both platforms

---

## Error Handling

```tsx
// shared/components/ScreenErrorBoundary.tsx
import { ErrorBoundary } from 'react-error-boundary';
import { View } from 'react-native';
import { Text } from '@/lib/ui/text.ui';
import { Button } from '@/lib/ui/button.ui';

function Fallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <Text textThemeName="bodyCormorant" style={{ marginBottom: 16 }}>Something went wrong</Text>
      <Button text="Try again" onPress={resetErrorBoundary} />
    </View>
  );
}

export function ScreenErrorBoundary({ children }: React.PropsWithChildren) {
  return <ErrorBoundary FallbackComponent={Fallback}>{children}</ErrorBoundary>;
}
```

For non-crashing errors (API errors, validation errors) use `react-native-flash-message`:
```ts
import { showMessage } from 'react-native-flash-message';

showMessage({ message: 'Login failed', type: 'danger' });
showMessage({ message: 'Saved!', type: 'success' });
```

---

## TypeScript Config

```json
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

**Discriminated union for async state:**
```ts
type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: Error };
```

**Zod for API boundary validation:**
```ts
const UserSchema = z.object({ id: z.string().uuid(), email: z.string().email(), name: z.string() });
export type User = z.infer<typeof UserSchema>;

const user = UserSchema.parse(apiResponse); // throws if shape is wrong
```

---

## Performance

```ts
// Selectors — never subscribe to the whole store
const token = useAuthStore((s) => s.token); ✓
const store = useAuthStore();               ✗

// Memoize derived data
const filtered = useMemo(() => items.filter(pred), [items, pred]);
const handlePress = useCallback(() => { ... }, [dep]);
```

```tsx
// FlatList over ScrollView+map for any list > 10 items
// Define renderItem with useCallback — never inline (creates a new fn on every render)
const renderItem = useCallback(({ item }) => <ItemCard item={item} />, []);

<FlatList
  data={items}
  keyExtractor={(item) => item.id}
  renderItem={renderItem}
  removeClippedSubviews
  initialNumToRender={10}
  maxToRenderPerBatch={10}
  windowSize={5}
/>
```

```tsx
// Images — always expo-image over Image
import { Image } from 'expo-image';
<Image source={{ uri }} style={styles.img} contentFit="cover" transition={200} />
```

---

## EAS Build Config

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
    "production": {}
  }
}
```

> `channel` on staging/production identifies the build environment. Required for EAS and analytics targeting.

---

## Global Container Styles

Container layout styles (spacing, flex, padding) are reusable across screens. Because they depend on `useSafeAreaInsets()` (a hook) and `theme` (runtime value), they live in a **hook** — not a plain `StyleSheet` object.

### Pattern — `useGlobalContainerStyles(theme)`

```ts
// lib/styles/global.container.style.ts
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from './theme.style';
import { NATIVE_SAFE_AREA_INSETS } from './variables.style';

export const useGlobalContainerStyles = (theme: Theme) => {
  const insets = useSafeAreaInsets();

  return StyleSheet.create({
    // Full-screen wrapper — accounts for status bar height
    wrapperFlexWithPaddingToHeader: {
      flex: 1,
      alignItems: 'center',
      paddingTop: NATIVE_SAFE_AREA_INSETS.getPaddingTop(insets),
      backgroundColor: theme.colors.background,
    },
    // Width-constrained scroll wrapper (used by KeyboardAvoidingComponent)
    wrapper: {
      width: NATIVE_SAFE_AREA_INSETS.width,  // number: windowWidth * 0.9
    },
    // Centered loading / empty states
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
    },
    // Logo placements
    largeImageLogo: {
      alignSelf: 'center',
    },
    smallImageLogo: {
      alignSelf: 'flex-start',
      marginLeft: '5%',
      top: -8,
    },
    // Inline text + link row
    textWithLinkContainer: {
      alignItems: 'center',
      marginTop: 20,
      flexDirection: 'row',
      justifyContent: 'center',
    },
    // Header rows
    headerContainer: {
      alignItems: 'flex-start',
      width: '100%',
    },
    headerContainerWithBackButton: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingTop: 8,
      paddingLeft: 50,
    },
    // Inner content of KeyboardAvoidingComponent — pushes CTA to bottom
    keyboardContentContainer: {
      flex: 1,
      justifyContent: 'space-between',
    },
  });
};
```

`variables.style.ts` is the single source for every layout constant, dimension, z-index, timing value, and cross-platform flag. **No numeric literals for these concerns anywhere else in the codebase.**

```ts
// lib/styles/variables.style.ts
import { Platform, Dimensions } from 'react-native';

const windowWidth = Dimensions.get('window').width;

// ─── Keyboard ────────────────────────────────────────────────────────────────
export const KEYBOARD_AVOIDING_VIEW = {
  behavior: Platform.OS === 'ios' ? 'padding' : 'height',
  keyboardVerticalOffset: 28,
  modalKeyboardVerticalOffset: 48,
} as const;

// ─── Safe area / content width ───────────────────────────────────────────────
export const NATIVE_SAFE_AREA_INSETS = {
  getPaddingTop: (insets: { top: number }) => insets.top,
  width: windowWidth * 0.9,   // use as a number, not '90%'
} as const;

// ─── Navigation ──────────────────────────────────────────────────────────────
const isPadWide = Platform.OS === 'ios' && Platform.isPad && windowWidth > 744;

export const NATIVE_TABS = {
  tabBar_height: 76,
  tabBar_borderRadius: 38,
  tabBar_bottom: 10,
  tabBar_circle_radius: 30,
  tabBar_default_icon_size: 24,
  spring_damping: 10,
  spring_stiffness: 90,
  spring_mass: 0.5,
  tab_bar_icon_height: isPadWide ? 0 : 19,
} as const;

export const NATIVE_BACK_BUTTON = { left: 10 } as const;
export const HEADER_BACK_PADDING_BOTTOM = { titleEmpty: 15, titleNotEmpty: 28 } as const;
export const NATIVE_HEADER_BACK = {
  left: -windowWidth * 0.05 + 10,
  headerHeight: 47,
} as const;

// ─── Logo sizes ──────────────────────────────────────────────────────────────
export const NATIVE_BIG_LOGO_SIZE = {
  height: 120,
  width: windowWidth * 0.44,
} as const;

export const NATIVE_SMALL_LOGO_SIZE = {
  ratio: 40 / 82,
  width: windowWidth * 0.22,
} as const;

// ─── Z-index scale ───────────────────────────────────────────────────────────
export const NATIVE_Z_INDEX = {
  view: 1,
  loading: 10,
  header: 15,
  tabs: 15,
  tabsCircle: 16,
  popups: 25,
  modals: 30,
  player: 35,
} as const;

// ─── Card aspect ratios ──────────────────────────────────────────────────────
export const CARD_ASPECT_RATIOS = {
  default: 16 / 9,
  insight: 16 / 9,
  live: 16 / 9,
  media: 16 / 9,
  home: 16 / 9,
  category: 16 / 9,
} as const;

// ─── Timing ──────────────────────────────────────────────────────────────────
export const SPLASH_SCREEN_DELAY = Platform.OS === 'ios' ? 1200 : 0;
export const AUTO_FULLSCREEN_DELAY = 500;

// ─── Gradients ───────────────────────────────────────────────────────────────
// Exception: gradient color arrays cannot be expressed as theme tokens — allowed here only
export const GRADIENTS = {
  colorsCategoryCard: ['rgba(255, 255, 255, 0)', '#0E1640'],
  colors: ['#72BE96', '#06A6DE', '#A67AB2'],
  colorsAlternate: ['#b429f9', '#26c5f3'],
  start: { x: 1, y: 0 },
  end: { x: 0, y: 0 },
  categoryCardGradientStyle: {
    position: 'absolute' as const,
    left: 0, right: 0, top: 130, bottom: -1,
    borderRadius: 8,
  },
} as const;

// ─── Feature-specific layout ─────────────────────────────────────────────────
export const PAD_CUSTOM_STYLES = {
  liveCardButtonMaxWidth: 200,
} as const;

export const NUMBER_OF_ITEMS_TO_SHOW_ON_HOME_SCREEN = 10;

export const PAYMENT_VERIFICATION = {
  maxAttempts: 2,
  intervalMs: 2000,
} as const;
```

### Usage in screens

```tsx
import { useTheme } from '@/lib/contexts/ThemeContext';
import { useGlobalContainerStyles } from '@/lib/styles/global.container.style';

export const SomeScreen: React.FC = () => {
  const { theme } = useTheme();
  const g = useGlobalContainerStyles(theme);

  return (
    <View style={g.wrapperFlexWithPaddingToHeader}>
      {/* screen content */}
    </View>
  );
};
```

### Rules
- `useGlobalContainerStyles` is a hook — only call it at the top level of a component
- Always pass `theme` from `useTheme()` — never import theme directly
- All colors inside the hook come from `theme.colors.*` — no hex/rgb
- All safe-area math goes through `NATIVE_SAFE_AREA_INSETS` — never call `useSafeAreaInsets()` in individual components to compute padding
- `NATIVE_SAFE_AREA_INSETS.width` is a `number` (px) — not a string percentage
- Add new reusable layout styles here — never duplicate layout patterns per-screen
- Every magic number (dimension, z-index, delay, aspect ratio, tab bar height) belongs in `variables.style.ts`
- `GRADIENTS` color arrays are the only hex exception outside `colors.style.ts` — gradient stops can't be expressed as theme tokens

---

## UI Primitives

Three custom primitives replace their React Native equivalents app-wide. **Never import `Text`, `TextInput`, or a plain `TouchableOpacity`/`Button` from React Native directly** — always use these.

### `Text` — `lib/ui/text.ui.tsx`

Wraps RN `Text`. Applies `theme.colors.text` by default, maps `textThemeName` to `GlobalTextStyles`, and allows a numeric `weight` prop to swap `fontFamily` from `Fonts.dmSans.*`.

```tsx
// lib/ui/text.ui.tsx
import { GlobalTextStyles } from '@/lib/styles/global.text.style';
import { Text as NativeText, StyleSheet, type TextProps } from 'react-native';
import { useTheme } from '@/lib/contexts/ThemeContext';
import { Fonts } from '@/lib/constants/fonts.constants';

type GlobalTextStyleName = keyof typeof GlobalTextStyles;
type FontWeight = '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900';

export type TextComponentProps = Omit<TextProps, 'style'> & {
  textThemeName?: GlobalTextStyleName;
  style?: TextProps['style'] | ((props: TextProps) => TextProps['style']);
  weight?: FontWeight;
} & React.PropsWithChildren;

export const Text: React.FC<TextComponentProps> = ({ textThemeName, style, weight, ...props }) => {
  const { theme } = useTheme();
  const preparedStyle = typeof style === 'function' ? style(props) : style;
  const namedStyle = textThemeName ? GlobalTextStyles[textThemeName] : styles.text;
  const fontFamily = weight ? weightToFont[weight] : undefined;

  return (
    <NativeText
      {...props}
      style={[
        { color: theme.colors.text },
        namedStyle,
        fontFamily && { fontFamily },
        preparedStyle,
      ]}
      ellipsizeMode="tail"
    >
      {props.children}
    </NativeText>
  );
};

const weightToFont: Record<FontWeight, string> = {
  '100': Fonts.dmSans.thin100,
  '200': Fonts.dmSans.extraLight200,
  '300': Fonts.dmSans.light300,
  '400': Fonts.dmSans.regular400,
  '500': Fonts.dmSans.medium500,
  '600': Fonts.dmSans.semiBold600,
  '700': Fonts.dmSans.bold700,
  '800': Fonts.dmSans.extraBold800,
  '900': Fonts.dmSans.black900,
};

const styles = StyleSheet.create({
  text: {
    fontSize: 14,
    fontFamily: Fonts.dmSans.regular400,
    includeFontPadding: false,
  },
});
```

**Usage:**
```tsx
<Text>Default body text</Text>
<Text textThemeName="h3Cormorant">Heading</Text>
<Text weight="600" style={{ marginTop: 8 }}>Semi-bold override</Text>
<Text textThemeName="bodyCormorant" style={{ color: theme.colors.textSecondary }}>Muted</Text>
```

---

### `Button` — `lib/ui/button.ui.tsx`

Supports four named styles (`primary` / `small` / `transparent` / `blueTransparent`), loading state, icon slots, and full theme integration.

```tsx
// lib/ui/button.ui.tsx
import {
  ActivityIndicator, Dimensions, type StyleProp, StyleSheet,
  type TextStyle, TouchableOpacity, type TouchableOpacityProps,
  View, type ViewStyle,
} from 'react-native';
import { Text } from './text.ui';
import { GlobalTextStyles } from '@/lib/styles/global.text.style';
import { useTheme } from '@/lib/contexts/ThemeContext';

type ButtonName = 'primary' | 'small' | 'transparent' | 'blueTransparent';

type ButtonProps = {
  onPress: () => void;
  text: string;
  isLoading?: boolean;
  textColor?: string;
  textThemeName?: keyof typeof GlobalTextStyles;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  buttonBackgroundColor?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  indicatorColor?: string;
  buttonStyle?: ButtonName;
  height?: number;
  width?: number;
  borderRadius?: number;
  borderOutlineColor?: string;
} & TouchableOpacityProps;

export const Button: React.FC<ButtonProps> = ({
  onPress, text,
  textThemeName = 'body1Roman',
  textColor,
  buttonBackgroundColor,
  style, textStyle,
  icon, iconPosition = 'left',
  isLoading, indicatorColor,
  buttonStyle,
  height = null, width = null,
  borderRadius = null, borderOutlineColor = null,
  ...props
}) => {
  const { theme } = useTheme();

  const customStyles =
    buttonStyle === 'small' ? styles.smallButton
    : buttonStyle === 'transparent' ? styles.transparentButton
    : buttonStyle === 'blueTransparent' ? [styles.blueTransparentButton, { borderColor: theme.colors.buttonBlueTransparentIconColor }]
    : {};

  const buttonStyles = {
    ...customStyles,
    ...(height ? { height } : {}),
    ...(width ? { width } : {}),
    ...(borderRadius ? { borderRadius } : {}),
  };

  const borderColor = borderOutlineColor
    ? borderOutlineColor
    : buttonStyle === 'blueTransparent'
      ? theme.colors.buttonBlueTransparentText
      : theme.colors.buttonBackground;

  const backgroundColor = buttonBackgroundColor
    ? buttonBackgroundColor
    : buttonStyle === 'transparent' || buttonStyle === 'blueTransparent'
      ? 'transparent'
      : theme.colors.buttonBackground;

  const hasIcon = icon && !isLoading;

  return (
    <TouchableOpacity onPress={onPress} {...props}>
      <View
        style={[
          { backgroundColor, borderColor },
          styles.button,
          buttonStyles,
          { opacity: props.disabled ? 0.5 : 1 },
          style,
        ]}
      >
        {iconPosition === 'left' && hasIcon && icon}
        {isLoading ? (
          <ActivityIndicator size="small" color={indicatorColor ?? theme.colors.buttonPrimaryText} />
        ) : (
          <Text
            textThemeName={textThemeName as keyof typeof GlobalTextStyles}
            style={[
              {
                color: textColor
                  ? textColor
                  : buttonStyle === 'transparent' ? theme.colors.buttonTransparentText
                  : buttonStyle === 'blueTransparent' ? theme.colors.buttonBlueTransparentText
                  : theme.colors.buttonPrimaryText,
                maxWidth: hasIcon ? '75%' : '90%',
              },
              textStyle,
            ]}
            ellipsizeMode="tail"
            numberOfLines={1}
          >
            {text}
          </Text>
        )}
        {iconPosition === 'right' && hasIcon && icon}
      </View>
    </TouchableOpacity>
  );
};

const windowWidth = Dimensions.get('window').width;
const defaultButtonWidth = windowWidth * 0.4267;

const styles = StyleSheet.create({
  button: {
    height: 56,
    width: defaultButtonWidth,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
  },
  smallButton: { height: 32, borderRadius: 6 },
  transparentButton: { backgroundColor: 'transparent' },
  blueTransparentButton: { backgroundColor: 'transparent' },
});
```

**Usage:**
```tsx
<Button text="Sign in" onPress={handleSubmit} />
<Button text="Cancel" buttonStyle="transparent" onPress={goBack} />
<Button text="Loading..." isLoading={true} indicatorColor={theme.colors.buttonPrimaryText} />
<Button text="Icon left" icon={<Icon />} iconPosition="left" onPress={fn} />
```

---

### `Input` — `lib/ui/input.ui.tsx`

Labelled text input with optional password eye toggle, error and supporting text, full theme wiring.

```tsx
// lib/ui/input.ui.tsx
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, TextInput, type TextInputProps, TouchableOpacity, View } from 'react-native';
import { Text } from './text.ui';
import { GlobalTextStyles } from '@/lib/styles/global.text.style';
import { useTheme } from '@/lib/contexts/ThemeContext';

type InputProps = {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (text: string) => void;
  required?: boolean;
  supportingText?: string;
  error?: string;
  enableEye?: boolean;
  height?: number;
  backgroundColor?: string;
  borderOutlineColor?: string;
  maxLength?: number;
} & TextInputProps;

export const Input: React.FC<InputProps> = ({
  label, placeholder, value, onChangeText,
  required = false,
  supportingText = '',
  error = '',
  enableEye = false,
  height = 56,
  backgroundColor = 'transparent',
  borderOutlineColor = null,
  maxLength = 60,
  ...props
}) => {
  const [eyeHidden, setEyeHidden] = useState(true);
  const { theme } = useTheme();
  const eyeTop = label.length > 0 ? 20 + height / 2 - 15 : height / 2 - 10 - 15;

  return (
    <View style={styles.container}>
      {label && (
        <Text textThemeName="bodyBold">
          {label}
          {required && <Text textThemeName="bodyBold">*</Text>}
        </Text>
      )}
      <TextInput
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        style={[
          { color: theme.colors.inputText, borderColor: borderOutlineColor ?? theme.colors.inputBorder },
          GlobalTextStyles.body1Light,
          styles.input,
          { paddingRight: enableEye ? 40 : 16, height, backgroundColor },
        ]}
        placeholderTextColor={theme.colors.inputPlaceholder}
        selectionColor={theme.colors.inputText}
        cursorColor={theme.colors.inputText}
        secureTextEntry={enableEye && eyeHidden}
        maxLength={maxLength}
        multiline={false}
        numberOfLines={1}
        {...props}
      />
      {enableEye && (
        <TouchableOpacity
          onPress={() => setEyeHidden((v) => !v)}
          style={[styles.eyeIcon, { top: eyeTop, right: 5 }]}
        >
          <Ionicons name={eyeHidden ? 'eye-off' : 'eye'} size={20} color={theme.colors.inputBorder} />
        </TouchableOpacity>
      )}
      {supportingText && (
        <Text textThemeName="bodyLight" style={{ color: theme.colors.inputText }}>
          {supportingText}
        </Text>
      )}
      {error && (
        <Text textThemeName="bodyLight" style={{ color: theme.colors.error }}>
          {error}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', gap: 10, paddingBottom: 15 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    height: 56,
    paddingLeft: 16,
    paddingVertical: 16,
    includeFontPadding: false,
  },
  eyeIcon: {
    position: 'absolute',
    height: 50,
    width: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
```

**Usage:**
```tsx
<Input
  label="Email"
  placeholder="Enter email"
  value={email}
  onChangeText={setEmail}
  keyboardType="email-address"
  autoCapitalize="none"
  required
/>
<Input
  label="Password"
  placeholder="Password"
  value={password}
  onChangeText={setPassword}
  enableEye
  error={errors.password?.message}
/>
```

---

### Rules
- **Never** use `<Text>` from `react-native` — always use the custom `Text` from `@/lib/ui/text.ui`
- **Never** use `<TextInput>` from `react-native` — always use `<Input>` from `@/lib/ui/input.ui`
- **Never** create ad-hoc styled buttons — always use `<Button>` from `@/lib/ui/button.ui`
- `textThemeName` must reference a key in `GlobalTextStyles` — no inline `fontSize`/`fontFamily` on `<Text>`
- Colors always come from `theme.colors.*` — never pass raw hex strings to `textColor`, `buttonBackgroundColor`, etc.
- Form fields always use `<Input>` wired via `Controller` from `react-hook-form` — never uncontrolled

---

## App Initialization Sequence

Every app has a strict boot order. Violating it causes blank screens, crashes, or stale state.

```
1. SplashScreen.preventAutoHideAsync()   ← called at module scope, before anything renders
2. [Fonts already embedded]              ← loaded at BUILD TIME via expo-font plugin, no wait needed
3. Hydrate Zustand persisted stores      ← auth token must be available before routing
4. Determine auth state                  ← token present? → Main. absent? → Auth
5. SplashScreen.hideAsync()             ← only after all above is ready
6. Render root navigator                 ← now safe to navigate
```

```tsx
// app/_layout.tsx
import * as SplashScreen from 'expo-splash-screen';
import { useAuthStore } from '@/lib/application/store/authStore';

SplashScreen.preventAutoHideAsync(); // ← module scope, not inside component

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function boot() {
      // Fonts are embedded at BUILD TIME via the expo-font plugin in app.json.
      // No Font.loadAsync call needed — fonts are available immediately on launch.

      // Wait for Zustand persisted stores to rehydrate from SecureStore/AsyncStorage
      await new Promise<void>((resolve) => {
        const unsub = useAuthStore.persist.onFinishHydration(resolve);
        if (useAuthStore.persist.hasHydrated()) { unsub(); resolve(); }
      });
      // Any other async init (Sentry, feature flags, etc.)
    }
    boot().finally(() => {
      setReady(true);
      SplashScreen.hideAsync();
    });
  }, []);

  if (!ready) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
```

---

## Font Architecture

> **Only follow this section if the user answered "yes" to Q3 (custom fonts).** If they said no, skip this entire section.

Fonts are embedded at **build time** — not loaded at runtime. This means zero font-flash, no `Font.loadAsync`, and no splash-screen delay waiting for fonts.

### Step 1 — Install expo-font
```bash
bunx expo install expo-font
```

### Step 2 — Name font files by PostScript name
Font files **must** be named exactly as their PostScript name.
Find it: install the font in **Font Book (macOS)** → select font → `ⓘ` → **PostScript name** field.

```
assets/fonts/
├── DMSans-Black.ttf
├── DMSans-Bold.ttf
├── DMSans-ExtraBold.ttf
├── DMSans-SemiBold.ttf
├── DMSans-Medium.ttf
├── DMSans-Regular.ttf
├── DMSans-Light.ttf
├── DMSans-ExtraLight.ttf
├── DMSans-Thin.ttf
├── CormorantGaramond-Bold.ttf
├── CormorantGaramond-SemiBold.ttf
├── CormorantGaramond-Medium.ttf
├── CormorantGaramond-Regular.ttf
└── CormorantGaramond-Light.ttf
```

### Step 3 — Register fonts in app.json plugin (build-time embedding)
```json
{
  "expo": {
    "plugins": [
      [
        "expo-font",
        {
          "fonts": [
            "./assets/fonts/DMSans-Black.ttf",
            "./assets/fonts/DMSans-Bold.ttf",
            "./assets/fonts/DMSans-ExtraBold.ttf",
            "./assets/fonts/DMSans-SemiBold.ttf",
            "./assets/fonts/DMSans-Medium.ttf",
            "./assets/fonts/DMSans-Regular.ttf",
            "./assets/fonts/DMSans-Light.ttf",
            "./assets/fonts/DMSans-ExtraLight.ttf",
            "./assets/fonts/DMSans-Thin.ttf",
            "./assets/fonts/CormorantGaramond-Bold.ttf",
            "./assets/fonts/CormorantGaramond-SemiBold.ttf",
            "./assets/fonts/CormorantGaramond-Medium.ttf",
            "./assets/fonts/CormorantGaramond-Regular.ttf",
            "./assets/fonts/CormorantGaramond-Light.ttf"
          ]
        }
      ]
    ]
  }
}
```

> After changing this, run a new EAS build (or `npx expo prebuild`) — fonts embedded at build time won't appear with Expo Go, only in dev builds and production builds.

### Step 3.5 — Confirm fonts exist in assets BEFORE creating constants

**Before writing `fonts.constants.ts`, always check what fonts are actually in `assets/fonts/`.**

Ask the user:
> "Please make sure your font files are already placed in `assets/fonts/`. Once they're there, I'll read the filenames and build the constants from them."

Then read the directory listing of `assets/fonts/` and derive the constant names directly from the filenames. **Never assume font names** — always source them from what's actually in `assets/fonts/`.

Example: if the directory contains `SpaceGrotesk-Bold.ttf`, `SpaceGrotesk-Regular.ttf`, the constants become:
```ts
spaceGrotesk: {
  bold700: 'SpaceGrotesk-Bold',
  regular400: 'SpaceGrotesk-Regular',
}
```

The DMSans + CormorantGaramond examples below are illustrative — **use whatever fonts are actually in the project**.

### Step 4 — Create fonts constants file
```ts
// lib/constants/fonts.constants.ts  (or shared/constants/fonts.constants.ts)
export const Fonts = {
  dmSans: {
    black900:      'DMSans-Black',
    extraBold800:  'DMSans-ExtraBold',
    bold700:       'DMSans-Bold',
    semiBold600:   'DMSans-SemiBold',
    medium500:     'DMSans-Medium',
    regular400:    'DMSans-Regular',
    light300:      'DMSans-Light',
    extraLight200: 'DMSans-ExtraLight',
    thin100:       'DMSans-Thin',
  },
  cormorantGaramond: {
    bold700:    'CormorantGaramond-Bold',
    semiBold600:'CormorantGaramond-SemiBold',
    medium500:  'CormorantGaramond-Medium',
    regular400: 'CormorantGaramond-Regular',
    light300:   'CormorantGaramond-Light',
  },
} as const;
```

### Step 5 — Global text style scale
Define the full type scale once in a dedicated file. Every entry uses `Fonts.*` and sets `includeFontPadding: false`.

```ts
// lib/styles/global.text.style.ts
import { StyleSheet } from 'react-native';
import { Fonts } from '@/lib/constants/fonts.constants';

export const GlobalTextStyles = StyleSheet.create({
  h1Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 48,
    lineHeight: 67,
    includeFontPadding: false,
  },
  h2Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 40,
    lineHeight: 48,
    includeFontPadding: false,
  },
  h3Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 33,
    lineHeight: 40,
    includeFontPadding: false,
  },
  h4Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 28,
    lineHeight: 34,
    includeFontPadding: false,
  },
  h5Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 24,
    lineHeight: 30,
    includeFontPadding: false,
  },
  title1Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 20,
    lineHeight: 28,
    includeFontPadding: false,
  },
  title2Cormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 16,
    lineHeight: 23,
    includeFontPadding: false,
  },
  bodyCormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
  captionCormorant: {
    fontFamily: Fonts.cormorantGaramond.bold700,
    fontSize: 11,
    lineHeight: 16,
    includeFontPadding: false,
  },
});
```

**Usage in components** — spread a global style, layer colors on top:
```tsx
import { GlobalTextStyles } from '@/lib/styles/global.text.style';
import { useTheme } from '@/lib/contexts/ThemeContext';

const { theme } = useTheme();

<Text style={[GlobalTextStyles.h3Cormorant, { color: theme.colors.textPrimary }]}>
  Hello
</Text>
```

### Rules
- **Never** call `Font.loadAsync` — fonts are already embedded at build time
- **Never** hardcode font family strings — always use `Fonts.*` constants
- **Never** define ad-hoc `fontFamily`/`fontSize` in per-component `StyleSheet.create` — use `GlobalTextStyles` entries
- `includeFontPadding: false` on every text style entry (eliminates Android vertical padding)
- PostScript name = filename = constant value — all three must match exactly
- Add new fonts to `app.json` plugin **and** `fonts.constants.ts` together
- Add new type scale entries to `global.text.style.ts` — not inline in components

---

## Theme / Color Architecture

### Rule — No hex or rgb values anywhere except `colors.style.ts`, `app.json`, and `GRADIENTS` in `variables.style.ts`
Every color used in the app must be traced back to `Colors.*`. No component, style, or hook may contain a raw hex/rgb string. The sole exception is `GRADIENTS` in `variables.style.ts` — gradient stop arrays cannot be expressed as theme tokens.

---

### Step 1 — Raw color palette
```ts
// lib/styles/colors.style.ts  (or shared/styles/colors.style.ts)
// Only file (besides app.json) allowed to contain hex values.
export const Colors = {
  primary50: '#F9F6EF',  primary100: '#EDE2CF', primary200: '#E4D4B7',
  primary300: '#D8C196', primary400: '#D1B582', primary500: '#C5A263',
  primary600: '#B3935A', primary700: '#8C7346', primary800: '#6C5936',
  primary900: '#53442A',

  secondary50: '#F8F7FC',  secondary100: '#E9E6F5', secondary200: '#DEDAF0',
  secondary300: '#CFC9EA', secondary400: '#C6BEE5', secondary500: '#B8AEDF',
  secondary600: '#A79ECB', secondary700: '#837C9E', secondary800: '#65607B',
  secondary900: '#4D495E',

  highlight50: '#FFF7EB',  highlight100: '#FDE6C2', highlight200: '#FDD9A4',
  highlight300: '#FCC87A', highlight400: '#FBBD61', highlight500: '#FAAD39',
  highlight600: '#E49D34', highlight700: '#B27B28', highlight800: '#8A5F1F',
  highlight900: '#694918',

  grey50: '#ECEBEB', grey100: '#C3C2C0', grey200: '#A6A4A2', grey300: '#7D7B78',
  grey400: '#64615D', grey500: '#3D3A35', grey600: '#383530', grey700: '#2B2926',
  grey800: '#22201D', grey900: '#1A1816',

  success50: '#EDF8F1',  success100: '#C8EBD5', success200: '#ADE1C0',
  success300: '#87D3A4', success400: '#70CA92', success500: '#4CBD77',
  success600: '#45AC6C', success700: '#368654', success800: '#2A6841',
  success900: '#204F32',

  error50: '#FCEDE9',  error100: '#F4C6BA', error200: '#EFAB99',
  error300: '#E8846B', error400: '#E46D4E', error500: '#DD4822',
  error600: '#C9421F', error700: '#9D3318', error800: '#7A2813',
  error900: '#5D1E0E',

  dark50: '#E8E8E8',  dark100: '#B8B8B8', dark200: '#969696', dark300: '#666666',
  dark400: '#484848', dark500: '#1A1A1A', dark600: '#181818', dark700: '#121212',
  dark800: '#0E0E0E', dark900: '#0B0B0B',

  white: '#FFFFFF',
  black: '#000000',
} as const;
```

---

### Step 2 — Semantic theme tokens (light + dark)
```ts
// lib/styles/theme.style.ts
import { Colors } from './colors.style';

export interface Theme {
  colors: {
    background:       string;
    authBackground:   string;
    surface:          string;
    surfaceSecondary: string;
    text:             string;
    textSecondary:    string;
    primary:          string;
    border:           string;
    error:            string;
    success:          string;
    // Add more semantic tokens as needed
  };
}

export const lightTheme: Theme = {
  colors: {
    background:       Colors.white,
    authBackground:   Colors.primary50,
    surface:          Colors.white,
    surfaceSecondary: Colors.grey50,
    text:             Colors.dark500,
    textSecondary:    Colors.grey500,
    primary:          Colors.primary500,
    border:           Colors.grey100,
    error:            Colors.error500,
    success:          Colors.success500,
  },
};

export const darkTheme: Theme = {
  colors: {
    background:       Colors.dark800,
    authBackground:   Colors.dark700,
    surface:          Colors.dark700,
    surfaceSecondary: Colors.dark600,
    text:             Colors.white,
    textSecondary:    Colors.grey300,
    primary:          Colors.primary400,
    border:           Colors.dark400,
    error:            Colors.error400,
    success:          Colors.success400,
  },
};
```

---

### Step 3 — Theme context + hook
```tsx
// lib/application/context/ThemeContext.tsx
import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { Theme } from '../styles/theme.style';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: Theme;
  themeMode: ThemeMode;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => void;
}

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Reads userInterfaceStyle from app.json to determine default mode
export const getInitialThemeMode = (): ThemeMode => {
  let style = Platform.OS === 'ios'
    ? Constants.expoConfig?.ios?.userInterfaceStyle
    : Constants.expoConfig?.android?.userInterfaceStyle;
  if (!style) style = Constants.expoConfig?.userInterfaceStyle;
  return style === 'automatic' ? 'system' : (style as ThemeMode) ?? 'system';
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
```

---

### Step 4 — Theme provider
```tsx
// lib/application/providers/theme.provider.tsx
import React, { ReactNode, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { ThemeContext, ThemeMode, getInitialThemeMode } from '../context/ThemeContext';
import { darkTheme, lightTheme } from '@/lib/presentation/styles/theme.style';

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => getInitialThemeMode());

  const isDark = useMemo(() => {
    if (themeMode === 'system') return systemColorScheme === 'dark';
    return themeMode === 'dark';
  }, [themeMode, systemColorScheme]);

  const theme = useMemo(() => (isDark ? darkTheme : lightTheme), [isDark]);

  return (
    <ThemeContext.Provider value={{ theme, themeMode, isDark, setThemeMode }}>
      {children}
    </ThemeContext.Provider>
  );
};
```

---

### Step 5 — Centralized providers
```tsx
// lib/application/providers/index.tsx
import React, { ReactNode } from 'react';
import { ThemeProvider } from './theme.provider';
import { OnlineManagerProvider } from './online-manager.provider';
import { FlashMessageWrapper } from '@/lib/presentation/wrappers/flash-message.wrapper';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useInAppUpdates } from '../hooks/use-store-updates';

export const Providers: React.FC<{ children: ReactNode }> = ({ children }) => {
  useInAppUpdates();
  return (
    <ThemeProvider>
      <OnlineManagerProvider>
        <KeyboardProvider>
          {children}
        </KeyboardProvider>
        <FlashMessageWrapper />
      </OnlineManagerProvider>
    </ThemeProvider>
  );
};
```

> Add all future providers here — never directly to `_layout.tsx`. `FlashMessageWrapper` sits as a sibling to `KeyboardProvider` (not a child) so it renders above the keyboard layer. `KeyboardProvider` must wrap all screen content.

---

### Step 6 — Wrap root layout
```tsx
// app/_layout.tsx
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Providers } from '@/lib/providers';                 // Default/Modular
// import { Providers } from '@/lib/application/providers'; // Layered

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Providers>
          <Stack screenOptions={{ headerShown: false }} />
        </Providers>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
```

---

### Usage in components
```tsx
import { useTheme } from '@/lib/contexts/ThemeContext';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/lib/ui/text.ui';

export function Card() {
  const { theme } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
      <Text textThemeName="bodyCormorant">Hello</Text>
    </View>
  );
}

// Static parts of styles (no color) can still use StyleSheet.create
const styles = StyleSheet.create({
  card: { borderRadius: 12, padding: 16 },
});
```

### Color rules summary
| Location | Hex values? |
|----------|-------------|
| `colors.style.ts` | ✅ Only here |
| `app.json` | ✅ splash/icon backgroundColor only |
| `theme.style.ts` | ❌ Import from `Colors.*` |
| Components / styles | ❌ Use `theme.colors.*` via `useTheme()` |
| Inline styles | ❌ Never |

---

## Observability / Crash Reporting

```bash
bunx expo install @sentry/react-native
```

```ts
// app/_layout.tsx — initialize Sentry before anything else
import * as Sentry from '@sentry/react-native';
import { ENV } from '@/lib/constants/env';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment: ENV.ENVIRONMENT,
  enabled: ENV.IS_PRODUCTION,
  tracesSampleRate: 0.2,       // 20% of transactions for performance tracing
  attachStacktrace: true,
});
```

```ts
// shared/services/logger.ts — centralized logging facade
import * as Sentry from '@sentry/react-native';
import { ENV } from '@/lib/constants/env';

export const logger = {
  error(error: unknown, context?: Record<string, unknown>) {
    if (ENV.IS_DEV) {
      console.error('[Error]', error, context);
      return;
    }
    Sentry.captureException(error, { extra: context });
  },

  warn(message: string, context?: Record<string, unknown>) {
    if (ENV.IS_DEV) console.warn('[Warn]', message, context);
    else Sentry.captureMessage(message, { level: 'warning', extra: context });
  },

  info(message: string) {
    if (ENV.IS_DEV) console.info('[Info]', message);
  },

  setUser(user: { id: string; email?: string } | null) {
    Sentry.setUser(user);
  },

  addBreadcrumb(message: string, data?: Record<string, unknown>) {
    Sentry.addBreadcrumb({ message, data, level: 'info' });
  },
};
```

```ts
// Use logger everywhere — never console.log/error directly in production code
import { logger } from '@/shared/services/logger';

try {
  await someOperation();
} catch (err) {
  logger.error(err, { screen: 'CheckoutScreen', action: 'submitOrder' });
  showMessage({ message: 'Order failed. Try again.', type: 'danger' });
}
```

---

## Background / Foreground App State

```ts
// shared/hooks/useAppState.ts
import { AppState, AppStateStatus } from 'react-native';
import { useEffect, useRef } from 'react';

export function useAppState(
  onForeground?: () => void,
  onBackground?: () => void,
) {
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const prev = appState.current;
      appState.current = next;

      if (prev.match(/inactive|background/) && next === 'active') {
        onForeground?.();
      } else if (prev === 'active' && next.match(/inactive|background/)) {
        onBackground?.();
      }
    });
    return () => sub.remove();
  }, [onForeground, onBackground]);
}
```

```tsx
// Common usage: sync trigger on foreground (in-app update check runs via useInAppUpdates in Providers)
export function useAppLifecycle() {
  const { isOnline } = useOnline();

  useAppState(
    () => {
      // App came to foreground
      if (isOnline) syncQueueService.flush(processOperation);
    },
    () => {
      // App went to background — persist any in-memory state if needed
    },
  );
}
```

---

## In-App Updates

Uses `expo-in-app-updates` to trigger native store update flows (Google Play In-App Updates on Android, App Store version prompt on iOS). The hook runs once on mount and lives in `Providers` — no screen-level wiring needed.

```ts
// lib/application/hooks/use-store-updates.ts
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
          'A new version of the app is available with many improvements and bug fixes. Would you like to update now?',
          [
            {
              text: 'Update',
              isPreferred: true,
              onPress: async () => {
                try {
                  await ExpoInAppUpdates.startUpdate();
                } catch (err) {
                  console.error('Failed to start update:', err);
                }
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

Called at the top of `Providers` (not inside JSX) so it runs once when the app mounts:
```tsx
export const Providers: React.FC<{ children: ReactNode }> = ({ children }) => {
  useInAppUpdates();  // ← runs on mount, no UI output
  return ( ... );
};
```

### EAS / app store configuration

```json
// eas.json — add appId for each platform so expo-in-app-updates can query stores
{
  "build": {
    "production": {
      "env": {
        "EXPO_PUBLIC_ENV": "production"
      }
    }
  }
}
```

```json
// app.json — iOS App Store ID required for version check on iOS
{
  "expo": {
    "ios": {
      "appStoreUrl": "https://apps.apple.com/app/idYOUR_APP_ID"
    }
  }
}
```

> Android uses the Play Store package name automatically. iOS needs the `appStoreUrl` to query the current App Store version.

### Rules
- **Never** import `expo-updates` or use `Updates.checkForUpdateAsync()` — use `expo-in-app-updates`
- `useInAppUpdates` is called in `Providers`, not in individual screens
- Skips in `__DEV__` and on `web` — only active in production/staging native builds
- `expo-in-app-updates` is a feature-based install — add only when ready to submit to stores

---

## Testing Architecture

> See [references/testing-observability.md](references/testing-observability.md) for full patterns.

| Layer | Tool | What |
|-------|------|------|
| Unit | Jest | Pure functions, validators, utils, store actions |
| Component | React Native Testing Library | Rendering, interactions, accessibility |
| Hook | `@testing-library/react-hooks` | Custom hooks in isolation |
| Integration | Jest + MSW | Feature flows with mocked network |
| E2E | Maestro | Critical user journeys on real device/emulator |

```ts
// jest.config.js
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterFramework: ['@testing-library/jest-native/extend-expect'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
};
```

```ts
// Test a store action
import { act, renderHook } from '@testing-library/react-hooks';
import { useTasksStore } from '@/lib/application/store/tasksStore';

beforeEach(() => useTasksStore.setState({ tasks: [], isLoading: false, error: null }));

it('addTask optimistically prepends to list', async () => {
  const { result } = renderHook(() => useTasksStore());
  await act(async () => result.current.addTask({ title: 'Buy milk' }));
  expect(result.current.tasks[0].title).toBe('Buy milk');
});
```

---

## Architecture Checklist

```
Before starting:
- [ ] Asked about project idea — created PROJECT_IDEA.md
- [ ] Asked about icon library (HugeIcons / specific / decentralized)
- [ ] Asked about folder structure (Layered / Default / Modular)
- [ ] Created project with: npx create-expo-app@latest AppName --template bare
- [ ] Asked if monorepo — if yes, provided root workspace config code blocks to user
- [ ] Deleted package-lock.json and ran bun install
- [ ] package.json scripts block set (start, android, ios, type-check, open-xcode, etc.)
- [ ] Installed all "Always Install" packages via bun add

Structure:
- [ ] Folder structure matches chosen pattern and is maintained consistently
- [ ] Module/feature boundaries respected (no cross-imports in Modular)
- [ ] app/ files are navigation-only — each route file is just an import + re-export of a screen from lib/
- [ ] All screen content (UI, logic) lives in lib/ (or modules/) — never in app/
- [ ] Screens are thin — only compose and connect to state
- [ ] Public APIs defined via index.ts barrel files

Data:
- [ ] API calls go through centralized apiClient (token injection, error handling)
- [ ] Auth tokens persisted via expo-secure-store (Keychain/Keystore) — never AsyncStorage
- [ ] Non-sensitive state persisted via AsyncStorage where needed
- [ ] Zod validation at all API response boundaries
- [ ] Forms use react-hook-form + zodResolver

Fonts & Typography:
- [ ] Confirmed font files exist in assets/fonts/ BEFORE writing fonts.constants.ts
- [ ] Font names sourced from actual filenames in assets/fonts/ (not assumed)
- [ ] expo-font plugin in app.json with all font file paths
- [ ] Font files named by PostScript name (Font Book → ⓘ → PostScript name)
- [ ] fonts.constants.ts created with weight-named entries (e.g. bold700, regular400)
- [ ] No Font.loadAsync anywhere — fonts embedded at build time
- [ ] global.text.style.ts created with full type scale (h1–h5, title, body, caption)
- [ ] Every GlobalTextStyles entry has includeFontPadding: false
- [ ] No ad-hoc fontFamily/fontSize in per-component StyleSheet — use GlobalTextStyles

Theme & Colors:
- [ ] No hex/rgb values anywhere except colors.style.ts and app.json
- [ ] theme.style.ts defines lightTheme and darkTheme using Colors.* only
- [ ] ThemeProvider wraps app via centralized Providers component
- [ ] All components consume colors via useTheme() → theme.colors.*
- [ ] New providers added to lib/providers/index.tsx, not _layout.tsx
- [ ] OnlineManagerProvider in Providers — single NetInfo subscription app-wide
- [ ] useOnline() used everywhere — not direct NetInfo.addEventListener calls in components
- [ ] FlashMessageWrapper in Providers (uses useSafeAreaInsets for statusBarHeight)
- [ ] No raw <FlashMessage> in _layout.tsx — always via Providers
- [ ] KeyboardProvider in Providers wrapping children
- [ ] KeyboardAvoidingComponent used on all form screens — never RN KeyboardAvoidingView
- [ ] KEYBOARD_AVOIDING_VIEW.keyboardVerticalOffset defined in variables.style.ts
- [ ] useGlobalContainerStyles(theme) used for all reusable layout — no per-screen duplicates
- [ ] NATIVE_SAFE_AREA_INSETS.getPaddingTop used for status-bar padding — no raw insets.top in components
- [ ] NATIVE_SAFE_AREA_INSETS.width used for content width — no hardcoded '90%' or similar in components

Quality:
- [ ] All navigation params typed
- [ ] TypeScript strict mode on
- [ ] Error boundaries wrapping all screens
- [ ] Flash messages for non-blocking user feedback
- [ ] Selectors used — not whole-store subscriptions
- [ ] FlatList used for any list that can grow
- [ ] expo-image used instead of RN Image
- [ ] Custom Text used everywhere — no RN Text imports in components
- [ ] Custom Input used for all form fields — no RN TextInput in components
- [ ] Custom Button used for all CTAs — no raw TouchableOpacity+Text combos
- [ ] textThemeName used on Text — no inline fontSize/fontFamily props

Config:
- [ ] .env files set up with EXPO_PUBLIC_ prefix
- [ ] eas.json configured for development/staging/production
- [ ] SVG transformer configured in metro.config.js
- [ ] expo-splash-screen and expo-system-ui configured in app.json
```

---

## Additional References

- Performance, threads, Hermes, FlatList tuning, profiling: [references/accessibility-performance.md](references/accessibility-performance.md)
- Zustand patterns, async state, forms, storage, offline sync, Zod: [references/state-data-patterns.md](references/state-data-patterns.md)
- Bootstrapping, app.json, EAS config, env vars, Metro, in-app updates, CI/CD: [references/project-setup-patterns.md](references/project-setup-patterns.md)
- Testing (Jest/RNTL/MSW/Maestro) + Sentry observability: [references/testing-observability.md](references/testing-observability.md)
- For UI/UX component patterns, see the `react-native-ui-ux` skill
