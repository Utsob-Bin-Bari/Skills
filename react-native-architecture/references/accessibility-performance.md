# Performance Architecture — React Native / Expo

## JS Thread vs UI Thread

React Native has two main threads. Misusing them is the #1 source of jank.

| Thread | Runs | Rules |
|--------|------|-------|
| **JS thread** | React rendering, state updates, business logic | Keep < 100ms per frame; offload heavy work |
| **UI thread** | Animations, gestures, native views | Never block; all Reanimated worklets run here |
| **Native modules thread** | Async native calls | Storage, network — always async |

```ts
// Worklet = runs on UI thread, no bridge overhead
const gesture = Gesture.Pan().onUpdate((e) => {
  'worklet';
  translateX.value = e.translationX; // ✅ UI thread
});

// runOnJS bridges back to JS thread — use sparingly
const tapGesture = Gesture.Tap().onEnd(() => {
  'worklet';
  runOnJS(updateStore)(newValue); // ✅ only when you must touch JS state
});
```

---

## Hermes Engine

Hermes is enabled by default in Expo SDK 50+. Key implications:

```json
// app.json — confirm Hermes is on
{
  "expo": {
    "jsEngine": "hermes"
  }
}
```

- Use `hermes-profile-transformer` to read Hermes CPU profiles
- Avoid `eval()` — not supported in Hermes
- `console.log` in production bundles has measurable cost — strip with babel-plugin-transform-remove-console

```js
// babel.config.js
module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      ...(process.env.NODE_ENV === 'production' ? ['transform-remove-console'] : []),
    ],
  };
};
```

---

## Metro Bundler Optimisation

```js
// metro.config.js — full recommended config
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// SVG support
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts = [...config.resolver.sourceExts, 'svg'];

// Inline requires — defer module loading until first use (faster cold start)
config.transformer.inlineRequires = true;

module.exports = config;
```

### Bundle analysis
```bash
# Generate bundle stats
npx expo export --dump-sourcemap
npx react-native-bundle-visualizer
# or
npx expo export && npx source-map-explorer dist/_expo/static/js/ios/*.js
```

---

## App Startup Performance

### Splash screen — hold until ready, then hide
```tsx
// app/_layout.tsx
import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function boot() {
      // Fonts are embedded at build time via expo-font plugin in app.json.
      // No Font.loadAsync — fonts are ready immediately on launch.

      // Wait for Zustand stores to finish rehydrating
      await new Promise<void>((resolve) => {
        const unsub = useAuthStore.persist.onFinishHydration(resolve);
        if (useAuthStore.persist.hasHydrated()) { unsub(); resolve(); }
      });
    }
    boot().finally(() => {
      setReady(true);
      SplashScreen.hideAsync();
    });
  }, []);

  if (!ready) return null;
  return <Stack />;
}
```

### Lazy load heavy screens (expo-router)
```tsx
// expo-router handles code splitting per-route automatically.
// For manual lazy loading of a heavy component inside a screen,
// always pair React.lazy with a Suspense boundary:
import { Suspense, lazy } from 'react';

const HeavyChart = lazy(() => import('@/lib/presentation/components/HeavyChart'));

// In JSX:
<Suspense fallback={<ActivityIndicator />}>
  <HeavyChart data={data} />
</Suspense>
```

---

## Re-render Prevention

### Zustand selectors — never subscribe to whole store
```ts
// ❌ subscribes to entire store — re-renders on any change
const store = useAuthStore();

// ✅ re-renders only when token changes
const token = useAuthStore((s) => s.token);

// ✅ shallow equality for object/array slices
import { useShallow } from 'zustand/react/shallow';
const { user, token } = useAuthStore(useShallow((s) => ({ user: s.user, token: s.token })));
```

### Component memoization
```tsx
// Memoize list items — prevents re-render when parent re-renders
const FeedCard = React.memo(({ item }: { item: Post }) => {
  return <View>...</View>;
}, (prev, next) => prev.item.id === next.item.id && prev.item.updatedAt === next.item.updatedAt);

// Stable callbacks
const handlePress = useCallback(() => router.push(`/post/${item.id}`), [item.id]);

// Memoize derived data
const sorted = useMemo(() => [...posts].sort((a, b) => b.createdAt - a.createdAt), [posts]);
```

---

## FlatList Architecture

```tsx
// Reference renderItem outside JSX — avoids new function on each render
const renderItem = useCallback(({ item }: { item: Post }) => (
  <PostCard post={item} />
), []);

const keyExtractor = useCallback((item: Post) => item.id, []);

<FlatList
  data={posts}
  renderItem={renderItem}
  keyExtractor={keyExtractor}

  // Fixed height items — massive perf win (skips layout measurement)
  getItemLayout={(_, index) => ({ length: CARD_HEIGHT, offset: CARD_HEIGHT * index, index })}

  // Windowing
  windowSize={5}                    // render 5 screens worth of items
  initialNumToRender={10}
  maxToRenderPerBatch={8}
  updateCellsBatchingPeriod={50}

  // Memory
  removeClippedSubviews={true}      // unmount off-screen items on Android

  // Avoid unnecessary re-renders of the list itself
  extraData={selectedId}            // only pass values that should trigger re-render
/>
```

---

## Image Performance

```tsx
// Always use expo-image — not React Native Image
import { Image } from 'expo-image';

// blurhash placeholder while loading
<Image
  source={{ uri }}
  placeholder={{ blurhash: item.blurhash }}
  contentFit="cover"
  transition={200}
  cachePolicy="memory-disk"   // in-memory + disk cache
  style={styles.image}
/>

// Prefetch before navigation (same import, no duplicate needed)
await Image.prefetch([uri1, uri2]);
```

---

## Memory Management

```tsx
// Always clean up: subscriptions, timers, listeners, event emitters
useEffect(() => {
  const subscription = AppState.addEventListener('change', handleAppState);
  const networkUnsub = NetInfo.addEventListener(handleNetwork);
  const interval = setInterval(tick, 5000);

  return () => {
    subscription.remove();
    networkUnsub();
    clearInterval(interval);
  };
}, []);

// Release heavy refs on unmount
useEffect(() => {
  return () => {
    heavyDataRef.current = null;
    cacheRef.current?.clear();
  };
}, []);

// Cancel in-flight fetch on unmount
useEffect(() => {
  const controller = new AbortController();
  fetchData(controller.signal);
  return () => controller.abort();
}, [id]);
```

---

## Async Storage — Performance Notes

```ts
// Batch reads — one call is faster than many
const [token, prefs] = await Promise.all([
  AsyncStorage.getItem('token'),
  AsyncStorage.getItem('prefs'),
]);

// Use multiSet / multiGet for bulk operations
await AsyncStorage.multiSet([
  ['key1', 'value1'],
  ['key2', 'value2'],
]);

// Never store large blobs (> 2MB) — use expo-file-system instead
// Never call AsyncStorage synchronously — always await
```

---

## Profiling Tools

| Tool | What It Shows | How to Use |
|------|--------------|------------|
| React DevTools Profiler | Component render time, wasted renders | `npx react-devtools` |
| Flipper | Network, storage, layout, logs | Install Flipper desktop app |
| Expo Dev Tools | JS bundle size, reload times | Built into Expo Go / dev build |
| Android Studio Profiler | CPU, memory, network on Android | USB debug + Android Studio |
| Xcode Instruments | CPU, memory, GPU on iOS | Xcode → Product → Profile |
| Hermes Sampling Profiler | JS flame chart | Flipper → Hermes Debugger |

```ts
// Manual timing marks in code
performance.mark('render-start');
// ... expensive work
performance.mark('render-end');
performance.measure('render', 'render-start', 'render-end');
```

---

## Performance Checklist

```
Startup:
- [ ] SplashScreen held until store hydration complete (fonts are at build time — no wait needed)
- [ ] inlineRequires: true in metro.config.js
- [ ] transform-remove-console in production babel config
- [ ] No synchronous operations in module scope (top level await blocked)

Rendering:
- [ ] Zustand selectors — never whole store subscriptions
- [ ] List items wrapped in React.memo with custom comparator
- [ ] renderItem / keyExtractor defined outside JSX (useCallback)
- [ ] getItemLayout used for fixed-height lists
- [ ] FlatList windowSize, maxToRenderPerBatch tuned

Memory:
- [ ] All useEffect subscriptions cleaned up
- [ ] AbortController used for cancellable fetches
- [ ] expo-image used (not RN Image) with cachePolicy set
- [ ] Large data not stored in AsyncStorage

Bundle:
- [ ] Bundle analyzed — no unexpected large packages
- [ ] Dynamic imports for libraries only used on specific screens
```
