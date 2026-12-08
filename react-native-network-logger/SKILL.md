---
name: react-native-network-logger
description: Dev-only in-app network logging for a production booking Expo app. Documents the integration of the `react-native-network-logger` package (^2.0.1) — global fetch/XHR capture started once via `startNetworkLogging()` in the root `_layout`, plus a dev-gated `FloatingLogButton` (a FAB that opens the library's `<NetworkLogger/>` viewer inside a slide-up modal). Everything else (log store, entry shape, list/detail UI, search/share, capping) is provided by the package. Covers the exact wiring, the two independent `ENV.IS_DEVELOPMENT` gates, conventions, a from-scratch setup checklist, and privacy gotchas. Use when adding/adjusting in-app network logging, changing the debug button, filtering hosts, or reproducing this setup in another Expo app.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, network-logger, debugging, dev-tools, floating-button, fetch, xhr]
---

# React Native Network Logger (booking app)

> Pulled from and designed to stay consistent with a production booking app at
> `apps/mobile`. All code below is quoted verbatim from the codebase. Keep this
> skill and the implementation in sync.

---

## 0. Framing — this is an INTEGRATION, not a custom logger

The app has **no** hand-rolled network logger. There is **no** custom zustand log
store, **no** custom fetch interceptor / oRPC link / middleware, **no** custom
`TNetworkLog` type, and **no** custom log-viewer screen. All of the capture, storage
(in-memory ring buffer), entry shape, list/detail UI, search, and share functionality
comes from the third-party package **`react-native-network-logger`**.

The app's own code is a **thin wrapper** with exactly two moving parts:

1. **Start capture** — call `startNetworkLogging()` once at root module scope, dev-gated.
2. **View logs** — a dev-only `FloatingLogButton` (FAB) that opens the library's
   `<NetworkLogger />` component inside a modal.

That's it. Do not over-engineer — don't add a store/interceptor/type unless you're
deliberately replacing the package.

---

## 1. The package

`apps/mobile/package.json`:

```json
"react-native-network-logger": "^2.0.1",
```

How it captures: `startNetworkLogging()` **monkey-patches the global
`XMLHttpRequest` / fetch layer**, so it transparently records **all** network traffic
in the app — the app's own `lib/orpc/client.ts` fetch wrapper, Supabase, Stripe, image
loads, everything. It is **not** tied to oRPC or any specific client. Request start,
success, error, and timing are all handled inside the package.

> Note: despite the `lib/orpc/` naming, that module is a hand-written `fetch` wrapper,
> not the oRPC library — and it contains **no** logging code. Logging is entirely the
> global monkey-patch below.

---

## 2. Start capture — `app/_layout.tsx`

At the **top of the root layout module** (module scope, not inside a component):

```tsx
import { startNetworkLogging } from 'react-native-network-logger';
import { ENV } from '~/lib/constants/env.const';

// ...

if (ENV.IS_DEVELOPMENT) {
	startNetworkLogging({
		ignoredHosts: ['clients3.google.com', 'clients1.google.com'],
	});
}
```

- Runs **once at module load**, before any screen mounts — this matters: interception
  must be installed before requests fire, so it can't live in a `useEffect`.
- **Dev-gated** via `ENV.IS_DEVELOPMENT` (see §6) — capture never starts in
  preview/production.
- `ignoredHosts` filters out Google connectivity-check noise
  (`clients3.google.com`, `clients1.google.com`). Add hosts here to suppress other noisy
  endpoints.

---

## 3. The FloatingLogButton

`apps/mobile/lib/debug/floating-log-button.ui.tsx` (full component):

```tsx
import { Cancel01Icon, Globe02Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import React, { useState } from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import NetworkLogger from 'react-native-network-logger';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '~/lib/contexts';
import { Colors } from '~/lib/styles/colors.style';
import { Z_INDEX } from '~/lib/styles/variables.style';
import { Text } from '~/lib/ui/text.ui';

export const FloatingLogButton: React.FC = () => {
	const [visible, setVisible] = useState(false);
	const { theme, isDark } = useTheme();
	const insets = useSafeAreaInsets();

	return (
		<>
			<TouchableOpacity
				style={[styles.fab, { bottom: insets.bottom + 90 }]}
				onPress={() => setVisible(true)}
				activeOpacity={0.8}
			>
				<HugeiconsIcon icon={Globe02Icon} size={20} color={Colors.white} />
			</TouchableOpacity>

			<Modal
				visible={visible}
				animationType="slide"
				onRequestClose={() => setVisible(false)}
				statusBarTranslucent
			>
				<View
					style={[
						styles.modalContainer,
						{
							backgroundColor: theme.colors.background,
							paddingTop: insets.top,
						},
					]}
				>
					<View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
						<Text textThemeName="h4Cormorant" style={{ color: theme.colors.textDark }}>
							Network Logs
						</Text>
						<TouchableOpacity onPress={() => setVisible(false)} hitSlop={12} activeOpacity={0.7}>
							<HugeiconsIcon icon={Cancel01Icon} size={20} color={theme.colors.textDark} />
						</TouchableOpacity>
					</View>

					<NetworkLogger theme={isDark ? 'dark' : 'light'} sort="desc" />
				</View>
			</Modal>
		</>
	);
};

const styles = StyleSheet.create({
	fab: {
		position: 'absolute',
		right: 20,
		width: 44,
		height: 44,
		borderRadius: 22,
		backgroundColor: Colors.primary500,
		alignItems: 'center',
		justifyContent: 'center',
		zIndex: Z_INDEX.modal,
		shadowColor: Colors.black,
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 8,
		elevation: 8,
	},
	modalContainer: {
		flex: 1,
	},
	header: {
		height: 52,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingHorizontal: 20,
		borderBottomWidth: 1,
	},
});
```

Barrel — `apps/mobile/lib/debug/index.ts`:

```ts
export { FloatingLogButton } from './floating-log-button.ui';
```

Key points:
- **FAB** — a circular 44×44 `TouchableOpacity` with a `Globe02Icon`, brand
  `Colors.primary500` background, `Z_INDEX.modal` (30). Statically **absolutely
  positioned** at `right: 20`, `bottom: insets.bottom + 90` — it is **not draggable**.
  The `+90` offset lifts it clear of the tab bar.
- **Modal** — full-screen RN `Modal` (`animationType="slide"`, `statusBarTranslucent`)
  with a custom header (`Text textThemeName="h4Cormorant"` "Network Logs" + `Cancel01Icon`
  close), then the library viewer.
- **The viewer is the library's `<NetworkLogger />`** — passed only `theme` and `sort`.
  The list, tap-to-detail (headers + request/response bodies), search, and share UI are
  all the package's own.
- **Theming** — `useTheme()` from `~/lib/contexts` gives `{ theme, isDark }`; uses
  `theme.colors.{background,border,textDark}`. Static brand colors (`white`,
  `primary500`, `black`) come from `~/lib/styles/colors.style`.

---

## 4. `<NetworkLogger />` props

Props used here:
- `theme` — `'light' | 'dark'` (mapped from `isDark`).
- `sort` — `'asc' | 'desc'` (newest-first via `"desc"`).

The package also supports its own in-viewer search, filtering, request detail, and share
— no extra app code needed. If you need to tune capacity/behavior, do it through the
package's API (e.g. `startNetworkLogging({ maxRequests })`), not a custom store.

---

## 5. Wiring & gating

`apps/mobile/app/_layout.tsx` — the button is mounted **dev-only**, inside `Providers`
→ `BottomSheetModalProvider`, as a sibling of `<RootLayoutInner />`:

```tsx
import { FloatingLogButton } from '~/lib/debug';

// ...

export default function RootLayout() {
	useSplashManager();
	useDeepLinkGuard();
	return (
		<GestureHandlerRootView style={{ flex: 1 }}>
			<SafeAreaProvider>
				<StripeProvider publishableKey={ENV.STRIPE_PUBLISHABLE_KEY ?? ''} urlScheme="myapp">
					<Providers>
						<BottomSheetModalProvider>
							<RootLayoutInner />
							{ENV.IS_DEVELOPMENT && <FloatingLogButton />}
						</BottomSheetModalProvider>
					</Providers>
				</StripeProvider>
			</SafeAreaProvider>
		</GestureHandlerRootView>
	);
}
```

**Two independent dev gates**, both keyed on `ENV.IS_DEVELOPMENT`:
1. **Capture** — `startNetworkLogging(...)` at module scope (§2).
2. **UI** — `{ENV.IS_DEVELOPMENT && <FloatingLogButton />}` mount (above).

Both must be dev for logging to be usable; either being false disables its half.

---

## 6. ENV gating

`apps/mobile/lib/constants/env.const.ts`:

```ts
export const ENV = {
	API_URL: process.env.EXPO_PUBLIC_API_URL,
	ENVIRONMENT: process.env.EXPO_PUBLIC_ENV,
	IS_DEVELOPMENT: process.env.EXPO_PUBLIC_ENV === 'development',
	// ...
} as const;
```

`IS_DEVELOPMENT` is true only when `EXPO_PUBLIC_ENV === 'development'` (see the `eas.json`
`environment` per build profile in the `react-native-app-updates` skill).

> **Runtime gate, not compile-time strip.** `react-native-network-logger` is a normal
> (non-dev) dependency, so its code is **still bundled** into preview/production builds —
> it's just never invoked (no `startNetworkLogging`, no button). Nothing is tree-shaken
> out. If you ever need it fully removed from prod bundles, move it to `devDependencies`
> and guard the imports, or strip via a Babel plugin — the current setup does not.

---

## 7. Conventions to follow when extending

- **Import alias** `~/lib/...` (not `@/`).
- **File-suffix naming** — role suffix on every file: `.ui.tsx` (presentational, e.g.
  `floating-log-button.ui.tsx`, `text.ui.tsx`), `.const.ts` (constants), `.style.ts`
  (styles/tokens), `.store.ts` (zustand, under `lib/stores/local/`), `.hook.ts`,
  `.screen.tsx`, `.type.ts`.
- **Dev-only tooling** lives isolated under `lib/debug/` with a barrel `index.ts`. Put new
  debug utilities there and export via the barrel.
- **`app/` is navigation-only** (expo-router). Real UI/logic lives in `lib/`;
  `app/_layout.tsx` is the single wiring point for the debug button + capture start.
- **Custom `Text` primitive** (`~/lib/ui/text.ui`) takes `textThemeName` (e.g.
  `"h4Cormorant"`) — never raw RN `Text` with ad-hoc font styles.
- **Colors** — dynamic from `theme.colors.*` via `useTheme()`; static brand colors from
  `Colors` (`~/lib/styles/colors.style`). Shared numeric tokens (`Z_INDEX`, delays) live
  in `~/lib/styles/variables.style`.
- **Type-naming correction:** this repo does **not** use a `T`-prefix type convention —
  types are domain-named (e.g. `AuthSession`, `UserProfile`). Do **not** invent
  `TNetworkLog` etc. (Also: no app-defined log types exist; entry typing comes from the
  package.)

---

## 8. Setup-from-scratch checklist (reproduce in a fresh Expo app)

1. **Install:** `bun add react-native-network-logger`
2. **Start capture** at root module scope in `app/_layout.tsx`, dev-gated:
   ```tsx
   import { startNetworkLogging } from 'react-native-network-logger';
   if (ENV.IS_DEVELOPMENT) {
     startNetworkLogging({ ignoredHosts: ['clients3.google.com', 'clients1.google.com'] });
   }
   ```
   (Ensure an `ENV.IS_DEVELOPMENT` flag exists — see §6.)
3. **Create** `lib/debug/floating-log-button.ui.tsx` (FAB + `Modal` + `<NetworkLogger />`)
   and a barrel `lib/debug/index.ts` (§3).
4. **Mount** the button dev-only in the root layout, above/near the screen tree:
   `{ENV.IS_DEVELOPMENT && <FloatingLogButton />}`.
5. **Verify** in a dev build: fire some requests, tap the FAB, confirm the list shows them
   newest-first, tap one to see headers/bodies, and that a non-dev `EXPO_PUBLIC_ENV`
   hides the button and captures nothing.

---

## 9. Gotchas

- **It captures ALL hosts by default.** Since it monkey-patches the global network layer,
  it logs every request including third-party SDK traffic (Supabase, Stripe, analytics).
  Use `ignoredHosts` to trim noise, and be mindful that request/response bodies may
  contain **secrets/PII** — never enable it in a build you share with untrusted users,
  and keep it dev-only.
- **Runtime gate, not a strip.** The package is still in the prod bundle (§6). Move to
  `devDependencies` + guard imports if you need it gone from prod entirely.
- **`startNetworkLogging` must run before requests.** It lives at module scope, not in a
  component `useEffect`, so interception is installed before any screen fires a request.
- **FAB is statically positioned** (`right: 20`, `bottom: insets.bottom + 90`) — the `+90`
  keeps it above the tab bar; adjust if your bottom UI differs, or it may overlap.
- **Two gates.** Forgetting either the `startNetworkLogging` gate or the button mount gate
  gives you half a feature (a button with no logs, or capture with no viewer).
- **Don't rebuild what the package gives you.** Search, filtering, detail view, and share
  are built in — configure via the package API rather than wrapping it in custom UI/state.
