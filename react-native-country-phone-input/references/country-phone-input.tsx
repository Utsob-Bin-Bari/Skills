/**
 * CountryPhoneInput — portable phone number field with country code + flag picker.
 *
 * Ported from apps/mobile `lib/ui/phone-input.ui.tsx`, stripped of all
 * project-specific dependencies so it can be dropped into ANY React Native / Expo app.
 *
 * Dependencies: react-native + react only.
 *   - No @gorhom/bottom-sheet   (uses RN `Modal`)
 *   - No @hugeicons/*           (uses text chevron / magnifier glyphs)
 *   - No theme context          (accepts a `colors` prop, has sensible defaults)
 *   - No custom Text component  (uses RN `Text`)
 *   - react-hook-form is OPTIONAL — only needed for the `FormCountryPhoneInput` export
 *     at the bottom of this file. Delete that block if you don't use RHF.
 *
 * Companion file: `phone-countries.const.ts` (the 245-entry dataset).
 *
 * Improvements over the source app's original (deliberate — see SKILL.md §6):
 *   - search matches country name, calling code AND ISO code (original: name only)
 *   - selected-row highlight compares isoCode, not callingCode, so +44 no longer
 *     highlights Guernsey / Isle of Man / Jersey when the UK is selected
 *   - `fallbackIsoCode` prop instead of silently falling back to PHONE_COUNTRIES[0]
 *     (Afghanistan)
 */

import React, { useMemo, useState } from 'react';
import {
	FlatList,
	Modal,
	Pressable,
	StyleSheet,
	Text,
	TextInput,
	TouchableOpacity,
	View,
	type TextStyle,
} from 'react-native';
import { PHONE_COUNTRIES, type PhoneCountry } from './phone-countries.const';

/* ------------------------------------------------------------------ *
 * Theme
 * ------------------------------------------------------------------ */

export type CountryPhoneInputColors = {
	background: string;
	border: string;
	text: string;
	placeholder: string;
	label: string;
	muted: string;
	icon: string;
	selectedRow: string;
	error: string;
	sheetBackground: string;
	backdrop: string;
};

const DEFAULT_COLORS: CountryPhoneInputColors = {
	background: '#FFFFFF',
	border: '#E2E4E9',
	text: '#0F1115',
	placeholder: '#9AA0A6',
	label: '#3C4043',
	muted: '#6B7280',
	icon: '#6B7280',
	selectedRow: '#F1F3F5',
	error: '#DC2626',
	sheetBackground: '#FFFFFF',
	backdrop: 'rgba(0,0,0,0.4)',
};

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

export const isoCodeToCallingCode = (isoCode: string): string =>
	PHONE_COUNTRIES.find((c) => c.isoCode === isoCode)?.callingCode ?? isoCode;

/** Strips spaces, dashes, dots, parens, and one leading national 0. */
export const normaliseNationalNumber = (value: string): string => {
	const cleaned = value.replace(/[\s\-().]/g, '');
	return cleaned.startsWith('0') ? cleaned.slice(1) : cleaned;
};

/** `('GB', '07123456789')` → `'+447123456789'` */
export const toE164 = (isoCode: string, nationalNumber: string): string =>
	`${isoCodeToCallingCode(isoCode)}${normaliseNationalNumber(nationalNumber)}`;

/* ------------------------------------------------------------------ *
 * Fake placeholder — keeps text vertically centred on Android
 * ------------------------------------------------------------------ */

const CenteredPlaceholder = ({
	text,
	visible,
	left = 16,
	right = 16,
	color,
	fontStyle,
}: {
	text?: string;
	visible: boolean;
	left?: number;
	right?: number;
	color: string;
	fontStyle?: TextStyle;
}) => {
	if (!visible || !text) return null;
	return (
		<View
			pointerEvents="none"
			style={{ position: 'absolute', left, right, top: 0, bottom: 0, justifyContent: 'center' }}
		>
			<Text numberOfLines={1} style={[styles.baseFont, fontStyle, { color }]}>
				{text}
			</Text>
		</View>
	);
};

/* ------------------------------------------------------------------ *
 * Picker modal
 * ------------------------------------------------------------------ */

type CountryPickerModalProps = {
	open: boolean;
	setOpen: (open: boolean) => void;
	selectedIsoCode: string;
	onSelect: (country: PhoneCountry) => void;
	colors: CountryPhoneInputColors;
	countries: PhoneCountry[];
	title?: string;
	searchPlaceholder?: string;
};

const CountryPickerModal: React.FC<CountryPickerModalProps> = ({
	open,
	setOpen,
	selectedIsoCode,
	onSelect,
	colors,
	countries,
	title = 'Select Country',
	searchPlaceholder = 'Search country…',
}) => {
	const [query, setQuery] = useState('');

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		if (!q) return countries;
		const bare = q.replace(/^\+/, '');
		return countries.filter(
			(c) =>
				c.name.toLowerCase().includes(q) ||
				c.isoCode.toLowerCase() === q ||
				c.callingCode.replace('+', '').startsWith(bare)
		);
	}, [query, countries]);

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
		<Modal visible={open} animationType="slide" transparent onRequestClose={handleClose}>
			<View style={[picker.backdrop, { backgroundColor: colors.backdrop }]}>
				<Pressable style={picker.backdropTap} onPress={handleClose} />
				<View style={[picker.sheet, { backgroundColor: colors.sheetBackground }]}>
					<View style={[picker.grabber, { backgroundColor: colors.border }]} />

					{/* Header */}
					<View style={[picker.header, { borderBottomColor: colors.border }]}>
						<Text style={[styles.baseFont, picker.title, { color: colors.text }]}>{title}</Text>
						<TouchableOpacity onPress={handleClose} hitSlop={12} style={picker.closeBtn}>
							<Text style={[styles.baseFont, { color: colors.muted, fontSize: 16 }]}>✕</Text>
						</TouchableOpacity>
					</View>

					{/* Search */}
					<View style={picker.searchWrapper}>
						<View
							style={[
								picker.searchRow,
								{ backgroundColor: colors.background, borderColor: colors.border },
							]}
						>
							<Text style={{ color: colors.icon, fontSize: 14 }}>⌕</Text>
							<View style={picker.searchBox}>
								<TextInput
									value={query}
									onChangeText={setQuery}
									placeholder=""
									style={[styles.baseFont, picker.searchInput, { color: colors.text }]}
									autoCorrect={false}
									autoCapitalize="none"
									selectionColor={colors.text}
									cursorColor={colors.text}
								/>
								<CenteredPlaceholder
									visible={!query}
									text={searchPlaceholder}
									left={0}
									right={0}
									color={colors.placeholder}
								/>
							</View>
						</View>
					</View>

					{/* List */}
					<FlatList
						data={filtered}
						keyExtractor={(item) => item.isoCode}
						keyboardShouldPersistTaps="handled"
						showsVerticalScrollIndicator={false}
						contentContainerStyle={picker.listContent}
						initialNumToRender={14}
						windowSize={11}
						ListEmptyComponent={
							<View style={picker.emptyState}>
								<Text style={picker.emptyStateEmoji}>🔍</Text>
								<Text style={[styles.baseFont, picker.emptyTitle, { color: colors.text }]}>
									No results for "{query}"
								</Text>
								<Text style={[styles.baseFont, { color: colors.muted, textAlign: 'center' }]}>
									Try a different country name or code
								</Text>
							</View>
						}
						ItemSeparatorComponent={() => (
							<View style={[picker.separator, { backgroundColor: colors.border }]} />
						)}
						renderItem={({ item }) => {
							const isSelected = item.isoCode === selectedIsoCode;
							return (
								<TouchableOpacity
									style={[picker.row, isSelected && { backgroundColor: colors.selectedRow }]}
									onPress={() => handleSelect(item)}
									activeOpacity={0.65}
									accessibilityRole="button"
									accessibilityState={{ selected: isSelected }}
									accessibilityLabel={`${item.name} ${item.callingCode}`}
								>
									<Text style={picker.flag}>{item.flag}</Text>
									<Text
										style={[styles.baseFont, { color: colors.text, flex: 1 }]}
										numberOfLines={1}
									>
										{item.name}
									</Text>
									<Text style={[styles.baseFont, { color: colors.muted, fontSize: 13 }]}>
										{item.callingCode}
									</Text>
								</TouchableOpacity>
							);
						}}
					/>
				</View>
			</View>
		</Modal>
	);
};

/* ------------------------------------------------------------------ *
 * The field
 * ------------------------------------------------------------------ */

export type CountryPhoneInputProps = {
	/** National number digits only — the calling code is NOT part of this value. */
	value: string;
	/** ISO 3166-1 alpha-2 code, e.g. 'GB'. Source of truth for the selected country. */
	isoCode: string;
	onChangeText: (text: string) => void;
	onChangeIsoCode: (isoCode: string) => void;
	label?: string;
	placeholder?: string;
	required?: boolean;
	error?: string;
	height?: number;
	colors?: Partial<CountryPhoneInputColors>;
	/** Used when `isoCode` doesn't match any entry. Default 'GB'. */
	fallbackIsoCode?: string;
	/** Narrow or reorder the list, e.g. `PHONE_COUNTRIES.filter(c => ALLOWED.includes(c.isoCode))`. */
	countries?: PhoneCountry[];
	maxLength?: number;
	editable?: boolean;
	/** Borderless variant: pass 'transparent' + a bottom border to sit inside a form card. */
	borderOutlineColor?: string;
	borderBottomWidth?: number;
	borderBottomColor?: string;
	paddingBottom?: number;
	testID?: string;
};

export const CountryPhoneInput: React.FC<CountryPhoneInputProps> = ({
	value,
	isoCode,
	onChangeText,
	onChangeIsoCode,
	label,
	placeholder = 'Phone number',
	required = false,
	error = '',
	height = 56,
	colors: colorOverrides,
	fallbackIsoCode = 'GB',
	countries = PHONE_COUNTRIES,
	maxLength = 15,
	editable = true,
	borderOutlineColor,
	borderBottomWidth = 0,
	borderBottomColor,
	paddingBottom = 15,
	testID,
}) => {
	const colors = { ...DEFAULT_COLORS, ...colorOverrides };
	const [sheetOpen, setSheetOpen] = useState(false);

	const selected =
		countries.find((c) => c.isoCode === isoCode) ??
		countries.find((c) => c.isoCode === fallbackIsoCode) ??
		countries[0]!;

	const paddingVertical = height <= 48 ? 10 : 16;

	return (
		<View
			style={[
				field.container,
				{
					paddingBottom,
					borderBottomWidth,
					borderBottomColor: borderBottomColor ?? colors.border,
				},
			]}
			testID={testID}
		>
			{label ? (
				<Text style={[styles.baseFont, field.label, { color: colors.label }]}>
					{label}
					{required ? <Text style={{ color: colors.label }}>*</Text> : null}
				</Text>
			) : null}

			<View
				style={[
					field.inputRow,
					{
						height,
						backgroundColor: colors.background,
						borderColor: error ? colors.error : (borderOutlineColor ?? colors.border),
					},
				]}
			>
				{/* Country selector */}
				<TouchableOpacity
					style={[field.countrySelector, { borderRightColor: colors.border, paddingVertical }]}
					onPress={() => setSheetOpen(true)}
					activeOpacity={0.7}
					disabled={!editable}
					accessibilityRole="button"
					accessibilityLabel={`Country code, ${selected.name}, ${selected.callingCode}`}
				>
					<Text style={field.flag}>{selected.flag}</Text>
					<Text style={[styles.baseFont, { color: colors.text }]} numberOfLines={1}>
						{selected.callingCode}
					</Text>
					<Text style={{ color: colors.icon, fontSize: 10 }}>▾</Text>
				</TouchableOpacity>

				{/* Number input */}
				<View style={field.inputBox}>
					<TextInput
						value={value}
						onChangeText={onChangeText}
						placeholder=""
						keyboardType="phone-pad"
						textContentType="telephoneNumber"
						autoComplete="tel"
						maxLength={maxLength}
						editable={editable}
						style={[
							styles.baseFont,
							field.textInput,
							{ height, color: colors.text, paddingVertical },
						]}
						selectionColor={colors.text}
						cursorColor={colors.text}
						accessibilityLabel={label ?? placeholder}
					/>
					<CenteredPlaceholder
						visible={!value}
						text={placeholder}
						left={12}
						right={12}
						color={colors.placeholder}
					/>
				</View>
			</View>

			{error ? <Text style={[styles.baseFont, field.error, { color: colors.error }]}>{error}</Text> : null}

			<CountryPickerModal
				open={sheetOpen}
				setOpen={setSheetOpen}
				selectedIsoCode={selected.isoCode}
				onSelect={(country) => onChangeIsoCode(country.isoCode)}
				colors={colors}
				countries={countries}
			/>
		</View>
	);
};

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */

const styles = StyleSheet.create({
	// Swap this for your design system's body style (e.g. GlobalTextStyles.bodyRegular).
	baseFont: {
		fontSize: 15,
		includeFontPadding: false,
	},
});

const field = StyleSheet.create({
	container: {
		width: '100%',
		gap: 10,
	},
	label: {
		fontSize: 14,
		fontWeight: '500',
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
	error: {
		fontSize: 13,
	},
});

const picker = StyleSheet.create({
	backdrop: {
		flex: 1,
		justifyContent: 'flex-end',
	},
	backdropTap: {
		flex: 1,
	},
	sheet: {
		height: '85%',
		borderTopLeftRadius: 16,
		borderTopRightRadius: 16,
		overflow: 'hidden',
	},
	grabber: {
		width: 36,
		height: 4,
		borderRadius: 2,
		alignSelf: 'center',
		marginTop: 10,
		marginBottom: 2,
	},
	header: {
		flexDirection: 'row',
		justifyContent: 'space-between',
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingVertical: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
	},
	title: {
		fontSize: 18,
		fontWeight: '700',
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
	emptyTitle: {
		fontSize: 15,
		fontWeight: '600',
	},
});

/* ------------------------------------------------------------------ *
 * OPTIONAL — react-hook-form wrapper. Delete if you don't use RHF.
 * ------------------------------------------------------------------ */

// import { type Control, Controller, type FieldValues, type Path, type RegisterOptions } from 'react-hook-form';
//
// type FormCountryPhoneInputProps<T extends FieldValues> = {
// 	control: Control<T>;
// 	/** Field holding the national digits. */
// 	digitsName: Path<T>;
// 	/** Field holding the ISO code (NOT the calling code). */
// 	isoCodeName: Path<T>;
// 	rules?: RegisterOptions<T>;
// } & Omit<CountryPhoneInputProps, 'value' | 'isoCode' | 'onChangeText' | 'onChangeIsoCode'>;
//
// export const FormCountryPhoneInput = <T extends FieldValues>({
// 	control,
// 	digitsName,
// 	isoCodeName,
// 	rules,
// 	...inputProps
// }: FormCountryPhoneInputProps<T>): React.ReactElement => (
// 	<Controller
// 		control={control}
// 		name={digitsName}
// 		rules={rules}
// 		render={({ field: { value, onChange }, fieldState: { error } }) => (
// 			<Controller
// 				control={control}
// 				name={isoCodeName}
// 				render={({ field: { value: code, onChange: onCodeChange } }) => (
// 					<CountryPhoneInput
// 						{...inputProps}
// 						value={(value as string) ?? ''}
// 						isoCode={(code as string) ?? inputProps.fallbackIsoCode ?? 'GB'}
// 						onChangeText={onChange}
// 						onChangeIsoCode={onCodeChange}
// 						error={error?.message ?? inputProps.error ?? ''}
// 					/>
// 				)}
// 			/>
// 		)}
// 	/>
// );
