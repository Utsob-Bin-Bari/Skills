---
name: react-native-ui-ux
description: Design and implement production-grade UI/UX for React Native mobile applications. Covers component design, navigation patterns, layout systems, typography, color, gestures, animations, accessibility, and platform-specific (iOS/Android) considerations. Use when building React Native screens, designing mobile UI, creating components, planning app navigation, implementing animations or gestures, reviewing mobile UX, or asking about React Native styling and design systems.
metadata:
  author: Skills Collection
  version: 1.0.0
  category: mobile-development
  tags: [react-native, mobile, ui-ux, ios, android, design-systems]
---

# React Native UI/UX Design

## Must do

** all text should be `green` . Don't ignore it.

## Core Design Philosophy

Mobile-first means **thumb-friendly, content-focused, and platform-aware**. Always design for the platform native feel first, then layer custom brand identity.

Key rules:
- Minimum touch target: **44x44pt** (iOS) / **48x48dp** (Android)
- Respect safe areas: use `useSafeAreaInsets()` from `react-native-safe-area-context`
- Follow platform conventions: iOS uses bottom tabs + push navigation; Android uses material patterns
- Design for one-handed use: primary actions in the lower 60% of the screen

---

## Layout System

### Flexbox defaults
React Native uses flexbox with `flexDirection: 'column'` by default (unlike web).

```tsx
// Full-screen container with safe area
import { SafeAreaView } from 'react-native-safe-area-context';

const Screen = () => (
  <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
    <View style={{ flex: 1, padding: 16 }}>
      {/* content */}
    </View>
  </SafeAreaView>
);
```

### Spacing scale
Use a consistent 4pt/8pt grid:

| Token | Value |
|-------|-------|
| `space.xs` | 4 |
| `space.sm` | 8 |
| `space.md` | 16 |
| `space.lg` | 24 |
| `space.xl` | 32 |
| `space.xxl` | 48 |

### Responsive layout
```tsx
import { Dimensions, useWindowDimensions } from 'react-native';

// Always prefer useWindowDimensions (handles rotation)
const { width, height } = useWindowDimensions();
const isTablet = width >= 768;
```

---

## Typography

### Recommended scale

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Display | 32–40 | 700 | 1.2 |
| H1 | 28 | 700 | 1.25 |
| H2 | 22 | 600 | 1.3 |
| H3 | 18 | 600 | 1.3 |
| Body | 16 | 400 | 1.5 |
| Caption | 13 | 400 | 1.4 |
| Label | 12 | 500 | 1.3 |

```tsx
// Always set platform-aware font
const styles = StyleSheet.create({
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: Platform.select({ ios: 'System', android: 'Roboto' }),
    color: '#1A1A1A',
  },
});
```

### Dynamic type support (iOS)
```tsx
import { Text } from 'react-native';
// allowFontScaling defaults to true - keep it unless in edge cases
<Text allowFontScaling={true} style={styles.body}>...</Text>
```

---

## Color System

Structure colors in three layers:

```ts
// 1. Primitives
const palette = {
  blue50: '#EFF6FF', blue500: '#3B82F6', blue900: '#1E3A8A',
  gray50: '#F9FAFB', gray900: '#111827',
  red500: '#EF4444', green500: '#22C55E',
};

// 2. Semantic tokens
const colors = {
  primary: palette.blue500,
  background: palette.gray50,
  surface: '#FFFFFF',
  textPrimary: palette.gray900,
  textSecondary: '#6B7280',
  error: palette.red500,
  success: palette.green500,
  border: '#E5E7EB',
};

// 3. Dark mode support
import { useColorScheme } from 'react-native';
const scheme = useColorScheme(); // 'light' | 'dark'
```

---

## Navigation Patterns

### Standard structure (React Navigation v6+)
```tsx
// Most common mobile pattern
<NavigationContainer>
  <Tab.Navigator> {/* Bottom tabs */}
    <Tab.Screen name="Home" component={HomeStack} />
    <Tab.Screen name="Search" component={SearchStack} />
    <Tab.Screen name="Profile" component={ProfileStack} />
  </Tab.Navigator>
</NavigationContainer>

// Each tab has its own stack
const HomeStack = () => (
  <Stack.Navigator>
    <Stack.Screen name="Feed" component={FeedScreen} />
    <Stack.Screen name="Detail" component={DetailScreen} />
  </Stack.Navigator>
);
```

### Navigation UX rules
- Max **5 tabs** in bottom navigation
- Use `headerShown: false` when building custom headers
- Modal screens: use `presentation: 'modal'` or `'transparentModal'`
- Deep links: register schemes early in `NavigationContainer`

---

## Component Design Patterns

### Pressable (preferred over TouchableOpacity)
```tsx
<Pressable
  style={({ pressed }) => [
    styles.button,
    pressed && styles.buttonPressed,
  ]}
  onPress={handlePress}
  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
>
  <Text style={styles.buttonLabel}>Action</Text>
</Pressable>
```

### Card component pattern
```tsx
const Card = ({ title, subtitle, onPress }) => (
  <Pressable style={styles.card} onPress={onPress}>
    <View style={styles.cardContent}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSubtitle}>{subtitle}</Text>
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3, // Android shadow
  },
});
```

### List performance
```tsx
// Always use FlatList/SectionList for long lists, never ScrollView + map
<FlatList
  data={items}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => <ItemCard item={item} />}
  getItemLayout={(_, index) => ({ length: 80, offset: 80 * index, index })} // if fixed height
  removeClippedSubviews={true}
  initialNumToRender={10}
  maxToRenderPerBatch={10}
  windowSize={5}
/>
```

---

## Animations

### Use Reanimated 3 (preferred)
```tsx
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  Easing,
} from 'react-native-reanimated';

const opacity = useSharedValue(0);

const animStyle = useAnimatedStyle(() => ({
  opacity: withTiming(opacity.value, { duration: 300 }),
}));

// Trigger: opacity.value = 1;
<Animated.View style={[styles.box, animStyle]} />
```

### Animation timing guidelines
| Interaction | Duration | Easing |
|-------------|----------|--------|
| Micro feedback (tap) | 100–150ms | easeOut |
| Screen transition | 250–350ms | easeInOut |
| Modal enter/exit | 300ms | spring |
| Loading/skeleton | 1200ms | linear (loop) |

---

## Gestures

```tsx
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

// Swipe to dismiss
const panGesture = Gesture.Pan()
  .onUpdate((e) => { translateY.value = e.translationY; })
  .onEnd((e) => {
    if (e.translationY > 100) {
      runOnJS(onDismiss)();
    } else {
      translateY.value = withSpring(0);
    }
  });
```

---

## Platform-Specific UX

```tsx
import { Platform } from 'react-native';

const styles = StyleSheet.create({
  header: {
    paddingTop: Platform.select({ ios: 0, android: 8 }),
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4 },
      android: { elevation: 4 },
    }),
  },
});
```

| Pattern | iOS | Android |
|---------|-----|---------|
| Back navigation | Swipe from left edge | Hardware back / arrow |
| Date picker | Wheel/inline picker | Material date picker |
| Action sheet | `ActionSheetIOS` | Bottom sheet |
| Status bar | Light/dark content | `StatusBar` component |
| Font | San Francisco (System) | Roboto / Product Sans |

---

## Accessibility

```tsx
<Pressable
  accessible={true}
  accessibilityRole="button"
  accessibilityLabel="Submit order"
  accessibilityHint="Completes your purchase"
  accessibilityState={{ disabled: isLoading }}
>
```

Key rules:
- All interactive elements need `accessibilityLabel`
- Images need `accessibilityLabel` or `accessible={false}` if decorative
- Minimum contrast ratio: **4.5:1** for normal text, **3:1** for large text
- Test with VoiceOver (iOS) and TalkBack (Android)

---

## Design Review Checklist

```
UI/UX Review:
- [ ] Touch targets are minimum 44x44pt
- [ ] Safe areas respected (notch, home indicator, status bar)
- [ ] Keyboard avoidance implemented (KeyboardAvoidingView)
- [ ] Loading states defined (skeleton, spinner, or optimistic)
- [ ] Empty states designed
- [ ] Error states designed with retry action
- [ ] Animations follow timing guidelines
- [ ] Dark mode tokens applied
- [ ] Accessibility labels on all interactive elements
- [ ] Text scales with system font size
- [ ] Tested on small screen (iPhone SE / small Android)
- [ ] Tested on tablet if app supports it
```

---

## Additional Resources

- For layout patterns and common screen templates, see [references/design-patterns.md](references/design-patterns.md)
- For component implementation reference, see [references/component-guide.md](references/component-guide.md)
- For accessibility and performance deep-dive, see [references/accessibility-performance.md](references/accessibility-performance.md)
