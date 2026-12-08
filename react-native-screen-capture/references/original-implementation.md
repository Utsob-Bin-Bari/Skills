# Original implementation (verbatim, `develop` @ `d5c771ae2`)

The screen-capture guard as it stood on `develop` before it was removed on 2026-11-13. Paths are relative to `apps/mobile`. It blocked capture in every build except `development` (`isDevelopment`).

It has the iOS weaknesses described in `SKILL.md` §3: one call during bootstrap, no retry, and failures logged only under `__DEV__`. Prefer the recommended version in `SKILL.md` §5, and use this file for the allow-list hook and the test patterns.

## `lib/config/security/screen-guard.ts`

```ts
import { isDevelopment } from '@/config/env'
import { logger } from '@/utils/logger'
import * as ScreenCapture from 'expo-screen-capture'
export async function preventCapture(): Promise<void> {
    if (isDevelopment) {
        return
    }
    try {
        await ScreenCapture.preventScreenCaptureAsync()
    } catch (error) {
        logger.error('preventScreenCaptureAsync failed', error)
    }
}

export async function allowCapture(): Promise<void> {
    try {
        await ScreenCapture.allowScreenCaptureAsync()
    } catch (error) {
        logger.error('allowScreenCaptureAsync failed', error)
    }
}
```

## `lib/config/security/security-gate.ts`

Run once from `lib/hooks/use-app-bootstrap.hook.ts` after every persisted store has hydrated, while the splash is still showing.

```ts
import { isDevelopment } from '@/config/env'
import { isDeviceCompromised } from '@/config/security/jailbreak'
import { preventCapture } from '@/config/security/screen-guard'
import { useSecurityStore } from '@/stores/security.store'

export async function runSecurityGate(): Promise<boolean> {
    const { setJailbroken, setScreenGuardActive } = useSecurityStore.getState()

    const compromised = isDeviceCompromised()
    setJailbroken(compromised)

    await preventCapture()
    setScreenGuardActive(!isDevelopment)

    return !compromised
}
```

## `lib/constants/screen-guard.const.ts`

```ts
export const CAPTURE_ALLOWED_ROUTES: readonly string[] = []
```

## `lib/hooks/use-screen-guard.hook.ts`

This was called as `useScreenGuard()` on the first line of `close-account.screen.tsx`, `security.screen.tsx` and `transactions/transaction.screen.tsx`. With an empty allow-list it did nothing.

```ts
import { useCallback, useRef } from 'react'
import { useFocusEffect, usePathname } from 'expo-router'
import { allowCapture, preventCapture } from '@/config/security/screen-guard'
import { CAPTURE_ALLOWED_ROUTES } from '@/constants/screen-guard.const'
import { useSecurityStore } from '@/stores/security.store'

export function useScreenGuard(): void {
    const pathname = usePathname()
    const setScreenGuardActive = useSecurityStore(state => state.setScreenGuardActive)
    const isCaptureAllowedRef = useRef(CAPTURE_ALLOWED_ROUTES.some(route => route === pathname))

    useFocusEffect(
        useCallback(() => {
            if (!isCaptureAllowedRef.current) {
                return
            }
            void allowCapture()
            setScreenGuardActive(false)
            return () => {
                void preventCapture()
                setScreenGuardActive(true)
            }
        }, [setScreenGuardActive]),
    )
}
```

## `lib/stores/security.store.ts` (guard fields)

```ts
interface SecurityStore {
    isJailbroken: boolean | null
    isScreenGuardActive: boolean
    setJailbroken: (isJailbroken: boolean) => void
    setScreenGuardActive: (active: boolean) => void
    reset: () => void
}

const INITIAL_STATE = {
    isJailbroken: null,
    isScreenGuardActive: false,
}
```

## `vitest.setup.ts` (mock)

```js
// Mock expo-screen-capture (no native screen-capture APIs under test).
vi.mock('expo-screen-capture', () => ({
    preventScreenCaptureAsync: vi.fn(async () => undefined),
    allowScreenCaptureAsync: vi.fn(async () => undefined),
}))
```

Screen tests mocked the hook: `vi.mock('@/hooks/use-screen-guard.hook', () => ({ useScreenGuard: vi.fn() }))`.

## `lib/config/security/__tests__/security-gate.test.ts`

```ts
import type { Mock } from 'vitest'
import { isDeviceCompromised } from '@/config/security/jailbreak'
import { runSecurityGate } from '@/config/security/security-gate'
import { preventCapture } from '@/config/security/screen-guard'
import { useSecurityStore } from '@/stores/security.store'

vi.mock('@/config/security/jailbreak', () => ({ isDeviceCompromised: vi.fn() }))
vi.mock('@/config/security/screen-guard', () => ({ preventCapture: vi.fn() }))
vi.mock('@/config/env', () => ({ isDevelopment: false }))

const mockedCompromised = isDeviceCompromised as Mock
const mockedPreventCapture = preventCapture as Mock

describe('runSecurityGate', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        useSecurityStore.getState().reset()
    })

    it('enables the screen-capture guard and records it active', async () => {
        mockedCompromised.mockReturnValue(false)

        await runSecurityGate()

        expect(mockedPreventCapture).toHaveBeenCalledTimes(1)
        expect(useSecurityStore.getState().isScreenGuardActive).toBe(true)
    })

    it('when the device is clean, allows', async () => {
        mockedCompromised.mockReturnValue(false)

        const allowed = await runSecurityGate()

        expect(allowed).toBe(true)
        expect(useSecurityStore.getState().isJailbroken).toBe(false)
    })

    it('when the device is jailbroken/rooted, blocks', async () => {
        mockedCompromised.mockReturnValue(true)

        const allowed = await runSecurityGate()

        expect(allowed).toBe(false)
        expect(useSecurityStore.getState().isJailbroken).toBe(true)
    })
})
```

To flip an env flag per test, mock it as a mutable object and set it in each test: `import * as EnvModule from '@/config/env'`, `const mockedEnv = EnvModule as unknown as { isProduction: boolean }`, then `mockedEnv.isProduction = false`. The mocked module is that plain object and named imports read it live, so the code under test sees the change.

## `lib/hooks/__tests__/use-screen-guard.hook.test.ts`

```ts
import type { Mock } from 'vitest'
import { renderHook } from '@testing-library/react-native'
import { usePathname } from 'expo-router'
import { allowCapture, preventCapture } from '@/config/security/screen-guard'
import { useScreenGuard } from '@/hooks/use-screen-guard.hook'
import { useSecurityStore } from '@/stores/security.store'

let latestCleanup: (() => void) | undefined

vi.mock('expo-router', () => ({
    usePathname: vi.fn(),
    useFocusEffect: vi.fn((callback: () => void | (() => void)) => {
        latestCleanup = callback() || undefined
    }),
}))
vi.mock('@/config/security/screen-guard', () => ({
    allowCapture: vi.fn(async () => undefined),
    preventCapture: vi.fn(async () => undefined),
}))
vi.mock('@/constants/screen-guard.const', () => ({ CAPTURE_ALLOWED_ROUTES: ['/security'] }))

const mockedUsePathname = usePathname as Mock
const mockedAllowCapture = allowCapture as Mock
const mockedPreventCapture = preventCapture as Mock

describe('useScreenGuard', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        latestCleanup = undefined
        useSecurityStore.getState().reset()
    })

    it('ships with no bypass, so every screen blocks capture', async () => {
        expect(
            (await vi.importActual<typeof import('@/constants/screen-guard.const')>('@/constants/screen-guard.const')).CAPTURE_ALLOWED_ROUTES,
        ).toEqual([])
    })

    it('on an allowlisted route, allows capture while focused and reverts on blur', () => {
        mockedUsePathname.mockReturnValue('/security')
        useSecurityStore.setState({ isScreenGuardActive: true })

        renderHook(() => useScreenGuard())

        expect(mockedAllowCapture).toHaveBeenCalledTimes(1)
        expect(mockedPreventCapture).not.toHaveBeenCalled()
        expect(useSecurityStore.getState().isScreenGuardActive).toBe(false)

        latestCleanup?.()

        expect(mockedPreventCapture).toHaveBeenCalledTimes(1)
        expect(useSecurityStore.getState().isScreenGuardActive).toBe(true)
    })

    it('on a non-allowlisted route, is a no-op and leaves the existing guard state untouched', () => {
        mockedUsePathname.mockReturnValue('/account')
        useSecurityStore.setState({ isScreenGuardActive: true })

        renderHook(() => useScreenGuard())

        expect(mockedAllowCapture).not.toHaveBeenCalled()
        expect(mockedPreventCapture).not.toHaveBeenCalled()
        expect(useSecurityStore.getState().isScreenGuardActive).toBe(true)
    })
})
```
