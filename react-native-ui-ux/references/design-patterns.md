# Design Patterns — React Native UI/UX

## Screen Layout Templates

### Feed / List Screen
```tsx
const FeedScreen = () => {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Sticky header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.screenTitle}>Feed</Text>
        <Pressable style={styles.iconButton}>
          <Icon name="bell" size={24} />
        </Pressable>
      </View>

      {/* Scrollable content */}
      <FlatList
        data={items}
        renderItem={({ item }) => <FeedCard item={item} />}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};
```

### Detail Screen (full-screen image header)
```tsx
const DetailScreen = () => {
  const scrollY = useSharedValue(0);
  const insets = useSafeAreaInsets();

  const headerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 200], [1, 0]),
  }));

  return (
    <View style={{ flex: 1 }}>
      <Animated.Image source={{ uri: imageUrl }} style={[styles.heroImage, headerStyle]} />
      <Animated.ScrollView
        onScroll={(e) => { scrollY.value = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      >
        <View style={styles.content}>
          {/* Content */}
        </View>
      </Animated.ScrollView>

      {/* Floating back button */}
      <Pressable style={[styles.backButton, { top: insets.top + 8 }]} onPress={goBack}>
        <Icon name="arrow-left" size={20} color="#fff" />
      </Pressable>
    </View>
  );
};
```

### Form / Onboarding Screen
```tsx
const FormScreen = () => {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, padding: 24 }}
      >
        {/* Form content */}
      </ScrollView>

      {/* Sticky CTA at bottom */}
      <View style={[styles.stickyFooter, { paddingBottom: insets.bottom + 16 }]}>
        <PrimaryButton title="Continue" onPress={handleSubmit} />
      </View>
    </KeyboardAvoidingView>
  );
};
```

---

## Navigation Patterns

### Tab bar with custom styling
```tsx
<Tab.Navigator
  screenOptions={({ route }) => ({
    tabBarIcon: ({ focused, color, size }) => {
      const icons = { Home: 'home', Search: 'search', Profile: 'user' };
      return <Icon name={icons[route.name]} size={size} color={color} />;
    },
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textSecondary,
    tabBarStyle: {
      height: 60,
      paddingBottom: 8,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
    headerShown: false,
  })}
/>
```

### Modal bottom sheet
```tsx
// Using @gorhom/bottom-sheet
import BottomSheet, { BottomSheetView } from '@gorhom/bottom-sheet';

const snapPoints = ['40%', '80%'];

<BottomSheet
  ref={bottomSheetRef}
  index={-1}  // hidden by default
  snapPoints={snapPoints}
  enablePanDownToClose
  backdropComponent={BottomSheetBackdrop}
>
  <BottomSheetView style={{ padding: 24 }}>
    {/* Content */}
  </BottomSheetView>
</BottomSheet>
```

### Stack header patterns
```tsx
// Custom header with gradient
<Stack.Screen
  name="Detail"
  options={{
    headerTransparent: true,
    headerTitle: '',
    headerLeft: () => (
      <Pressable onPress={navigation.goBack} hitSlop={8}>
        <Icon name="arrow-left" size={24} color="#fff" />
      </Pressable>
    ),
  }}
/>
```

---

## Interaction Patterns

### Pull to refresh
```tsx
const [refreshing, setRefreshing] = useState(false);

const onRefresh = useCallback(async () => {
  setRefreshing(true);
  await fetchData();
  setRefreshing(false);
}, []);

<FlatList
  refreshControl={
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={colors.primary}  // iOS
      colors={[colors.primary]}   // Android
    />
  }
/>
```

### Swipeable list item
```tsx
import { Swipeable } from 'react-native-gesture-handler';

const renderRightActions = (progress, dragX) => {
  const scale = dragX.interpolate({
    inputRange: [-80, 0], outputRange: [1, 0], extrapolate: 'clamp',
  });
  return (
    <Animated.View style={[styles.deleteAction, { transform: [{ scale }] }]}>
      <Pressable onPress={handleDelete} style={styles.deleteButton}>
        <Icon name="trash" size={20} color="#fff" />
      </Pressable>
    </Animated.View>
  );
};

<Swipeable renderRightActions={renderRightActions} overshootRight={false}>
  <ListItem item={item} />
</Swipeable>
```

### Skeleton loading
```tsx
import Animated, { useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const SkeletonBox = ({ width, height, borderRadius = 4 }) => {
  const opacity = useSharedValue(1);
  
  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.4, { duration: 800 }), -1, true
    );
  }, []);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[{ width, height, borderRadius, backgroundColor: '#E5E7EB' }, style]}
    />
  );
};
```

---

## Common Screen Patterns

### Onboarding (pager)
```tsx
import PagerView from 'react-native-pager-view';

const Onboarding = ({ onComplete }) => {
  const [page, setPage] = useState(0);
  const totalPages = 3;

  return (
    <View style={{ flex: 1 }}>
      <PagerView style={{ flex: 1 }} onPageSelected={(e) => setPage(e.nativeEvent.position)}>
        <OnboardingSlide key="1" title="Welcome" />
        <OnboardingSlide key="2" title="Features" />
        <OnboardingSlide key="3" title="Get Started" />
      </PagerView>

      {/* Dots indicator */}
      <View style={styles.dotsRow}>
        {Array.from({ length: totalPages }).map((_, i) => (
          <View key={i} style={[styles.dot, i === page && styles.dotActive]} />
        ))}
      </View>

      <PrimaryButton
        title={page === totalPages - 1 ? "Get Started" : "Next"}
        onPress={() => page === totalPages - 1 ? onComplete() : pagerRef.current.setPage(page + 1)}
      />
    </View>
  );
};
```

### Search with debounce
```tsx
const SearchScreen = () => {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);

  useEffect(() => {
    if (debouncedQuery) performSearch(debouncedQuery);
  }, [debouncedQuery]);

  return (
    <View style={{ flex: 1 }}>
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search..."
        autoFocus
        returnKeyType="search"
      />
      {/* Results */}
    </View>
  );
};
```

### Profile / Settings screen
```tsx
// Group settings into sections
const sections = [
  {
    title: 'Account',
    items: [
      { icon: 'user', label: 'Edit Profile', screen: 'EditProfile' },
      { icon: 'lock', label: 'Privacy', screen: 'Privacy' },
    ],
  },
  {
    title: 'Preferences',
    items: [
      { icon: 'moon', label: 'Dark Mode', type: 'toggle' },
      { icon: 'bell', label: 'Notifications', screen: 'Notifications' },
    ],
  },
];

<SectionList
  sections={sections}
  keyExtractor={(item) => item.label}
  renderSectionHeader={({ section }) => (
    <Text style={styles.sectionHeader}>{section.title}</Text>
  )}
  renderItem={({ item }) => <SettingsRow item={item} />}
/>
```

---

## Empty & Error States

```tsx
// Empty state component
const EmptyState = ({ icon, title, subtitle, action }) => (
  <View style={styles.emptyContainer}>
    <Icon name={icon} size={64} color={colors.textSecondary} />
    <Text style={styles.emptyTitle}>{title}</Text>
    <Text style={styles.emptySubtitle}>{subtitle}</Text>
    {action && <SecondaryButton title={action.label} onPress={action.onPress} />}
  </View>
);

// Usage
{items.length === 0 && (
  <EmptyState
    icon="inbox"
    title="No items yet"
    subtitle="Items you add will appear here"
    action={{ label: 'Add your first item', onPress: handleAdd }}
  />
)}
```

```tsx
// Error state with retry
const ErrorState = ({ onRetry }) => (
  <View style={styles.errorContainer}>
    <Icon name="alert-circle" size={48} color={colors.error} />
    <Text style={styles.errorTitle}>Something went wrong</Text>
    <Text style={styles.errorSubtitle}>Check your connection and try again</Text>
    <PrimaryButton title="Try Again" onPress={onRetry} />
  </View>
);
```

---

## Design Tokens Reference

```ts
export const tokens = {
  // Spacing (4pt grid)
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },

  // Border radius
  radius: { sm: 4, md: 8, lg: 12, xl: 16, full: 9999 },

  // Font sizes
  fontSize: { xs: 11, sm: 13, md: 15, base: 16, lg: 18, xl: 22, xxl: 28, display: 36 },

  // Font weights
  fontWeight: { regular: '400', medium: '500', semibold: '600', bold: '700' },

  // Shadows (iOS)
  shadow: {
    sm: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2 },
    md: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
    lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 16 },
  },

  // Elevation (Android)
  elevation: { sm: 2, md: 4, lg: 8 },
};
```
