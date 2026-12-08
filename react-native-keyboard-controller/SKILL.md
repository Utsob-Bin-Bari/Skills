---
name: react-native-keyboard-controller
description: "How a production fintech Expo app handles the keyboard on BOTH iOS and Android with `react-native-keyboard-controller` (v1.21.9) — the one `KeyboardProvider` at the root, a reusable `KeyboardAvoidingComponent` (KeyboardAwareScrollView + KeyboardGestureArea) for every scrolling/form screen, a focus-aware `Input` field, and the `SelectSheetHost` bottom-sheet modal that reacts to the keyboard with `useKeyboardHandler` (lift the whole modal vs. resize a scrollable modal). Also documents `keyboardHandlingEnabled: true` on the expo-router `Stack` (auto-dismiss keyboard on screen change — iOS only, Android is a no-op and not needed), and the required `react-native-worklets/plugin` babel setup. Use when building any screen/modal with text inputs, wiring keyboard avoidance, making a keyboard-reactive bottom sheet, or reproducing this setup in another Expo app."
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, keyboard, keyboard-controller, KeyboardAwareScrollView, KeyboardGestureArea, useKeyboardHandler, modal, bottom-sheet, input, focus, reanimated, worklets, ios, android]
---

# React Native Keyboard Handling (fintech app)

> Pulled from and designed to stay consistent with a production fintech app at
> `apps/mobile`. Code below is quoted verbatim from the codebase.
> Keep this skill and the implementation in sync.

The package is **`react-native-keyboard-controller`** (pinned `1.21.9`). It gives a
**single, cross-platform** way to keep inputs above the keyboard on **iOS and
Android** — replacing RN's own `KeyboardAvoidingView` (which behaves differently per
platform and needs `behavior="padding|height|position"` fiddling). Everything is
driven by native keyboard frames on the UI thread via Reanimated worklets, so the
motion tracks the keyboard 1:1 instead of guessing.

---

## 0. Ask this FIRST — before writing any modal

When the surface with inputs is a **modal / bottom sheet**, there are two ways it can
react when the keyboard appears. Ask the user which one they want (they can pick both):

> **When the modal opens and an input is focused, do you want to:**
> **(A) Lift the whole modal up** so it sits directly above the keyboard, or
> **(B) Resize it** — keep the modal pinned and shrink its scrollable area so its
> content scrolls behind the keyboard instead of the whole thing jumping up?**

- **(A) Lift the whole modal** — best for short, non-scrolling sheets (a couple of
  fields, a confirm dialog). The entire sheet translates up by the keyboard height.
- **(B) Resize a scrollable modal** — best when the modal already scrolls (a long
  searchable list, a form taller than the sheet). The sheet stays put and its
  scroll container's `maxHeight` shrinks so the list keeps its position and the
  focused input scrolls into view.

The source app's `SelectSheetHost` does **both together** (lift **and** resize) — see §5.
For a plain full-screen form (not a modal) you don't ask this — use the
`KeyboardAvoidingComponent` wrapper (§3), which handles it automatically.

For any non-modal screen, ask nothing — wrap it in `KeyboardAvoidingComponent`.

---

## 1. Architecture at a glance

| Layer | File | Role |
| --- | --- | --- |
| Provider (root, once) | `lib/providers/index.tsx` | `<KeyboardProvider>` wraps the whole tree |
| Provider (inside RN `Modal`) | `lib/components/select-sheet-host.component.tsx` | a **second** `<KeyboardProvider>` — RN modals are a separate native view hierarchy |
| Reusable scroll wrapper | `lib/wrapper/keyboard-avoiding.wrapper.tsx` | `KeyboardAwareScrollView` + `KeyboardGestureArea` for every form screen |
| Screen composition | `lib/wrapper/auth-screen.wrapper.tsx` | consumes the wrapper + `useKeyboardState` to animate chrome |
| Keyboard-reactive modal | `lib/components/select-sheet-host.component.tsx` | `useKeyboardHandler` worklet lifts + resizes the sheet |
| Focus-aware field | `lib/ui/input.ui.tsx` | tracks `focused` for border color; plain `TextInput` under the hood |
| Router option | `app/_layout.tsx` | `keyboardHandlingEnabled: true` on the `Stack` |
| Native/build | `babel.config.js` | `react-native-worklets/plugin` (required by the worklets) |

**Rule of thumb:** never hand-roll `KeyboardAvoidingView`, `Keyboard.addListener`
height math, or per-platform `behavior` props. Use the wrapper for screens, and
`useKeyboardHandler` for anything that needs custom motion (modals, floating bars).

---

## 2. Root provider + babel (do this once per app)

`lib/providers/index.tsx` — the provider wraps the app **once**, high in the tree:

```tsx
import { KeyboardProvider } from 'react-native-keyboard-controller'

// ...inside AppProviders, inside OnlineProvider:
<KeyboardProvider>{children}</KeyboardProvider>
```

`babel.config.js` — the worklet plugin is **required** (keyboard-controller runs its
handlers on the UI thread via worklets). Missing this = silent no-op / crashes:

```js
module.exports = function (api) {
    api.cache(true)
    return {
        presets: ['babel-preset-expo'],
        plugins: ['react-native-worklets/plugin'], // note: worklets, not the old reanimated/plugin
    }
}
```

> The source app is on the new `react-native-worklets/plugin`. On older Reanimated setups
> the plugin is `react-native-reanimated/plugin` and must be **last** in the array.

No extra native config beyond the pods that `expo prebuild` / EAS installs.

---

## 3. `KeyboardAvoidingComponent` — the reusable screen wrapper

`lib/wrapper/keyboard-avoiding.wrapper.tsx`. This is what you reach for on **any
scrolling form screen**. It is a drop-in replacement for a `ScrollView` — pass your
form as children and inputs stay above the keyboard on both platforms.

```tsx
import { type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewProps, KeyboardGestureArea } from 'react-native-keyboard-controller'
import { useTheme } from '@/theme/theme-context'
import { KEYBOARD_AVOIDING_VIEW } from '@/styles/variables.style'

type KeyboardAvoidingComponentProps = {
    children: ReactNode
    bottomOffset?: number
} & KeyboardAwareScrollViewProps

export const KeyboardAvoidingComponent = ({
    children,
    contentContainerStyle,
    style,
    bottomOffset = KEYBOARD_AVOIDING_VIEW.keyboardVerticalOffset,
    ...rest
}: KeyboardAvoidingComponentProps) => {
    const { colors } = useTheme()

    return (
        <KeyboardGestureArea interpolator="ios" style={styles.flex}>
            <KeyboardAwareScrollView
                showsVerticalScrollIndicator={false}
                bounces={false}
                bottomOffset={bottomOffset}
                keyboardShouldPersistTaps="handled"
                {...rest}
                style={[styles.flex, { backgroundColor: colors.background }, style]}
                contentContainerStyle={[styles.content, contentContainerStyle]}>
                {children}
            </KeyboardAwareScrollView>
        </KeyboardGestureArea>
    )
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    content: { flexGrow: 1 },
})
```

Why each piece matters:

- **`KeyboardAwareScrollView`** — the core. Automatically scrolls the focused input
  into view above the keyboard, on iOS **and** Android, with no `behavior` prop.
- **`bottomOffset`** — extra gap kept between the focused input and the top of the
  keyboard so the field isn't flush against it. The source app's default lives in
  `KEYBOARD_AVOIDING_VIEW.keyboardVerticalOffset = 38` (`lib/styles/variables.style.ts`).
- **`keyboardShouldPersistTaps="handled"`** — tapping a button while the keyboard is
  open fires the button instead of only dismissing the keyboard. **Always set this**
  on keyboard-aware scrollers or the first tap is eaten.
- **`KeyboardGestureArea interpolator="ios"`** — enables **interactive dismiss**:
  drag down over the content to dismiss the keyboard, tracking your finger (the iOS
  Messages-style gesture), available on Android too.
- **`bounces={false}`** — avoids the content bouncing away from the keyboard edge.

Usage:

```tsx
<KeyboardAvoidingComponent contentContainerStyle={{ padding: spacing.lg }}>
    <Input label="Email" ... />
    <Input label="Password" secureToggle ... />
    <Button title="Continue" />
</KeyboardAvoidingComponent>
```

---

## 4. `useKeyboardState` — react to keyboard visibility in JS

`lib/wrapper/auth-screen.wrapper.tsx` uses the keyboard's visibility to animate the
screen chrome (hide the back / skip buttons, collapse the footer spacer) when typing:

```tsx
import { useKeyboardState } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated'
import { SNAPPY_SPRING } from '@/styles/variables.style' // { damping: 60, stiffness: 700 }

const isKeyboardVisible = useKeyboardState(state => state.isVisible)

const headerRightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring(isKeyboardVisible ? hiddenX : 0, SNAPPY_SPRING) }],
    opacity: withSpring(isKeyboardVisible ? 0 : 1, SNAPPY_SPRING),
}))

const footerSpacerStyle = useAnimatedStyle(() => ({
    flexGrow: withSpring(isKeyboardVisible ? 0 : 1, SNAPPY_SPRING),
}))
```

Use `useKeyboardState` when you only need the **boolean/state** (show/hide chrome).
Use `useKeyboardHandler` (below) when you need the **live height/progress** to move
something with the keyboard frame-by-frame.

---

## 5. Keyboard-reactive modal — `SelectSheetHost`

`lib/components/select-sheet-host.component.tsx`. This is the reference for a
bottom-sheet **modal** that responds to the keyboard. It implements **both** answers
from §0 at once: it **lifts** the whole sheet by the keyboard height **and** shrinks
the scroll area so a searchable list stays usable.

### 5a. A `Modal` needs its OWN `KeyboardProvider`

RN's `<Modal>` renders in a **separate native view hierarchy**, so the root provider
from §2 does not reach it. Wrap the modal's contents in a second provider:

```tsx
<Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
    <KeyboardProvider>
        <View style={styles.root}>
            {/* backdrop + sheet */}
        </View>
    </KeyboardProvider>
</Modal>
```

> Forgetting this is the #1 reason a modal's keyboard handling "does nothing" — the
> hooks silently no-op without a provider in their subtree.

### 5b. `useKeyboardHandler` — the worklet that drives the motion

```tsx
import { useKeyboardHandler } from 'react-native-keyboard-controller'
import Reanimated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

const lift = useSharedValue(0)      // (A) translate the whole sheet up
const progress = useSharedValue(0)  // (B) 0 = closed, 1 = fully open -> drives resize

useKeyboardHandler(
    {
        onStart: e => {
            'worklet'
            lift.value = withTiming(-e.height, { duration: e.duration })
            progress.value = withTiming(e.progress, { duration: e.duration })
        },
        onMove: e => {
            'worklet'
            lift.value = -e.height     // track finger during interactive dismiss
            progress.value = e.progress
        },
        onEnd: e => {
            'worklet'
            lift.value = -e.height
            progress.value = e.progress
        },
    },
    [],
)

// (A) lift the whole modal
const liftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }))

// (B) resize the scrollable area (SHEET_MAX_HEIGHT -> SHEET_MAX_HEIGHT_WITH_KEYBOARD)
const scrollStyle = useAnimatedStyle(() => ({
    maxHeight: interpolate(progress.value, [0, 1], [SHEET_MAX_HEIGHT, SHEET_MAX_HEIGHT_WITH_KEYBOARD]),
}))
```

Every callback **must** start with the `'worklet'` directive — they run on the UI
thread. `onStart` uses `withTiming(..., e.duration)` so the sheet animates in sync
with the OS keyboard animation; `onMove`/`onEnd` set the value directly so it tracks
1:1 during the interactive dismiss gesture.

The two heights are plain screen fractions (`lib/components/select-sheet-host.component.tsx`):

```tsx
const SHEET_MAX_HEIGHT = SCREEN_HEIGHT * 0.4               // no keyboard
const SHEET_MAX_HEIGHT_WITH_KEYBOARD = SCREEN_HEIGHT * 0.3 // keyboard up -> shrink
```

### 5c. Choosing just one behavior

- **Only lift (A):** apply `liftStyle`, drop `progress`/`scrollStyle`. Good for short
  sheets.
- **Only resize (B):** don't apply `liftStyle` to the sheet; keep `progress` driving
  the scroll container's `maxHeight`. Good when the sheet is already near the bottom
  and you don't want it flying up.

The search `Input` inside the sheet and the list both use
`keyboardShouldPersistTaps="handled"` so selecting an option while the keyboard is
open works on the first tap.

---

## 6. Focus-aware `Input`

`lib/ui/input.ui.tsx` is a plain RN `TextInput` wrapped for theming — it does **not**
do keyboard math itself (the wrapper/handler above own that). Its job is focus state:

```tsx
const [focused, setFocused] = useState(false)
const borderColor = error ? colors.error : focused ? colors.inputFocusBorder : colors.inputBorder

<TextInput
    {...inputProps}
    onFocus={e => { setFocused(true); inputProps.onFocus?.(e) }}
    onBlur={e => { setFocused(false); inputProps.onBlur?.(e) }}
    ...
/>
```

Key reuse points for any project:

- Track `focused` locally to drive the border/label color — chain the caller's
  `onFocus`/`onBlur` so consumers can still hook in.
- `secureToggle` renders an eye button that flips `secureTextEntry`.
- The container has `minHeight: touchTarget.comfortable + 4` so the tap target is big
  enough — pair this with the wrapper's `bottomOffset` so a focused field is never
  flush against the keyboard.
- The field stays "dumb" about the keyboard — put it inside `KeyboardAvoidingComponent`
  (screen) or the sheet (modal) and let those handle avoidance.

---

## 7. `keyboardHandlingEnabled: true` on the router Stack

`app/_layout.tsx` sets it in `Stack.screenOptions`:

```tsx
<Stack
    screenOptions={{
        headerShown: false,
        keyboardHandlingEnabled: true,
        // ...
    }}>
```

What it does: **auto-dismisses the keyboard when navigating to the next screen.**

- **iOS:** works — dismisses the keyboard on screen transition, so you don't carry an
  open keyboard into the next route.
- **Android:** does **not** work reliably (effectively a no-op) — **and it isn't
  needed** there, because Android already dismisses the keyboard on screen change.

So: set it `true` for the clean iOS behavior; expect nothing extra on Android. It's a
router-level convenience, independent of the keyboard-controller package.

---

## 8. Gotchas

- **Modal keyboard "does nothing"** → the modal is missing its own `<KeyboardProvider>`
  (§5a). RN modals are a separate native hierarchy.
- **First tap on a button only closes the keyboard** → missing
  `keyboardShouldPersistTaps="handled"` on the scroller (§3).
- **Worklet handlers do nothing / crash** → `react-native-worklets/plugin` (or the
  Reanimated plugin, last in the list) not configured in `babel.config.js` (§2). Also
  ensure every `useKeyboardHandler` callback opens with `'worklet'`.
- **Field flush against the keyboard** → raise `bottomOffset`
  (`KEYBOARD_AVOIDING_VIEW.keyboardVerticalOffset`, default 38).
- **`keyboardHandlingEnabled` did nothing on Android** → expected; it's iOS-only and
  unnecessary on Android (§7).
- **Using RN `KeyboardAvoidingView` alongside this** → don't. Pick one. This library
  replaces it; mixing causes double-offset jumps.

---

## 9. From-scratch checklist for a new Expo app

1. `bun add react-native-keyboard-controller react-native-reanimated` (+ worklets).
2. `babel.config.js`: add `react-native-worklets/plugin` (or Reanimated plugin, last).
3. Wrap the app root once in `<KeyboardProvider>` (§2).
4. Create `KeyboardAvoidingComponent` (§3) and use it on every form screen instead of
   `ScrollView` / `KeyboardAvoidingView`.
5. For modals/sheets: add a **second** `<KeyboardProvider>` inside the `Modal`, and
   use `useKeyboardHandler` to lift and/or resize (§0, §5). Ask the user which.
6. Keep `Input` fields keyboard-agnostic; let the wrapper/handler do avoidance (§6).
7. Set `keyboardHandlingEnabled: true` on the router `Stack` for iOS auto-dismiss (§7).
