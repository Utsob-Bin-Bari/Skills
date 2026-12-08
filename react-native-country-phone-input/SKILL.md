---
name: react-native-country-phone-input
description: Country code + flag selection for phone number inputs in React Native / Expo apps, sourced from a production booking app's `lib/ui/phone-input.ui.tsx` family. Documents the full pattern — a 245-entry `PHONE_COUNTRIES` dataset (name / isoCode / callingCode / flag emoji), a searchable bottom-sheet country picker, a two-part `PhoneInput` (tappable flag + calling-code selector on the left, `phone-pad` national-number field on the right), the `FormPhoneInput` react-hook-form wrapper with nested Controllers, ISO-code-as-source-of-truth storage with `isoCodeToCallingCode` conversion at submit time, and the `CenteredPlaceholder` trick for vertically-centred placeholders. Ships BOTH a verbatim copy of the reference implementation AND a portable zero-dependency drop-in (RN `Modal` + `FlatList`, no gorhom/hugeicons/theme-context) so it can be reused in any other project. Use when building or fixing a phone number field with a country/flag picker, adding a searchable country list, choosing how to store country codes, or porting this input into another Expo app.
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, phone-input, country-code, country-picker, flag, bottom-sheet, react-hook-form, e164, forms, portable]
---

# React Native Country Code + Flag Phone Input

> **Source:** `apps/mobile` of a production booking app — `lib/ui/phone-input.ui.tsx`,
> `lib/constants/phone.const.ts`, `lib/utils/phone.utils.ts`.
> **Portable drop-in:** `references/country-phone-input.tsx` +
> `references/phone-countries.const.ts` — zero project dependencies, copy into any app.
> **Verbatim source:** `references/reference-implementation.md`.

---

## 0. Framing — where the country picker actually lives

The user-facing ask is often *"the country code / flag selection in `input.ui.tsx`"*, so
be clear on the layout before editing anything:

| File | Contains country logic? |
| --- | --- |
| `lib/ui/input.ui.tsx` | **No.** Generic text field: label, eye toggle, left/right icon, multiline, error. |
| `lib/ui/phone-input.ui.tsx` | **Yes.** `CountryPickerModal` + `PhoneInput` + `FormPhoneInput`. |
| `lib/constants/phone.const.ts` | The `PHONE_COUNTRIES` dataset. |
| `lib/utils/phone.utils.ts` | `isoCodeToCallingCode` + UK E.164 helpers. |

`PhoneInput` is a **sibling** of `Input`, not a variant of it — it deliberately
re-implements the same visual shell rather than wrapping `Input`, because the row is split
into two zones (country selector | number field) and `Input` can't express that. The two
files share a visual contract that must be kept in sync by hand:

- 56px default row height, 8px border radius, 1px border
- label above with optional `*` when `required`
- `CenteredPlaceholder` overlay instead of the native `placeholder`
- error text below, with `marginLeft: 16` nudge when `borderOutlineColor === 'transparent'`
- `paddingVertical` = `height <= 48 ? 10 : 16`

> If you restyle `Input`, restyle `PhoneInput` in the same commit or the sign-up form
> will visibly drift.

---

## 1. Anatomy

```
PhoneInput  (row, height 56, border 1, radius 8, overflow hidden)
├── TouchableOpacity  "country selector"      ← borderRightWidth: hairline
│   ├── Text            flag emoji            (fontSize 20)
│   ├── Text            callingCode  "+44"
│   └── chevron-down icon
├── View  "input box"  (flex 1, position relative)
│   ├── TextInput       keyboardType="phone-pad", placeholder=""
│   └── CenteredPlaceholder  visible={!value}
└── CountryPickerModal  (bottom sheet, 85% height)
    ├── header:  "Select Country" + ✕
    ├── search:  BottomSheetTextInput + CenteredPlaceholder
    └── BottomSheetFlatList
        └── row: flag | name (flex 1) | callingCode      + selected highlight
```

Three exports, layered:

1. **`CountryPickerModal`** — private, not exported. The searchable sheet.
2. **`PhoneInput`** — controlled, form-library-agnostic. Takes `value` + `isoCode` and
   two setters.
3. **`FormPhoneInput`** — react-hook-form wrapper. Only this layer knows about RHF.

Keep that layering. Anything that needs the picker without RHF uses `PhoneInput`.

---

## 2. The dataset — `PHONE_COUNTRIES`

```ts
export interface PhoneCountry {
	name: string;        // 'United Kingdom'
	isoCode: string;     // 'GB'  ← the primary key
	callingCode: string; // '+44' (with the plus, as a string)
	flag: string;        // '🇬🇧'  emoji, not an image asset
}
```

245 entries, alphabetical by `name`. Full file: `references/phone-countries.const.ts` —
copy it as-is, it has **zero imports**.

Why this shape:

- **`isoCode` is the key, not `callingCode`.** Calling codes are not unique — `+44` is
  GB / GG / IM / JE, `+1` is US / CA / +18 Caribbean territories, `+7` is RU / KZ, `+39` is
  IT / VA, `+61` is AU / CX / CC, `+590` is GP / BL / MF. Keying on `callingCode` gives
  duplicate-key bugs in `keyExtractor` and false-positive selected rows.
- **Flags are emoji, not assets.** No SVG sprite, no image bundle, no extra package.
  Renders on iOS everywhere and on Android from ~8.0. See §7 for the Android caveat and
  the ISO→emoji derivation if you'd rather not store them.

To restrict the list, filter rather than editing the dataset:

```tsx
const ALLOWED = ['GB', 'IE', 'US', 'CA', 'AU'];
const countries = useMemo(() => PHONE_COUNTRIES.filter((c) => ALLOWED.includes(c.isoCode)), []);
```

To pin favourites to the top:

```tsx
const PINNED = ['GB', 'US'];
const countries = useMemo(
	() => [
		...PINNED.map((iso) => PHONE_COUNTRIES.find((c) => c.isoCode === iso)!),
		...PHONE_COUNTRIES.filter((c) => !PINNED.includes(c.isoCode)),
	],
	[]
);
```

The portable component takes a `countries` prop for exactly this.

---

## 3. State model — store the ISO code, derive the calling code

This is the single most important decision in the pattern.

```
form field  countryCode  = 'GB'        ← ISO code lives in form state
form field  phoneNumber  = '7123456789' ← national digits only, no + and no calling code
                │
                ▼  at submit only
        isoCodeToCallingCode('GB') → '+44'
        API payload: { phone: '7123456789', countryCode: '+44' }
```

```ts
export const isoCodeToCallingCode = (isoCode: string): string =>
	PHONE_COUNTRIES.find((c) => c.isoCode === isoCode)?.callingCode ?? isoCode;
```

Rules:

- **The picker only ever sets the ISO code.** `onSelect={(country) => onChangeIsoCode(country.isoCode)}`
  — it does not touch the digits and does not write the calling code anywhere.
- **The displayed `+44` is derived**, never stored: `PHONE_COUNTRIES.find(c => c.isoCode === isoCode)`.
- **Convert once, at the network boundary** (in the mutation hook), not in the component
  and not in the zod transform.
- **The digits field never contains the calling code.** The zod schema strips a leading
  national `0`; the field is `keyboardType="phone-pad"`.

The source app's field is literally named `countryCode` but holds an **ISO code** — a known
naming wart. In a new project name it `countryIso` / `isoCode` and keep `countryCode` for
the dialling code.

Full E.164 when your API wants one string:

```ts
export const toE164 = (isoCode: string, nationalNumber: string): string =>
	`${isoCodeToCallingCode(isoCode)}${normaliseNationalNumber(nationalNumber)}`;
// toE164('GB', '07123 456789') → '+447123456789'
```

---

## 4. Validation (zod + react-hook-form)

From `lib/validations/auth/sign-up.validation.ts`:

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

Notes:

- `.transform(...).pipe(...)` — transform first (strip the `0`), then validate the result.
  A plain `.refine()` chain after `.transform()` on the same schema would validate the raw
  input.
- The 9–10 digit rule is **UK-centric**. It is wrong for e.g. `+1` (10), `+49` (up to 11),
  `+372` (7–8). If the picker is genuinely global, either widen to `/^\d{6,14}$/` or make
  the rule depend on the selected ISO code via a `superRefine` on the whole object:

```ts
.superRefine((data, ctx) => {
	const len = data.phoneNumber.length;
	const [min, max] = NSN_LENGTH[data.countryCode] ?? [6, 14];
	if (len < min || len > max) {
		ctx.addIssue({ code: 'custom', path: ['phoneNumber'], message: `Enter a valid ${data.countryCode} number` });
	}
})
```

For real per-country validation use `libphonenumber-js` (`parsePhoneNumberFromString`)
instead of hand-rolled regexes — it is ~145kB but correct. The source app does not use it; it
keeps a UK-only helper set (`toE164UK`, `isValidUKPhoneNumber`, `UK_PHONE_ERROR_MESSAGE`)
in `phone.utils.ts` alongside the generic converter.

---

## 5. The RHF wrapper — nested Controllers

`FormPhoneInput` binds **two** form fields with one component by nesting `Controller`s:

```tsx
<Controller control={control} name={digitsName} rules={rules}
	render={({ field: { value, onChange }, fieldState: { error } }) => (
		<Controller control={control} name={isoCodeName}
			render={({ field: { value: code, onChange: onCodeChange } }) => (
				<PhoneInput
					value={(value as string) ?? ''}
					isoCode={(code as string) ?? 'GB'}
					onChangeText={onChange}
					onChangeIsoCode={onCodeChange}
					error={error?.message ?? inputProps.error ?? ''}
				/>
			)} />
	)} />
```

- The **outer** Controller owns the digits — so `fieldState.error` is the digits error,
  which is what you want surfaced under the field.
- The **inner** Controller owns the ISO code and has no `rules` — the country is validated
  by the schema, not by the field.
- `?? 'GB'` is the default country; change it per project (see §6 for a device-locale
  default).
- Errors on the ISO field are **not** rendered. If "Country is required" must show, read
  it too: `useFormState({ control, name: isoCodeName })`.

Usage in the source app's sign-up form — borderless variant inside a bordered card:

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

---

## 6. Reusing this in another project

Two routes. Pick by whether the target app already has the source app's design-system pieces.

### Route A — portable drop-in (recommended for a new/unrelated app)

Copy two files, no new dependencies:

```
references/phone-countries.const.ts  →  lib/constants/phone-countries.const.ts
references/country-phone-input.tsx   →  lib/ui/country-phone-input.tsx
```

```tsx
const [iso, setIso] = useState('GB');
const [digits, setDigits] = useState('');

<CountryPhoneInput
	label="Phone number"
	required
	value={digits}
	isoCode={iso}
	onChangeText={setDigits}
	onChangeIsoCode={setIso}
	colors={{ background: '#fff', border: '#E2E4E9', text: '#0F1115', error: '#DC2626' }}
/>
```

What the portable version replaces:

| source-app dependency | portable substitute |
| --- | --- |
| `@gorhom/bottom-sheet` (`BottomSheet`, `BottomSheetFlatList`, `BottomSheetTextInput`) | RN `Modal animationType="slide" transparent` + `FlatList` + `TextInput` |
| `@hugeicons/*` (`ArrowDown01Icon`, `Search01Icon`) | `▾` / `⌕` text glyphs |
| `useTheme()` from `~/lib/contexts` | `colors?: Partial<CountryPhoneInputColors>` prop + defaults |
| `Text` from `./text.ui` + `GlobalTextStyles` | RN `Text` + a single `styles.baseFont` to swap |
| `CenteredPlaceholder` from `./centered-placeholder.ui` | inlined in the same file |
| `react-hook-form` | optional — commented-out `FormCountryPhoneInput` at the bottom of the file |

It also **fixes three things** deliberately (documented in the file header):

1. Search matches name **and** calling code **and** ISO code. The original matches `name`
   only — typing "44" or "GB" finds nothing.
2. Selected-row highlight compares `isoCode`, not `callingCode`. The original highlights
   Guernsey, Isle of Man and Jersey too when the UK is selected.
3. `fallbackIsoCode` (default `'GB'`) replaces `?? PHONE_COUNTRIES[0]!`, which silently
   falls back to **Afghanistan** on an unknown ISO code.

Swap `styles.baseFont` for your design system's body text style, and pass `colors` from
your theme. That's the whole port.

### Route B — verbatim parity (target app already shares the source app's UI kit)

Copy the files from `references/reference-implementation.md` unchanged. The target app must
provide:

- **Packages:** `@gorhom/bottom-sheet` (v5), `react-native-safe-area-context`,
  `@hugeicons/react-native` + `@hugeicons/core-free-icons`, `react-hook-form`,
  `react-native-gesture-handler`, `react-native-reanimated`.
- **Root wiring:** `<BottomSheetModalProvider>` in `app/_layout.tsx` — without it the sheet
  never presents and fails silently.
- **`useTheme().theme.colors`:** `inputBackground`, `inputBorder`, `inputBottomBorder`,
  `inputText`, `inputPlaceholder`, `inputIconColor`, `textInputLabelColor`, `textHighlight`,
  `textMuted`, `toggleInactiveBackground`, `error`, `surface`.
- **`GlobalTextStyles`:** `bodyRegular`, `bodyMedium`, `bodySemiBold`, `captionRegular`,
  `title1Bold`.
- **Siblings:** `text.ui.tsx`, `centered-placeholder.ui.tsx`, `bottom-sheet.ui.tsx`.
- **Path alias:** `~/*` → app root in `tsconfig.json`.

### Checklist for either route

1. [ ] Copy the dataset; decide whether to filter/pin countries.
2. [ ] Copy the component; wire `colors` (or theme keys) and the body font.
3. [ ] Route B only: install packages + mount `BottomSheetModalProvider`.
4. [ ] Add the two form fields — ISO code + digits — and name them honestly
       (`countryIso`, `phoneNumber`).
5. [ ] Set the default country (`'GB'`, or device locale — see §7).
6. [ ] Add validation; widen the 9–10 digit rule if the app isn't UK-only.
7. [ ] Convert ISO → calling code (or full E.164) **once**, in the submit/mutation layer.
8. [ ] Test: search, select, keyboard, long list scroll, error state, dark mode, RTL.

---

## 7. Gotchas

**Duplicate calling codes.** `+44` → GB/GG/IM/JE, `+1` → US/CA + Caribbean, `+7` → RU/KZ,
`+39` → IT/VA, `+61` → AU/CX/CC, `+590` → GP/BL/MF, `+599` → BQ/CW, `+64` → NZ/PN,
`+212` → MA/EH, `+262` → RE/YT, `+47` → NO/SJ. Never key, compare, or reverse-map on
`callingCode`. Reverse-mapping `'+44' → country` is genuinely ambiguous — this is why the
ISO code is the stored value.

**`BottomSheetTextInput`, not `TextInput`, inside a gorhom sheet.** A plain `TextInput`
inside the sheet fights the sheet's gesture handler: the keyboard opens then the sheet
jumps or closes. Route B must use `BottomSheetTextInput`. (The portable RN `Modal` version
has no such constraint.)

**`keyboardShouldPersistTaps="handled"` on the list is required.** Without it, the first
tap on a country row after typing a search query only dismisses the keyboard and the
selection is lost.

**The placeholder is fake on purpose.** `placeholder=""` is passed to the real `TextInput`
and `CenteredPlaceholder` draws the text as an absolutely-positioned, `pointerEvents="none"`
overlay. This exists because Android vertically mis-centres native placeholder text when
`height` + `paddingVertical` are set explicitly. Don't "simplify" it back to a native
placeholder without checking Android. Note also that `CenteredPlaceholder` strips
`lineHeight` from the body style (`const { lineHeight: _lineHeight, ...inputFontStyle }`)
while `phone-input.ui.tsx` keeps it (`const { ...inputFontStyle }`) — a real inconsistency
between the two files; the portable version drops `lineHeight` in both.

**Emoji flags on Android.** Fine from Android 8.0. Below that, and on some heavily-skinned
OEM ROMs / custom fonts that lack regional-indicator glyphs, flags render as two letter
boxes (`GB`) — which is still readable, so it degrades acceptably. If you need guaranteed
rendering, use `react-native-country-flag` or an SVG sprite instead of the `flag` field.

Deriving the emoji from the ISO code instead of storing it (saves ~4kB, same output):

```ts
export const isoToFlagEmoji = (isoCode: string): string =>
	isoCode
		.toUpperCase()
		.replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
// isoToFlagEmoji('GB') → '🇬🇧'
```

**`includeFontPadding: false` matters.** Present on the flag text, the number input and the
placeholder. Removing it re-introduces Android's extra top/bottom font padding and the
flag, `+44` and digits stop sitting on the same baseline.

**Filtering on every keystroke over 245 rows** is fine, but the `useMemo` dependency must
include `countries` if you pass a filtered list — a `useMemo(..., [query])` that closes
over a prop array will serve stale results. The portable version depends on
`[query, countries]`; memoise the array you pass in (`useMemo`) or define it at module
scope so it isn't a new reference each render.

**No `onBlur` wiring.** Neither `PhoneInput` nor `FormPhoneInput` forwards RHF's
`field.onBlur`, so `mode: 'onBlur'` / `onTouched` validation won't fire for the phone
field. If your form relies on blur-mode validation, thread `onBlur` through to the
`TextInput`.

**Default country.** Hardcoded `'GB'`. To default from the device instead:

```tsx
import { getLocales } from 'expo-localization';

const deviceIso = getLocales()[0]?.regionCode ?? 'GB';
const defaultIso = PHONE_COUNTRIES.some((c) => c.isoCode === deviceIso) ? deviceIso : 'GB';
```

Set it as the form's `defaultValues`, not inside the component, so RHF sees it as the
initial value.

**Accessibility.** The verbatim version has no `accessibilityRole` / `accessibilityLabel`
on the country selector or the rows — a screen reader announces the flag emoji's raw name.
The portable version adds `accessibilityRole="button"`, an
`accessibilityLabel` of `"${name} ${callingCode}"` on rows, and
`accessibilityState={{ selected }}`. Keep those when porting.

**Sheet height is fixed at 85%.** `snapPoints={[height]}` with `enableDynamicSizing={false}`.
With a filtered short list you get a tall, mostly-empty sheet. Pass a smaller `height` to
`BottomSheet` when the list is short.

---

## 8. Files in this skill

| File | Use |
| --- | --- |
| `SKILL.md` | This document — the pattern, decisions, gotchas, port guide. |
| `references/phone-countries.const.ts` | The 245-entry dataset, verbatim, zero imports. Copy as-is into either route. |
| `references/country-phone-input.tsx` | Portable zero-dependency component (Route A). Includes helpers + optional RHF wrapper. |
| `references/reference-implementation.md` | Verbatim source-app source: `phone-input.ui.tsx`, `phone.utils.ts`, `centered-placeholder.ui.tsx`, `bottom-sheet.ui.tsx`, consumers, theme keys (Route B). |
