# Component Guide — React Native UI/UX

## Button System

```tsx
// Primary Button
const PrimaryButton = ({ title, onPress, loading, disabled, fullWidth = true }) => (
  <Pressable
    style={({ pressed }) => [
      styles.primary,
      fullWidth && { width: '100%' },
      (disabled || loading) && styles.disabled,
      pressed && styles.primaryPressed,
    ]}
    onPress={onPress}
    disabled={disabled || loading}
    accessible
    accessibilityRole="button"
    accessibilityState={{ disabled: disabled || loading }}
  >
    {loading
      ? <ActivityIndicator color="#fff" size="small" />
      : <Text style={styles.primaryLabel}>{title}</Text>
    }
  </Pressable>
);

// Secondary / Ghost Button
const SecondaryButton = ({ title, onPress }) => (
  <Pressable style={styles.secondary} onPress={onPress}>
    <Text style={styles.secondaryLabel}>{title}</Text>
  </Pressable>
);

// Icon Button
const IconButton = ({ name, onPress, size = 24, color }) => (
  <Pressable
    style={styles.iconButton}
    onPress={onPress}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    accessibilityRole="button"
  >
    <Icon name={name} size={size} color={color ?? colors.textPrimary} />
  </Pressable>
);

const styles = StyleSheet.create({
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  primaryPressed: { opacity: 0.85 },
  disabled: { backgroundColor: colors.border },
  primaryLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondary: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 12,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  secondaryLabel: { color: colors.primary, fontSize: 16, fontWeight: '600' },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
```

---

## Input Fields

```tsx
// Text Input with label and error state
const TextField = ({ label, error, ...props }) => {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldWrapper}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        style={[
          styles.input,
          focused && styles.inputFocused,
          error && styles.inputError,
        ]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.textSecondary}
        {...props}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  fieldWrapper: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '500', color: colors.textPrimary, marginBottom: 6 },
  input: {
    height: 52,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  inputFocused: { borderColor: colors.primary },
  inputError: { borderColor: colors.error },
  errorText: { fontSize: 13, color: colors.error, marginTop: 4 },
});
```

### Search Bar
```tsx
const SearchBar = ({ value, onChangeText, onClear, placeholder }) => (
  <View style={styles.searchContainer}>
    <Icon name="search" size={18} color={colors.textSecondary} style={styles.searchIcon} />
    <TextInput
      style={styles.searchInput}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder ?? 'Search...'}
      placeholderTextColor={colors.textSecondary}
      returnKeyType="search"
      clearButtonMode="never"
    />
    {value.length > 0 && (
      <Pressable onPress={onClear} hitSlop={8}>
        <Icon name="x-circle" size={18} color={colors.textSecondary} />
      </Pressable>
    )}
  </View>
);

const styles = StyleSheet.create({
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, color: colors.textPrimary },
});
```

---

## Avatar & Media

```tsx
// Avatar with initials fallback
const Avatar = ({ uri, name, size = 40 }) => {
  const [error, setError] = useState(false);
  const initials = name?.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();
  const bgColor = stringToColor(name); // deterministic color from name

  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bgColor }]}>
      {uri && !error
        ? <Image source={{ uri }} style={styles.avatarImage} onError={() => setError(true)} />
        : <Text style={[styles.avatarInitials, { fontSize: size * 0.38 }]}>{initials}</Text>
      }
    </View>
  );
};

// Responsive image with aspect ratio
const AspectImage = ({ uri, ratio = 16 / 9 }) => {
  const { width } = useWindowDimensions();
  return (
    <Image
      source={{ uri }}
      style={{ width, height: width / ratio }}
      resizeMode="cover"
    />
  );
};
```

---

## Badge & Chips

```tsx
// Notification badge
const Badge = ({ count, max = 99 }) => {
  if (!count) return null;
  const display = count > max ? `${max}+` : String(count);
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{display}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    minWidth: 18, height: 18,
    borderRadius: 9,
    backgroundColor: colors.error,
    alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});

// Filter chip
const Chip = ({ label, selected, onPress }) => (
  <Pressable
    style={[styles.chip, selected && styles.chipSelected]}
    onPress={onPress}
  >
    <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
      {label}
    </Text>
  </Pressable>
);

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1,
    borderColor: colors.border, marginRight: 8,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLabel: { fontSize: 14, color: colors.textPrimary },
  chipLabelSelected: { color: '#fff', fontWeight: '500' },
});
```

---

## Toast / Snackbar

```tsx
// Simple toast with Reanimated
const Toast = ({ message, type = 'info', visible, onHide }) => {
  const translateY = useSharedValue(-100);

  useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0);
      const timer = setTimeout(() => {
        translateY.value = withTiming(-100, { duration: 300 });
        setTimeout(onHide, 300);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [visible]);

  const toastColors = { info: colors.primary, success: colors.success, error: colors.error };
  const animStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  return (
    <Animated.View style={[styles.toast, { backgroundColor: toastColors[type] }, animStyle]}>
      <Text style={styles.toastText}>{message}</Text>
    </Animated.View>
  );
};
```

---

## Progress & Loading

```tsx
// Progress bar
const ProgressBar = ({ progress, color = colors.primary, height = 6 }) => (
  <View style={[styles.progressTrack, { height }]}>
    <Animated.View
      style={[
        styles.progressFill,
        { width: `${Math.min(100, progress * 100)}%`, backgroundColor: color, height }
      ]}
    />
  </View>
);

// Step indicator
const StepIndicator = ({ current, total }) => (
  <View style={styles.steps}>
    {Array.from({ length: total }).map((_, i) => (
      <View
        key={i}
        style={[
          styles.step,
          i < current && styles.stepDone,
          i === current && styles.stepActive,
        ]}
      />
    ))}
  </View>
);
```

---

## Modal Patterns

```tsx
// Confirmation dialog
const ConfirmDialog = ({ visible, title, message, onConfirm, onCancel }) => (
  <Modal visible={visible} transparent animationType="fade">
    <Pressable style={styles.overlay} onPress={onCancel}>
      <Pressable style={styles.dialog}>
        <Text style={styles.dialogTitle}>{title}</Text>
        <Text style={styles.dialogMessage}>{message}</Text>
        <View style={styles.dialogActions}>
          <SecondaryButton title="Cancel" onPress={onCancel} />
          <PrimaryButton title="Confirm" onPress={onConfirm} />
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  dialog: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
  },
  dialogTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  dialogMessage: { fontSize: 15, color: colors.textSecondary, marginBottom: 24 },
  dialogActions: { flexDirection: 'row', gap: 12 },
});
```

---

## Header Patterns

```tsx
// Animated collapsing header
const CollapsingHeader = ({ title, scrollY }) => {
  const headerHeight = interpolate(scrollY.value, [0, 80], [120, 60], Extrapolate.CLAMP);
  const titleSize = interpolate(scrollY.value, [0, 80], [28, 18], Extrapolate.CLAMP);

  const animStyle = useAnimatedStyle(() => ({
    height: headerHeight,
  }));
  const titleStyle = useAnimatedStyle(() => ({
    fontSize: titleSize,
  }));

  return (
    <Animated.View style={[styles.collapsingHeader, animStyle]}>
      <Animated.Text style={[styles.collapsingTitle, titleStyle]}>{title}</Animated.Text>
    </Animated.View>
  );
};
```

---

## Dividers & Separators

```tsx
// Horizontal rule
const Divider = ({ spacing = 0, color = colors.border }) => (
  <View style={{
    height: StyleSheet.hairlineWidth,
    backgroundColor: color,
    marginVertical: spacing,
  }} />
);

// Section separator for lists
const SectionSeparator = () => <View style={{ height: 8, backgroundColor: colors.background }} />;
```

---

## StyleSheet Best Practices

```tsx
// Always use StyleSheet.create for performance (styles are validated + cached)
const styles = StyleSheet.create({ ... });

// Use StyleSheet.flatten for merging in rare cases
const merged = StyleSheet.flatten([styles.base, conditional && styles.active]);

// Use StyleSheet.absoluteFillObject for overlay
const overlay = StyleSheet.absoluteFillObject; // { position:'absolute', top:0, left:0, right:0, bottom:0 }

// Never create styles inline in render (creates new object on every render)
// BAD:  style={{ margin: 16 }}
// GOOD: style={styles.container}
```
