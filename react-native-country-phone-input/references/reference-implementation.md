# Reference implementation — verbatim source

> Every block below is quoted **verbatim** from `apps/mobile` (a production booking
> app). Use this file when you want exact parity with the source app. For a portable,
> zero-dependency version, use `references/country-phone-input.tsx` instead.

Files involved:

| File | Role |
| --- | --- |
| `lib/constants/phone.const.ts` | `PhoneCountry` type + `PHONE_COUNTRIES` (245 entries: name / isoCode / callingCode / flag emoji) |
| `lib/ui/phone-input.ui.tsx` | `CountryPickerModal` (private) + `PhoneInput` + `FormPhoneInput` |
| `lib/utils/phone.utils.ts` | `isoCodeToCallingCode`, UK E.164 helpers |
| `lib/ui/centered-placeholder.ui.tsx` | vertically-centred fake placeholder overlay |
| `lib/ui/bottom-sheet.ui.tsx` | `@gorhom/bottom-sheet` wrapper + re-exports |
| `lib/validations/auth/sign-up.validation.ts` | zod rules for `countryCode` + `phoneNumber` |
| `lib/hooks/auth/use-sign-up.hook.ts` | converts iso → calling code at submit time |

Note: `lib/ui/input.ui.tsx` (the generic `Input`) contains **no** country logic. It is the
sibling component whose visual language `PhoneInput` copies — same 56px row, 8px radius,
1px border, `CenteredPlaceholder`, label + `*`, error slot. Keep the two in sync.

---

## `lib/ui/phone-input.ui.tsx`

```tsx
import { ArrowDown01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import React, { useMemo, useState } from 'react';
import { type Control, Controller, type FieldValues, type Path, type RegisterOptions } from 'react-hook-form';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { PHONE_COUNTRIES, type PhoneCountry } from '~/lib/constants/phone.const';
import { useTheme } from '~/lib/contexts';
import { GlobalTextStyles } from '~/lib/styles/global-text.style';
import { BottomSheet, BottomSheetFlatList, BottomSheetTextInput } from './bottom-sheet.ui';
import { CenteredPlaceholder } from './centered-placeholder.ui';
import { Text } from './text.ui';

const { ...inputFontStyle } = GlobalTextStyles.bodyRegular;

type CountryPickerModalProps = {
	open: boolean;
	setOpen: (open: boolean) => void;
	selectedCode: string;
	onSelect: (country: PhoneCountry) => void;
};

const CountryPickerModal: React.FC<CountryPickerModalProps> = ({ open, setOpen, selectedCode, onSelect }) => {
	const { theme } = useTheme();
	const [query, setQuery] = useState('');

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return PHONE_COUNTRIES;
		return PHONE_COUNTRIES.filter((c) => c.name.toLowerCase().includes(q));
	}, [query]);

	const handleClose = () => {
		setQuery('');
		setOpen(false);
	};

	const handleSelect = (country: PhoneCountry) => {
		setQuery('');
		onSelect(country);
		setOpen(false);
	};

	return (
		<BottomSheet
			open={open}
			setOpen={(val) => {
				if (!val) handleClose();
			}}
		>
			{/* Header */}
			<View style={[pickerStyles.header, { borderBottomColor: theme.colors.inputBorder }]}>
				<Text textThemeName="title1Bold" style={{ color: theme.colors.textHighlight }}>
					Select Country
				</Text>
				<TouchableOpacity onPress={handleClose} hitSlop={12} style={pickerStyles.closeBtn}>
					<Text textThemeName="bodySemiBold" style={{ color: theme.colors.textMuted }}>
						✕
					</Text>
				</TouchableOpacity>
			</View>

			{/* Search */}
			<View style={pickerStyles.searchWrapper}>
				<View
					style={[
						pickerStyles.searchRow,
						{
							backgroundColor: theme.colors.inputBackground,
							borderColor: theme.colors.inputBorder,
						},
					]}
				>
					<HugeiconsIcon
						icon={Search01Icon}
						size={15}
						strokeWidth={1.5}
						color={theme.colors.inputIconColor}
					/>
					<View style={pickerStyles.searchBox}>
						<BottomSheetTextInput
							value={query}
							onChangeText={setQuery}
							placeholder=""
							placeholderTextColor={theme.colors.inputPlaceholder}
							style={[inputFontStyle, pickerStyles.searchInput, { color: theme.colors.inputText }]}
							autoCorrect={false}
							selectionColor={theme.colors.inputText}
							cursorColor={theme.colors.inputText}
						/>
						<CenteredPlaceholder visible={!query} text="Search country…" left={0} right={0} />
					</View>
				</View>
			</View>

			{/* List */}
			<BottomSheetFlatList
				data={filtered}
				keyExtractor={(item) => item.isoCode}
				keyboardShouldPersistTaps="handled"
				showsVerticalScrollIndicator={false}
				contentContainerStyle={pickerStyles.listContent}
				ListEmptyComponent={
					<View style={pickerStyles.emptyState}>
						<Text textThemeName="title1Bold" style={pickerStyles.emptyStateEmoji}>
							🔍
						</Text>
						<Text textThemeName="bodySemiBold" style={{ color: theme.colors.textHighlight }}>
							No results for "{query}"
						</Text>
						<Text
							textThemeName="bodyRegular"
							style={{ color: theme.colors.textMuted, textAlign: 'center' }}
						>
							Try a different country name
						</Text>
					</View>
				}
				ItemSeparatorComponent={() => (
					<View style={[pickerStyles.separator, { backgroundColor: theme.colors.inputBorder }]} />
				)}
				renderItem={({ item }) => {
					const isSelected = item.callingCode === selectedCode;
					return (
						<TouchableOpacity
							style={[
								pickerStyles.row,
								isSelected && { backgroundColor: theme.colors.toggleInactiveBackground },
							]}
							onPress={() => handleSelect(item)}
							activeOpacity={0.65}
						>
							<Text style={pickerStyles.flag}>{item.flag}</Text>
							<Text
								textThemeName="bodyRegular"
								style={{ color: theme.colors.inputText, flex: 1 }}
								numberOfLines={1}
							>
								{item.name}
							</Text>
							<Text textThemeName="captionRegular" style={{ color: theme.colors.textMuted }}>
								{item.callingCode}
							</Text>
						</TouchableOpacity>
					);
				}}
			/>
		</BottomSheet>
	);
};

const pickerStyles = StyleSheet.create({
	header: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
	},
	closeBtn: {
		width: 28,
		height: 28,
		alignItems: 'center',
		justifyContent: 'center',
	},
	searchWrapper: {
		paddingHorizontal: 16,
		paddingVertical: 12,
	},
	searchRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		height: 42,
		borderRadius: 8,
		borderWidth: 1,
		paddingHorizontal: 12,
	},
	searchBox: {
		flex: 1,
		alignSelf: 'stretch',
		position: 'relative',
		justifyContent: 'center',
	},
	searchInput: {
		flex: 1,
		height: '100%',
		includeFontPadding: false,
	},
	listContent: {
		paddingBottom: 24,
	},
	separator: {
		height: StyleSheet.hairlineWidth,
		marginLeft: 52,
	},
	row: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingVertical: 11,
		paddingHorizontal: 16,
		gap: 12,
	},
	flag: {
		fontSize: 22,
		lineHeight: 28,
		width: 28,
		textAlign: 'center',
		includeFontPadding: false,
	},
	emptyState: {
		alignItems: 'center',
		justifyContent: 'center',
		paddingVertical: 48,
		paddingHorizontal: 24,
		gap: 8,
	},
	emptyStateEmoji: {
		fontSize: 36,
		lineHeight: 44,
		includeFontPadding: false,
	},
});

export type PhoneInputProps = {
	label?: string;
	value: string;
	isoCode: string;
	onChangeText: (text: string) => void;
	onChangeIsoCode: (isoCode: string) => void;
	placeholder?: string;
	required?: boolean;
	error?: string;
	height?: number;
	borderOutlineColor?: string;
	borderBottomWidth?: number;
	borderBottomColor?: string;
	paddingBottom?: number;
};

export const PhoneInput: React.FC<PhoneInputProps> = ({
	label,
	value,
	isoCode,
	onChangeText,
	onChangeIsoCode,
	placeholder = 'Phone number',
	required = false,
	error = '',
	height = 56,
	borderOutlineColor = undefined,
	borderBottomWidth = 0,
	borderBottomColor = undefined,
	paddingBottom = 15,
}: PhoneInputProps) => {
	const { theme } = useTheme();
	const [sheetOpen, setSheetOpen] = useState(false);

	const selected = PHONE_COUNTRIES.find((c) => c.isoCode === isoCode) ?? PHONE_COUNTRIES[0]!;
	const borderBottomColorValue = borderBottomColor ?? theme.colors.inputBottomBorder;
	const paddingVertical = height <= 48 ? 10 : 16;

	return (
		<View
			style={[
				phoneStyles.container,
				{
					paddingBottom,
					borderBottomWidth,
					borderBottomColor: borderBottomColorValue,
				},
			]}
		>
			{label ? (
				<Text textThemeName="bodyMedium" style={{ color: theme.colors.textInputLabelColor }}>
					{label}
					{required ? (
						<Text textThemeName="bodyMedium" style={{ color: theme.colors.textInputLabelColor }}>
							*
						</Text>
					) : null}
				</Text>
			) : null}

			<View
				style={[
					phoneStyles.inputRow,
					{
						height,
						backgroundColor: theme.colors.inputBackground,
						borderColor: borderOutlineColor ?? theme.colors.inputBorder,
					},
				]}
			>
				{/* Country selector */}
				<TouchableOpacity
					style={[
						phoneStyles.countrySelector,
						{ borderRightColor: theme.colors.inputBorder, paddingVertical },
					]}
					onPress={() => setSheetOpen(true)}
					activeOpacity={0.7}
				>
					<Text style={phoneStyles.flag}>{selected.flag}</Text>
					<Text textThemeName="bodyRegular" style={{ color: theme.colors.inputText }} numberOfLines={1}>
						{selected.callingCode}
					</Text>
					<HugeiconsIcon
						icon={ArrowDown01Icon}
						size={14}
						strokeWidth={1.5}
						color={theme.colors.inputIconColor}
					/>
				</TouchableOpacity>

				{/* Number input */}
				<View style={phoneStyles.inputBox}>
					<TextInput
						value={value}
						onChangeText={onChangeText}
						placeholder=""
						placeholderTextColor={theme.colors.inputPlaceholder}
						keyboardType="phone-pad"
						style={[
							inputFontStyle,
							phoneStyles.textInput,
							{
								height,
								color: theme.colors.inputText,
								paddingVertical,
							},
						]}
						selectionColor={theme.colors.inputText}
						cursorColor={theme.colors.inputText}
					/>
					<CenteredPlaceholder visible={!value} text={placeholder} left={12} right={12} />
				</View>
			</View>

			{error ? (
				<Text
					textThemeName="bodyRegular"
					style={{
						color: theme.colors.error,
						...(borderOutlineColor === 'transparent' && { marginLeft: 16, marginTop: -10 }),
					}}
				>
					{error}
				</Text>
			) : null}

			<CountryPickerModal
				open={sheetOpen}
				setOpen={setSheetOpen}
				selectedCode={selected.callingCode}
				onSelect={(country) => {
					onChangeIsoCode(country.isoCode);
				}}
			/>
		</View>
	);
};

const phoneStyles = StyleSheet.create({
	container: {
		width: '100%',
		gap: 10,
	},
	inputRow: {
		flexDirection: 'row',
		alignItems: 'stretch',
		borderWidth: 1,
		borderRadius: 8,
		overflow: 'hidden',
	},
	countrySelector: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
		paddingHorizontal: 10,
		borderRightWidth: StyleSheet.hairlineWidth,
	},
	flag: {
		fontSize: 20,
		lineHeight: 25,
		includeFontPadding: false,
		textAlignVertical: 'center',
	},
	inputBox: {
		flex: 1,
		alignSelf: 'stretch',
		position: 'relative',
		justifyContent: 'center',
	},
	textInput: {
		flex: 1,
		paddingHorizontal: 12,
		borderWidth: 0,
		includeFontPadding: false,
	},
});

type FormPhoneInputProps<T extends FieldValues> = {
	control: Control<T>;
	digitsName: Path<T>;
	isoCodeName: Path<T>;
	rules?: RegisterOptions<T>;
} & Omit<PhoneInputProps, 'value' | 'isoCode' | 'onChangeText' | 'onChangeIsoCode'>;

export const FormPhoneInput = <T extends FieldValues>({
	control,
	digitsName,
	isoCodeName,
	rules,
	...inputProps
}: FormPhoneInputProps<T>): React.ReactElement => {
	return (
		<Controller
			control={control}
			name={digitsName}
			rules={rules}
			render={({ field: { value, onChange }, fieldState: { error } }) => (
				<Controller
					control={control}
					name={isoCodeName}
					render={({ field: { value: code, onChange: onCodeChange } }) => (
						<PhoneInput
							{...inputProps}
							value={(value as string) ?? ''}
							isoCode={(code as string) ?? 'GB'}
							onChangeText={onChange}
							onChangeIsoCode={onCodeChange}
							error={error?.message ?? inputProps.error ?? ''}
						/>
					)}
				/>
			)}
		/>
	);
};
```

---

## `lib/utils/phone.utils.ts`

```ts
import { PHONE_COUNTRIES } from '~/lib/constants/phone.const';

const normalise = (value: string) => value.replace(/[\s\-().]/g, '');

export const isoCodeToCallingCode = (isoCode: string): string =>
	PHONE_COUNTRIES.find((c) => c.isoCode === isoCode)?.callingCode ?? isoCode;

export const toE164UK = (value: string): string => {
	const cleaned = normalise(value);
	if (cleaned.startsWith('07')) return '+44' + cleaned.slice(1);
	if (cleaned.startsWith('00447')) return '+44' + cleaned.slice(4);
	return cleaned;
};
const UK_MOBILE_REGEX = /^(07\d{9}|\+447\d{9}|00447\d{9})$/;

export const isValidUKPhoneNumber = (value: string): boolean => UK_MOBILE_REGEX.test(normalise(value));

export const UK_PHONE_ERROR_MESSAGE = 'Enter a valid UK mobile number (e.g. 079** ****** or +4479** ******)';
```

---

## `lib/ui/centered-placeholder.ui.tsx`

```tsx
import { Text as RNText, View } from 'react-native';
import { useTheme } from '~/lib/contexts';
import { GlobalTextStyles } from '~/lib/styles/global-text.style';
const { lineHeight: _lineHeight, ...inputFontStyle } = GlobalTextStyles.bodyRegular;

type Props = {
	text?: string;
	visible: boolean;
	left?: number;
	right?: number;
	color?: string;
};

export const CenteredPlaceholder = ({ text, visible, left = 16, right = 16, color }: Props) => {
	const { theme } = useTheme();
	if (!visible || !text) return null;
	return (
		<View
			pointerEvents="none"
			style={{ position: 'absolute', left, right, top: 0, bottom: 0, justifyContent: 'center' }}
		>
			<RNText numberOfLines={1} style={[inputFontStyle, { color: color ?? theme.colors.inputPlaceholder }]}>
				{text}
			</RNText>
		</View>
	);
};
```

---

## `lib/ui/bottom-sheet.ui.tsx`

```tsx
import {
	BottomSheetBackdrop,
	BottomSheetFlatList,
	BottomSheetModal,
	BottomSheetTextInput,
	BottomSheetView,
	type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/lib/contexts';

export { BottomSheetFlatList, BottomSheetTextInput, BottomSheetView };

export interface BottomSheetProps {
	open: boolean;
	setOpen: (open: boolean) => void;
	height?: string | number;
	children: React.ReactNode;
}

export const BottomSheet = ({ open, setOpen, height = '85%', children }: BottomSheetProps) => {
	const { theme } = useTheme();
	const { top } = useSafeAreaInsets();
	const ref = useRef<BottomSheetModal>(null);
	const isOpenRef = useRef(false);

	useEffect(() => {
		if (open && !isOpenRef.current) {
			isOpenRef.current = true;
			ref.current?.present();
		} else if (!open && isOpenRef.current) {
			isOpenRef.current = false;
			ref.current?.dismiss();
		}
	}, [open]);

	const renderBackdrop = useCallback(
		(props: BottomSheetBackdropProps) => (
			<BottomSheetBackdrop
				{...props}
				appearsOnIndex={0}
				disappearsOnIndex={-1}
				pressBehavior="close"
				style={[props.style, { backgroundColor: theme.colors.surface }]}
			/>
		),
		[theme.colors.surface]
	);

	return (
		<BottomSheetModal
			ref={ref}
			snapPoints={[height]}
			enableDynamicSizing={false}
			topInset={top}
			onDismiss={() => {
				isOpenRef.current = false;
				setOpen(false);
			}}
			enablePanDownToClose
			backdropComponent={renderBackdrop}
			backgroundStyle={{ backgroundColor: theme.colors.surface }}
			handleIndicatorStyle={{ backgroundColor: theme.colors.inputBorder }}
		>
			{children}
		</BottomSheetModal>
	);
};
```

---

## `lib/constants/phone.const.ts` (head only)

Full file: `references/phone-countries.const.ts` — 245 entries, alphabetical by name.

```ts
export interface PhoneCountry {
	name: string;
	isoCode: string;
	callingCode: string;
	flag: string;
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
	{ name: 'Afghanistan', isoCode: 'AF', callingCode: '+93', flag: '🇦🇫' },
	{ name: 'Albania', isoCode: 'AL', callingCode: '+355', flag: '🇦🇱' },
	{ name: 'Algeria', isoCode: 'DZ', callingCode: '+213', flag: '🇩🇿' },
	// … 245 entries total, alphabetical by name
	{ name: 'United Kingdom', isoCode: 'GB', callingCode: '+44', flag: '🇬🇧' },
	{ name: 'United States', isoCode: 'US', callingCode: '+1', flag: '🇺🇸' },
	{ name: 'Zimbabwe', isoCode: 'ZW', callingCode: '+263', flag: '🇿🇼' },
];
```

---

## Consumers in the source app

`lib/screens/auth/sign-up.screen.tsx` — borderless variant, sits in a bordered form card
alongside `FormInput` siblings:

```tsx
<FormPhoneInput
	control={control}
	digitsName="phoneNumber"
	isoCodeName="countryCode"
	placeholder="Phone number"
	borderOutlineColor="transparent"
	paddingBottom={0}
	borderBottomWidth={1}
	borderBottomColor={theme.colors.inputBorder}
/>
```

`lib/screens/auth/oauth-complete.screen.tsx` uses the identical block.

`lib/validations/auth/sign-up.validation.ts` — note `countryCode` holds the **ISO code**,
and the leading `0` is stripped from the national number:

```ts
countryCode: z.string().min(1, 'Country is required'),
phoneNumber: z
	.string()
	.trim()
	.transform((val) => (val.startsWith('0') ? val.slice(1) : val))
	.pipe(
		z
			.string()
			.min(1, 'Phone number is required')
			.refine((val) => /^\d+$/.test(val), 'Phone number must contain digits only')
			.refine((val) => /^\d{9,10}$/.test(val), 'Phone number must be 9 or 10 digits')
	),
```

`lib/hooks/auth/use-sign-up.hook.ts` — ISO → calling code happens **only at submit**:

```ts
mutation.mutate({
	// …
	phone: data.phoneNumber,
	countryCode: isoCodeToCallingCode(data.countryCode),
	// …
});
```

`app/_layout.tsx` — the sheet requires the gorhom provider above it:

```tsx
<BottomSheetModalProvider>
	{/* …app… */}
</BottomSheetModalProvider>
```

## Theme keys consumed

If you port the verbatim version, your `useTheme().theme.colors` must supply:

`inputBackground`, `inputBorder`, `inputBottomBorder`, `inputText`, `inputPlaceholder`,
`inputIconColor`, `textInputLabelColor`, `textHighlight`, `textMuted`,
`toggleInactiveBackground`, `error`, `surface`.

And `GlobalTextStyles` must supply the `textThemeName` values: `bodyRegular`,
`bodyMedium`, `bodySemiBold`, `captionRegular`, `title1Bold`.
