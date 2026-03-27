# Accessibility & Performance — React Native UI/UX

## Accessibility (a11y)

### Core accessibility props

```tsx
// Every interactive element must have these
<Pressable
  accessible={true}
  accessibilityRole="button"           // button, link, image, checkbox, switch, tab, etc.
  accessibilityLabel="Delete message"  // What it IS (read by screen reader)
  accessibilityHint="Removes message from your inbox" // What it DOES
  accessibilityState={{
    disabled: isDisabled,
    checked: isChecked,    // for checkboxes
    selected: isSelected,  // for tabs/items
    expanded: isExpanded,  // for accordions
    busy: isLoading,
  }}
>
```

### Grouping related content
```tsx
// Group related elements to reduce screen reader noise
<View
  accessible={true}
  accessibilityLabel={`${name}, ${price}, ${availability}`}
>
  <Text>{name}</Text>
  <Text>{price}</Text>
  <Text>{availability}</Text>
</View>
```

### Images
```tsx
// Informative image
<Image
  source={{ uri }}
  accessibilityLabel="Profile photo of Jane Smith"
/>

// Decorative image (screen reader skips it)
<Image
  source={{ uri }}
  accessible={false}
  importantForAccessibility="no-hide-descendants"
/>
```

### Screen reader announcements
```tsx
import { AccessibilityInfo } from 'react-native';

// Announce dynamic changes (e.g., after form submit)
AccessibilityInfo.announceForAccessibility('Form submitted successfully');

// Check if screen reader is active
const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
useEffect(() => {
  AccessibilityInfo.isScreenReaderEnabled().then(setScreenReaderEnabled);
  const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderEnabled);
  return () => sub.remove();
}, []);
```

### Focus management
```tsx
import { findNodeHandle, AccessibilityInfo } from 'react-native';

const targetRef = useRef(null);

// Move focus to element after navigation/modal open
useEffect(() => {
  const handle = findNodeHandle(targetRef.current);
  if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
}, []);

<Text ref={targetRef}>Page loaded: Search Results</Text>
```

### Color contrast requirements

| Text Type | Minimum Ratio | Enhanced Ratio |
|-----------|--------------|----------------|
| Normal text (< 18pt) | 4.5:1 | 7:1 |
| Large text (≥ 18pt bold / ≥ 24pt) | 3:1 | 4.5:1 |
| UI components & icons | 3:1 | — |
| Placeholder text | 4.5:1 | — |

```ts
// Common accessible color pairs on white (#fff)
// Primary blue #0051CC    → 7.1:1 ✅ AAA
// Body text  #1A1A1A      → 17:1  ✅ AAA
// Secondary  #595959      → 7.1:1 ✅ AAA
// Muted      #767676      → 4.5:1 ✅ AA
// AVOID      #AAAAAA      → 2.3:1 ❌
```

### Reduce motion support
```tsx
import { AccessibilityInfo } from 'react-native';

const [reduceMotion, setReduceMotion] = useState(false);
useEffect(() => {
  AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
}, []);

// In animations: skip or use instant transitions when reduceMotion is true
const duration = reduceMotion ? 0 : 300;
```

### Minimum touch targets
```tsx
// hitSlop increases tappable area without changing visual size
<Pressable
  style={{ width: 24, height: 24 }}    // visual size (can be small)
  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} // tap area → 44x44
>
```

---

## Performance

### Re-render prevention

```tsx
// Memoize expensive components
const HeavyCard = React.memo(({ item }) => {
  return <View>{/* expensive render */}</View>;
}, (prev, next) => prev.item.id === next.item.id && prev.item.updatedAt === next.item.updatedAt);

// Stable callbacks
const handlePress = useCallback(() => {
  navigate('Detail', { id: item.id });
}, [item.id]);

// Stable computed values
const sortedItems = useMemo(
  () => [...items].sort((a, b) => b.createdAt - a.createdAt),
  [items]
);
```

### FlatList optimization

```tsx
<FlatList
  data={items}
  keyExtractor={(item) => item.id}
  renderItem={renderItem}

  // Windowing (only render what's visible + buffer)
  windowSize={5}
  maxToRenderPerBatch={8}
  updateCellsBatchingPeriod={50}
  initialNumToRender={12}

  // Skip re-renders when data hasn't changed
  removeClippedSubviews={Platform.OS === 'android'} // iOS handles it natively

  // If items have fixed height (huge perf win)
  getItemLayout={(_, index) => ({
    length: ITEM_HEIGHT,
    offset: ITEM_HEIGHT * index,
    index,
  })}

  // Avoid anonymous functions
  renderItem={renderItem}       // ✅ defined outside or memoized
  // renderItem={({ item }) => <Card />}  ❌ new function on each render
/>
```

### Image optimization

```tsx
// Use FastImage for caching + priority loading
import FastImage from 'react-native-fast-image';

<FastImage
  source={{
    uri: imageUrl,
    priority: FastImage.priority.normal,
    cache: FastImage.cacheControl.immutable,
  }}
  style={styles.image}
  resizeMode={FastImage.resizeMode.cover}
/>

// Prefetch images before navigating
await FastImage.preload([{ uri: imageUrl }]);

// Blur hash placeholder while loading
<FastImage
  source={{ uri: imageUrl }}
  defaultSource={require('./placeholder.png')}
/>
```

### Bundle & load time

```tsx
// Lazy load heavy screens
const HeavyScreen = React.lazy(() => import('./HeavyScreen'));

// Dynamic imports for large libraries
const loadHeavyLib = async () => {
  const { process } = await import('./heavyProcessor');
  return process(data);
};

// Inline requires (Metro bundler)
// metro.config.js
module.exports = {
  transformer: {
    inlineRequires: true, // defer module loading until first use
  },
};
```

### Avoid common performance pitfalls

```tsx
// ❌ Don't use ScrollView for long lists
<ScrollView>
  {items.map(item => <Item key={item.id} item={item} />)}
</ScrollView>

// ✅ Use FlatList / FlashList instead
<FlashList data={items} renderItem={renderItem} estimatedItemSize={80} />

// ❌ Don't nest VirtualizedLists
<FlatList renderItem={() => (
  <ScrollView> {/* causes warning + performance issues */}
    <FlatList ... />
  </ScrollView>
)} />

// ❌ Avoid heavy computations in render
const Component = ({ data }) => {
  const processed = processHeavyData(data); // runs on every render
  ...
};

// ✅ Memoize it
const Component = ({ data }) => {
  const processed = useMemo(() => processHeavyData(data), [data]);
  ...
};
```

### Reanimated worklets (UI thread animations)

```tsx
// Worklets run on UI thread - no JS bridge overhead
const panGesture = Gesture.Pan()
  .onUpdate((e) => {
    'worklet'; // mark as worklet
    translateX.value = e.translationX; // runs on UI thread directly
  });

// runOnJS to call JS from worklet
const showToast = () => setToastVisible(true); // JS function

const tapGesture = Gesture.Tap()
  .onEnd(() => {
    'worklet';
    runOnJS(showToast)(); // cross bridge only when needed
  });
```

---

## Memory Management

```tsx
// Always clean up subscriptions, timers, listeners
useEffect(() => {
  const sub = AppState.addEventListener('change', handleAppState);
  const timer = setInterval(tick, 1000);

  return () => {
    sub.remove();
    clearInterval(timer);
  };
}, []);

// Unsubscribe from navigation events
useEffect(() => {
  const unsubscribe = navigation.addListener('blur', onBlur);
  return unsubscribe;
}, [navigation]);

// Release large objects when screen unmounts
useEffect(() => {
  return () => {
    largeDataRef.current = null;
  };
}, []);
```

---

## Testing Accessibility

| Tool | Platform | How to Use |
|------|----------|------------|
| VoiceOver | iOS | Settings > Accessibility > VoiceOver, or triple-click side button |
| TalkBack | Android | Settings > Accessibility > TalkBack |
| Accessibility Inspector | iOS Simulator | Xcode > Open Developer Tool > Accessibility Inspector |
| React Native a11y audit | Both | `npx react-native-accessibility-audit` |

### Accessibility testing checklist

```
- [ ] All buttons have accessibilityLabel
- [ ] Images have labels or are marked decorative
- [ ] Form fields have labels
- [ ] Error messages are announced
- [ ] Loading states communicated (busy state or announcement)
- [ ] Color is not the only way to convey information
- [ ] App is usable with keyboard only (hardware)
- [ ] Focus order is logical (top-to-bottom, left-to-right)
- [ ] No content flashes more than 3 times per second
- [ ] Touch targets ≥ 44x44pt everywhere
- [ ] App works at 200% text size without content clipping
```

---

## Performance Monitoring

```tsx
// Measure component render time
import { Performance } from 'react-native';

const mark = (label) => Performance?.mark(label);
const measure = (name, start, end) => Performance?.measure(name, start, end);

// Flipper / React DevTools Profiler for deep analysis
// Systrace for native thread profiling:
// adb shell atrace --async_start -a com.yourapp sched gfx view

// Track JS FPS
import { PerformanceObserver } from 'react-native';
// Target: 60fps = 16ms per frame budget
// UI thread: 60fps for animations (non-negotiable)
// JS thread: aim for < 100ms for user interactions
```
