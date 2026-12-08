---
name: react-native-push-notifications
description: How a production booking Expo app does push notifications. Documents the TWO-library split — `@react-native-firebase/messaging` (^23.8.8) owns the FCM/APNs token and delivery, `react-native-notify-kit` (the maintained Notifee fork) owns Android permission, the notification channel, foreground display and the app badge — with `expo-notifications` deliberately ABSENT because it conflicts with RNFirebase's delegate handling. Everything funnels through one hook, `usePushNotifications`, mounted once in the root layout, plus three shared utils (permission status, deep-link route resolution, TanStack Query cache invalidation). Covers app.config.ts native config (aps-environment, UIBackgroundModes, googleServicesFile, useFrameworks static + forceStaticLinking), the iOS APNs-before-FCM poll, foreground display with active-chat suppression, notification-tap routing from all three app states, token lifecycle across login/refresh/logout, the backend wire contract (two endpoints, three data keys), a from-scratch setup checklist, and gotchas. Use when wiring push notifications into an Expo app, debugging a token that never registers or a notification that does not display, adding a notification type or deep-link route, or reproducing this setup in another Expo app.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, push-notifications, fcm, firebase-messaging, notify-kit, notifee, apns, deep-link]
---

# React Native Push Notifications (booking app)

> Pulled from `apps/mobile` of a booking-app monorepo (Expo SDK 55,
> RN 0.83.10, new architecture on, expo-router). Every code block below is
> verbatim from that codebase. Keep this skill and the implementation in sync.

---

## 0. The mental model — two libraries, one hook

Push here is **not** one package. Two libraries split the job, and confusing
which owns what is the single biggest source of wasted debugging time:

| Concern | Owner |
|---|---|
| FCM token, APNs token, token refresh | `@react-native-firebase/messaging` |
| Message delivery (foreground / background / quit) | `@react-native-firebase/messaging` |
| iOS permission prompt | `@react-native-firebase/messaging` |
| **Android** permission prompt (POST_NOTIFICATIONS) | `react-native-notify-kit` |
| Android notification channel | `react-native-notify-kit` |
| **Displaying** a notification while the app is foregrounded | `react-native-notify-kit` |
| App icon badge | `react-native-notify-kit` |

The reason for the split: FCM does **not** display anything when the app is in
the foreground — it just hands you the message. notify-kit is what actually draws
the heads-up banner. In background/quit state the OS draws it from the FCM
`notification` block and notify-kit is not involved.

**`expo-notifications` is deliberately not installed.** It registers its own
iOS notification-delegate and fights RNFirebase for it. Do not add it.

All of this is wired by exactly one hook — `usePushNotifications` — mounted once
at the root. There is no provider, no context, no background task file.

---

## 1. The packages

`apps/mobile/package.json`:

```json
"react-native-notify-kit": "10.7.1",
"@react-native-firebase/app": "^23.8.8",
"@react-native-firebase/messaging": "^23.8.8",
```

Three packages, nothing else. `@react-native-firebase/app` is the peer the
messaging module needs; you never import from it directly in this codebase.

**Why notify-kit and not `@notifee/react-native`.** Notifee is what this stack
was originally built on, and everything below reads as Notifee because the API
is unchanged — `react-native-notify-kit` is the maintained fork and keeps the
default export named `notifee`, plus `AndroidImportance`, `EventType` and
`AuthorizationStatus` verbatim. Migrating is a package-name swap in the import
line and nothing else. The reason to swap: `invertase/notifee` is **archived**
and its last npm publish was 2024-12-20, so on a new-architecture RN it is an
unmaintained native module. notify-kit is new-architecture-only, which is the
one compatibility constraint worth checking before adopting it.

---

## 2. Native config — `apps/mobile/app.config.ts`

iOS:

```ts
ios: {
	appleTeamId: 'ABCDE12345',
	bundleIdentifier: 'com.example.app',
	googleServicesFile: './GoogleService-Info.plist',
	entitlements: {
		'aps-environment': 'production',
	},
	infoPlist: {
		// ...
		UIBackgroundModes: ['remote-notification'],
	},
},
```

Android:

```ts
android: {
	package: 'com.example.app',
	googleServicesFile: './google-services.json',
},
```

Plugins (order matters — the Firebase plugins come first):

```ts
plugins: [
	'@react-native-firebase/app',
	'@react-native-firebase/messaging',
	// ...
	[
		'expo-build-properties',
		{
			ios: {
				deploymentTarget: '15.1',
				useFrameworks: 'static',
				forceStaticLinking: ['RNFBApp', 'React-Core'],
			},
		},
	],
],
```

`useFrameworks: 'static'` + `forceStaticLinking: ['RNFBApp', 'React-Core']` is
the RNFirebase-on-Expo-prebuild requirement. Removing either breaks the iOS
native build. It is not optional and not cosmetic.

Both Google service files sit at the **app root**:
`apps/mobile/google-services.json` and `apps/mobile/GoogleService-Info.plist`.
Both are committed.

Note what is **not** configured: no Android notification icon, no notification
color, no custom sound. Android falls back to the app icon and `'default'`
sound. If you want a proper white-on-transparent small icon, that is an addition
to make, not an existing feature to find.

---

## 3. No config plugin is needed

notify-kit needs **no entry in `plugins`**. Autolinking picks the native module
up on its own (confirm with
`bunx expo-modules-autolinking react-native-config --platform android --json`).

The package does ship one — `'react-native-notify-kit'` — but it only adds a
foreground-service manifest entry, Android notification icons, and an iOS
Notification Service Extension. Register it only if you want one of those three.

**Historical note, because it explains a plugin you may still find in older
checkouts.** `@notifee/react-native` shipped its native `app.notifee:core`
artifact as a pre-built Maven repo bundled inside the npm package
(`android/libs`), and registered it too late in the Gradle lifecycle to reach
`:app`'s classpath. In a bun monorepo — where the package hoists to the
workspace root, not `apps/mobile/node_modules` — that failed with
`Could not find any matches for app.notifee:core:+`, and needed a
`withNotifeeMavenRepo` config plugin to resolve the hoisted path at prebuild and
inject `maven { url "…" }` into `android/build.gradle`. notify-kit compiles from
source with no bundled artifact, so that whole failure mode is gone. Delete the
plugin when you migrate — it also injects a machine-specific absolute path into
generated Gradle, which is worth being rid of on its own.

---

## 4. Permission helper — `apps/mobile/lib/utils/push-permission.util.ts`

Normalises two different permission APIs into one three-state type. The
`getPushPermissionStatus` / `requestPushPermission` split matters: the hook
reads the status **before** requesting, so it can tell a fresh denial from a
long-standing one.

```ts
export type PushPermissionStatus = 'granted' | 'denied' | 'undetermined';

/** Reads the current OS push-notification permission without prompting. */
export const getPushPermissionStatus = async (): Promise<PushPermissionStatus> => {
	if (Platform.OS === 'android') {
		const settings = await notifee.getNotificationSettings();
		if (settings.authorizationStatus === NotifeeAuthorizationStatus.NOT_DETERMINED) return 'undetermined';
		return settings.authorizationStatus >= NotifeeAuthorizationStatus.AUTHORIZED ? 'granted' : 'denied';
	}
	const status = await hasPermission(getMessaging());
	if (status === AuthorizationStatus.NOT_DETERMINED) return 'undetermined';
	return status === AuthorizationStatus.AUTHORIZED || status === AuthorizationStatus.PROVISIONAL
		? 'granted'
		: 'denied';
};
```

The `notifee` / `NotifeeAuthorizationStatus` identifiers here and everywhere
below come from `react-native-notify-kit`, which keeps those export names:
`import notifee, { AuthorizationStatus as NotifeeAuthorizationStatus } from 'react-native-notify-kit'`.

`requestPushPermission` mirrors it with `notifee.requestPermission()` /
`requestPermission(getMessaging())`. Both treat iOS `PROVISIONAL` as granted —
provisional authorisation still delivers (quietly), so refusing to register a
token for it would be wrong.

---

## 5. The hook — `apps/mobile/lib/hooks/notifications/use-push-notifications.hook.ts`

The centrepiece. Module scope first:

```ts
const ANDROID_CHANNEL_ID = 'default';
notifee.onBackgroundEvent(async () => {});
```

That empty background-event handler is **required** — notify-kit warns loudly
without one — and it must be at module scope, not inside the hook. It is
intentionally a no-op: this app does not handle background notification actions.

Token registration and route resolution:

```ts
const registerToken = async (fcmToken: string) => {
	await orpc.users
		.registerDeviceToken({
			fcmToken,
			platform: Platform.OS as 'ios' | 'android',
		})
		.catch((e) => console.log('registerDeviceToken failed', e));
};

const routeFromData = (
	data: Record<string, string> | undefined,
	push: (r: { pathname: string; params?: Record<string, string> }) => void
) => {
	if (!data) return;
	const route = resolveNotificationRoute({
		type: data.type as NotificationTypeType,
		data: JSON.parse(data.redirect ?? '{}') as NotificationRedirect,
	} as Parameters<typeof resolveNotificationRoute>[0]);
	if (route) push({ pathname: route.pathname as string, params: route.params });
};
```

Note `JSON.parse(data.redirect)` — FCM data values are always strings, so the
redirect object is stringified on the wire. See §11.

Every push also invalidates caches:

```ts
// Every push is also a statement that server-side state moved, so drop the caches that
// event touched. The Supabase broadcast normally beats the push to it, but only while the
// socket is up — a push delivered to a backgrounded app arrives with no broadcast behind
// it, and the therapist would otherwise land on a Bookings screen still rendering the
// pre-notification list. Invalidating here is idempotent when both transports land.
const refreshCachesFor = (data: Record<string, string> | undefined) => {
	invalidateForNotification(queryClient, data?.type as NotificationTypeType | undefined);
};
```

### The effect, in order

Signature: `usePushNotifications(): { pushDeniedVisible: boolean; dismissPushDenied: () => void }`.
One `useEffect`, deps `[role, userId, router]`.

**1 — Badge clearing.** On mount and on every foreground:

```ts
notifee.setBadgeCount(0).catch(() => {});
const appStateSub = AppState.addEventListener('change', (state) => {
	if (state === 'active') notifee.setBadgeCount(0).catch(() => {});
});
```

**2 — Permission, with fresh-denial detection:**

```ts
// Whether the OS will actually show the prompt this time. We only surface our
// recovery sheet on a fresh denial, so users who denied long ago aren't nagged.
const before = await getPushPermissionStatus();
const granted = (await requestPushPermission()) === 'granted';
if (!granted) {
	console.warn('[push] notification permission not granted — no FCM token will be issued');
	if (before === 'undetermined' && mounted) setPushDeniedVisible(true);
	return;
}
```

**3 — The one Android channel:**

```ts
await notifee.createChannel({
	id: ANDROID_CHANNEL_ID,
	name: 'Default',
	importance: AndroidImportance.HIGH,
});
```

One channel for everything. Per-type channels (so users can mute chat but keep
bookings) would be a future addition.

**4 — iOS: APNs token before FCM token.** This is the part that trips people up:

```ts
if (Platform.OS === 'ios') {
	let apnsToken = await getAPNSToken(messaging);
	for (let i = 0; i < 10 && !apnsToken && mounted; i++) {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		apnsToken = await getAPNSToken(messaging);
	}
	if (!apnsToken) {
		console.warn(
			'[push] APNs token unavailable (iOS Simulator or APNs not configured) — FCM token cannot be fetched. Push requires a physical device.'
		);
		return;
	}
}
```

FCM cannot mint a token on iOS until APNs registration completes, and that is
asynchronous with no event to await — hence the 10×1s poll. On the Simulator it
always fails, so **push is untestable on the iOS Simulator.**

**5 — Get and register the token:**

```ts
const token = await getToken(messaging);
if (token && mounted && isAuthed) {
	await registerToken(token);
}
```

`isAuthed` is `role !== 'guest' && !!userId`. A guest still gets a token; it just
is not sent to the backend until they log in (the effect re-runs on `role`/`userId`).

**6 — Quit-state tap:**

```ts
const initial = await getInitialNotification(messaging);
if (initial?.data && mounted) {
	refreshCachesFor(initial.data as Record<string, string>);
	routeFromData(initial.data as Record<string, string>, navigate);
}
```

### The four subscriptions

```ts
const unsubRefresh = onTokenRefresh(messaging, (token) => {
	if (isAuthed) registerToken(token);
});

const unsubOpened = onNotificationOpenedApp(messaging, (remoteMessage) => {
	refreshCachesFor(remoteMessage.data as Record<string, string>);
	routeFromData(remoteMessage.data as Record<string, string>, navigate);
});

const unsubForeground = onMessage(messaging, async (remoteMessage) => { /* §6 */ });

const unsubNotifee = notifee.onForegroundEvent(({ type, detail }) => {
	if (type === EventType.PRESS && detail.notification?.data) {
		// The tray keeps the notification around, so this press can land long after
		// onMessage invalidated — refresh again so the screen we route to is current.
		refreshCachesFor(detail.notification.data as Record<string, string>);
		routeFromData(detail.notification.data as Record<string, string>, navigate);
	}
});
```

Three app states, three tap paths: `getInitialNotification` (quit),
`onNotificationOpenedApp` (background), `notifee.onForegroundEvent` (foreground,
because the foreground banner is notify-kit's, not FCM's). All four are unsubscribed
in the cleanup along with `mounted = false` and `appStateSub.remove()`.

---

## 6. Foreground display + active-chat suppression

FCM delivers but does not draw. notify-kit draws:

```ts
const unsubForeground = onMessage(messaging, async (remoteMessage) => {
	// Before the chat suppression check: a suppressed message is one the open thread
	// already renders, but the conversation list and bell badge still need refreshing.
	refreshCachesFor(remoteMessage.data as Record<string, string> | undefined);
	if (isSuppressedChatMessage(remoteMessage.data as Record<string, string> | undefined)) return;
	await notifee.displayNotification({
		title: remoteMessage.notification?.title,
		body: remoteMessage.notification?.body,
		android: { channelId: ANDROID_CHANNEL_ID, pressAction: { id: 'default' } },
		ios: { sound: 'default' },
		data: remoteMessage.data ?? {},
	});
});
```

`pressAction: { id: 'default' }` is required or the Android notification is not
tappable. `data` must be forwarded or the tap handler has nothing to route on.

Suppression — do not banner a chat message for the thread already on screen:

```ts
const isSuppressedChatMessage = (data: Record<string, string> | undefined) => {
	if (!data || data.type !== 'chat_message') return false;
	try {
		const redirect = JSON.parse(data.redirect ?? '{}') as NotificationRedirect;
		const conversationId = redirect.mobile?.params?.conversationId ?? redirect.entityId;
		return !!conversationId && conversationId === useActiveConversationStore.getState().activeConversationId;
	} catch {
		return false;
	}
};
```

`useActiveConversationStore` (`lib/stores/local/active-conversation.store.ts`) is
a small non-persisted zustand store the conversation screen sets on focus. Read
via `.getState()`, not a hook — this runs outside React's render.

Order matters: invalidate **first**, then decide about the banner.

---

## 7. Deep-link routing — `apps/mobile/lib/utils/notification-redirect.util.ts`

One pure function shared by the push handlers and the in-app notification list,
so a tap routes identically from either surface.

```ts
export function resolveNotificationRoute(n: NotificationListItemOutput): Resolved
// Resolved = { pathname: Href; params?: Record<string, string> } | null
```

Types are grouped into `Set`s and matched in order:

| Group | Route |
|---|---|
| `booking_confirmed`, `booking_declined`, `booking_started`, `booking_completed`, `new_booking_request`, `booking_cancelled`, `booking_reassignment_proposed`, `payment_required`, `booking_rescheduled` | `/(browse)/booking-details?id=` |
| `refund_processed`, `refund_partial` | `/(profile)/payment-details?id=` |
| `payout_paid` | `/(tabs)/earning/payout-details?id=` |
| `google_calendar_disconnected` | `/(profile)/google-calendar-settings` |
| all `therapist_*` onboarding types | **`null` — deliberately** |
| `chat_message` | `/(chat)/conversation?conversationId=` |
| anything else | `null` |

The id lookup is always the same fallback pair:

```ts
const id = n.data?.mobile?.params?.id ?? n.data?.entityId;
if (!id) return null;
```

Two comments in that file are worth preserving when you extend it:

```ts
// Onboarding notifications — including every document approve/reject event — are
// informational only. The onboarding flow is driven by the live approvalStage, so
// deep-linking into it from a stale notification can drop the user on the wrong
// step. None of these redirect.
```

```ts
// Covers all three legs of the reschedule handshake — the therapist's approve/decline
// prompt, the customer's request-sent confirmation, and the decline notice. Every one of
// them wants the booking detail screen, which renders the right state per role.
```

Returning `null` is a valid, considered outcome. A notification that opens the
app and nothing else is better than one that opens the wrong screen.

---

## 8. Cache invalidation — `apps/mobile/lib/utils/notification-invalidation.util.ts`

A push means server state moved. This module is the single source of truth for
"which cached queries does notification type X make stale", shared by **both**
transports (FCM push and the Supabase realtime broadcast).

```ts
export const invalidateForNotification = (qc: QueryClient, type?: NotificationTypeType) => {
	// The bell badge and list move on every notification, whatever it is.
	void qc.invalidateQueries({ queryKey: notificationKeys.all });

	if (!type) {
		invalidateBookingQueries(qc);
		void qc.invalidateQueries({ queryKey: APPLICATION_STATUS_KEY });
		void qc.invalidateQueries({ queryKey: THERAPIST_PROFILE_KEY });
		return;
	}

	if (BOOKING_TYPES.has(type)) invalidateBookingQueries(qc);
	if (AVAILABILITY_TYPES.has(type)) void qc.invalidateQueries({ queryKey: QUERY_KEYS.myAvailability.all });
	// EARNINGS_TYPES → summary, transactions, performance, payouts
	// APPROVAL_TYPES  → application status, therapist profile
	// CHAT_MESSAGE    → conversation list
};
```

Type-keyed `Set`s: `BOOKING_TYPES`, `AVAILABILITY_TYPES`, `EARNINGS_TYPES`,
`APPROVAL_TYPES`. Two design notes from the file:

- **Unknown type falls back to a full sweep**, not to doing nothing: *"a redundant
  refetch is cheaper than a therapist staring at a dead Accept button on a booking
  that already reassigned itself."*
- Booking lists are invalidated **by key prefix** (`['therapist','me','bookings']`)
  because the therapist Bookings screen runs four list queries at once with
  different params; invalidating by prefix keeps them from drifting apart.

There is also `invalidateOnAppForeground(qc)` — Supabase broadcasts are ephemeral
and nothing replays them, so anything that landed while the socket was down is
lost; on resume the app re-reads the time-sensitive views rather than trusting
the cache.

---

## 9. Wiring — `apps/mobile/app/_layout.tsx`

Mounted once, in `RootLayoutInner`, next to the realtime hook:

```tsx
function RootLayoutInner() {
	useNotificationRealtime();
	const { pushDeniedVisible, dismissPushDenied } = usePushNotifications();
	useChatRealtime();
	usePresenceTracker();
	useTimezoneSync();
	return (
		<>
			<Stack screenOptions={{ headerShown: false, statusBarStyle: 'dark' }}>
				{/* ... */}
			</Stack>
			<PermissionSheet
				visible={pushDeniedVisible}
				permission="notifications"
				variant="hard"
				onClose={dismissPushDenied}
				onAskAgain={dismissPushDenied}
			/>
		</>
	);
}
```

The `PermissionSheet` (`lib/ui/permission-sheet.ui.tsx`) is the recovery path: the
OS prompt can only be shown once, so after a denial the only way back is Settings,
and this sheet is what points the user there. It renders at the root, outside the
`Stack`, so it survives navigation.

---

## 10. Token lifecycle

| Event | What happens |
|---|---|
| App start, authed | `getToken` → `registerDeviceToken` |
| Guest logs in | effect re-runs on `role`/`userId` → registers |
| FCM rotates the token | `onTokenRefresh` → re-registers |
| Logout | `removeDeviceToken`, best-effort |

`apps/mobile/lib/hooks/auth/use-logout.hook.ts`:

```ts
// Unregister this device's FCM token so the logged-out user no longer
// receives push notifications on this device. Best-effort — never block
// logout on it.
const fcmToken = await getToken(getMessaging()).catch(() => null);
if (fcmToken) await orpc.users.removeDeviceToken({ fcmToken }).catch(() => {});
```

**The FCM token is never stored locally.** It is read from RNFirebase on demand.
MMKV holds auth/profile/location/query-cache only — do not add the token to it.

---

## 11. Backend wire contract

Only two endpoints and three data keys. `apps/mobile/lib/orpc/client.ts`:

```ts
registerDeviceToken: (input: RegisterDeviceTokenInput) => post<MessageOutput>('/users/me/device-token', input),
removeDeviceToken: (input: RemoveDeviceTokenInput) => del<MessageOutput>('/users/me/device-token', input),
```

`packages/validation/src/users.ts`:

```ts
export const registerDeviceTokenSchema = z.object({
	fcmToken: z.string().min(1),
	platform: z.enum(['ios', 'android', 'web']),
	deviceId: z.string().optional(),
});
export const removeDeviceTokenSchema = z.object({ fcmToken: z.string().min(1) });
```

The message the client expects, as sent by firebase-admin:

```ts
{
	token,
	notification: { title, body },
	data: {
		notificationId,                  // bell row id (absent on chat pushes)
		type,                            // NotificationType — drives routing + invalidation
		redirect: JSON.stringify(data),  // NotificationRedirect, STRINGIFIED
	},
	apns:    { payload: { aps: { sound: 'default', badge: 1 } } },
	android: { priority: 'high', notification: { channelId: 'default', sound: 'default' } },
}
```

Three things the client hard-depends on: the `notification` block must be present
(background/quit display comes from it, not from code), `android.notification.channelId`
must match the channel the hook creates (`'default'`), and `redirect` must be a
JSON **string**.

Server-side facts worth knowing as a client dev: one token per user (unique on
`user_id` — multi-device is not supported), `badge: 1` is hardcoded so the badge
never reflects real unread count, and invalid tokens are deleted on the
`messaging/registration-token-not-registered` error.

---

## 12. Adjacent surfaces

- **In-app bell / inbox** — `lib/hooks/notifications/` (barrel exports
  `notificationKeys`, `useNotifications`, `useUnreadCount`, `useMarkNotificationRead`,
  `useMarkAllNotificationsRead`, `useNotificationRealtime`, `usePushNotifications`).
  Screen at `app/notifications.tsx`. It shares `resolveNotificationRoute` with push,
  so a tap routes the same from either place.
- **Supabase realtime** — `useNotificationRealtime` is the second transport. Push
  and broadcast both land in `invalidateForNotification`; whichever arrives first
  wins and the other is a harmless no-op.
- **Notification preferences** — server-side per-type toggles decide whether a push
  is sent at all. The mobile settings screen is
  `lib/screens/profile/notification-settings.screen.tsx`; turning a toggle on calls
  `ensurePushPermission()` first.

---

## 13. Conventions to follow when extending

1. **New notification type** → add it to the right `Set` in *both*
   `notification-redirect.util.ts` (routing) and `notification-invalidation.util.ts`
   (cache). Missing the second is the common bug: the notification arrives, the tap
   works, and the screen shows stale data.
2. **Never** add `expo-notifications`.
3. Keep the hook the only place that touches `@react-native-firebase/messaging`.
   Everything else imports the utils.
4. New routes return `null` when the target is ambiguous or the state is
   flow-driven. Opening the app is an acceptable outcome.
5. All push calls are best-effort — `.catch()` everything. Push must never block
   login, logout, or render.
6. Read zustand stores with `.getState()` inside handlers; they run outside React.
7. Edit `app.config.ts`, never the generated native files — `ios/` and `android/`
   are gitignored and regenerated by prebuild.

---

## 14. Setup-from-scratch checklist (reproduce in a fresh Expo app)

1. `bun add @react-native-firebase/app @react-native-firebase/messaging react-native-notify-kit`
2. Create the Firebase project; add an iOS app and an Android app with the exact
   bundle id / package name. Download `GoogleService-Info.plist` and
   `google-services.json` into the Expo app root.
3. Upload the **APNs auth key (.p8)** to Firebase → Project Settings → Cloud
   Messaging. Without it iOS gets a token and never receives anything.
4. `app.config.ts`: add `ios.googleServicesFile`, `ios.entitlements['aps-environment']`,
   `ios.infoPlist.UIBackgroundModes: ['remote-notification']`,
   `android.googleServicesFile`, and the plugins
   `'@react-native-firebase/app'`, `'@react-native-firebase/messaging'`.
5. Add `expo-build-properties` with `ios.useFrameworks: 'static'` and
   `forceStaticLinking: ['RNFBApp', 'React-Core']`.
6. notify-kit needs no `plugins` entry — autolinking handles it.
7. `bunx expo prebuild --clean`.
8. Copy the four files: `lib/utils/push-permission.util.ts`,
   `lib/utils/notification-redirect.util.ts`,
   `lib/utils/notification-invalidation.util.ts`,
   `lib/hooks/notifications/use-push-notifications.hook.ts`. Adapt the route table
   and invalidation sets to the app's own types and query keys.
9. Mount `usePushNotifications()` in the root layout and render the permission
   recovery sheet from its returned state.
10. Server side: a `device_tokens` table, `POST` + `DELETE /users/me/device-token`,
    and a send path that includes a `notification` block, `channelId: 'default'`,
    and the stringified `redirect` data key.
11. Test on a **physical device** — both platforms, and all three app states
    (foreground, background, force-quit). The Simulator cannot do this.

---

## 15. Gotchas

1. **Do not add `expo-notifications`.** It contends with RNFirebase for the iOS
   notification delegate.
2. **There is no `setBackgroundMessageHandler`.** Background and quit-state display
   depend entirely on the FCM `notification` block being rendered by the OS.
   **A data-only push renders nothing and runs no code.** If you need background
   work on push, that handler has to be added.
3. **iOS Simulator cannot do push.** No APNs token → no FCM token → nothing
   registers. The 10×1s poll exists for this and bails with a warning.
4. `notifee.onBackgroundEvent` must be registered at **module scope**. Inside the
   hook it is too late and notify-kit complains.
5. `forceStaticLinking: ['RNFBApp', 'React-Core']` is load-bearing for prebuild.
   Dropping it breaks the iOS native build, and the error message does not point
   at the cause. (Its former companion, `withNotifeeMavenRepo`, is obsolete — see §3.)
6. **The default-channel meta-data collides with RNFirebase messaging.** If you add
   `com.google.firebase.messaging.default_notification_channel_id` via a config
   plugin, the manifest merger fails: `[:react-native-firebase_messaging]` declares
   the same key with an empty value. Set `tools:replace="android:value"` on your
   meta-data element (Expo's manifest template already declares the `tools`
   namespace).
6. `ios/` and `android/` are gitignored and prebuild-regenerated. A fix applied to
   the generated `Info.plist` or `.entitlements` disappears on the next prebuild —
   change `app.config.ts`.
7. `redirect` travels as a **JSON string** (FCM data values are always strings).
   Producer and consumer must agree; `JSON.parse` failures are swallowed.
8. **One token per user** server-side (unique on `user_id`). Logging in on a second
   device silently stops push on the first.
9. `apns.aps.badge: 1` is hardcoded server-side, so the badge is a dot, not a count.
   The client just clears it to 0 on foreground.
10. Push is best-effort end to end — no queue, no retry, every call `.catch()`-wrapped.
    Treat it as a hint that state moved, never as a delivery guarantee. That is why
    every handler invalidates caches rather than trusting the payload.
11. Foreground notifications need `pressAction: { id: 'default' }` on Android or the
    banner is not tappable.
12. No Android notification icon or color is configured — it falls back to the app
    icon, which usually looks wrong in the status bar. Adding a proper
    white-on-transparent small icon is an open improvement.
