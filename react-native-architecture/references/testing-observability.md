# Testing & Observability — React Native / Expo

## Testing Stack

| Layer | Tool | Install |
|-------|------|---------|
| Unit + Component | Jest + React Native Testing Library | `jest-expo @testing-library/react-native @testing-library/jest-native` |
| Hook isolation | `@testing-library/react-hooks` | included with RNTL |
| Network mocking | MSW (Mock Service Worker) | `msw` |
| E2E | Maestro | CLI install only — no npm package |

```bash
yarn expo install jest-expo @testing-library/react-native @testing-library/jest-native msw
```

---

## Jest Configuration

```js
// jest.config.js
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterFramework: [
    '@testing-library/jest-native/extend-expect',
    './jest.setup.ts',
  ],
  // Required: let Jest transform Expo/RN packages (they ship as ESM)
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  collectCoverageFrom: [
    'lib/**/*.{ts,tsx}',
    '!lib/**/*.d.ts',
    '!lib/**/index.ts',
  ],
};
```

```ts
// jest.setup.ts
import '@testing-library/jest-native/extend-expect';

// Mock expo modules that don't work in Jest
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({})),
  Redirect: ({ href }: { href: string }) => null,
}));

jest.mock('react-native-flash-message', () => ({
  showMessage: jest.fn(),
}));
```

---

## Unit Tests — Pure Functions & Validators

```ts
// lib/application/validators/__tests__/loginValidator.test.ts
import { LoginSchema } from '../loginValidator';

describe('LoginSchema', () => {
  it('passes with valid credentials', () => {
    expect(() => LoginSchema.parse({ email: 'a@b.com', password: '12345678' })).not.toThrow();
  });

  it('rejects empty email', () => {
    const result = LoginSchema.safeParse({ email: '', password: '12345678' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toMatch(/required/i);
  });

  it('rejects password shorter than 8 chars', () => {
    const result = LoginSchema.safeParse({ email: 'a@b.com', password: 'short' });
    expect(result.success).toBe(false);
  });
});
```

---

## Store Tests — Zustand Actions

```ts
// lib/application/store/__tests__/tasksStore.test.ts
import { useTasksStore } from '../tasksStore';

// Reset store before each test
beforeEach(() => {
  useTasksStore.setState({ tasks: [], isLoading: false, error: null });
});

it('addTask optimistically prepends to list', async () => {
  const store = useTasksStore.getState();
  await store.addTask({ title: 'Buy milk' });
  expect(useTasksStore.getState().tasks[0].title).toBe('Buy milk');
});

it('deleteTask rolls back on API failure', async () => {
  // Seed store with a task
  useTasksStore.setState({ tasks: [{ id: '1', title: 'Existing', completed: false }] });

  // Mock the delete API to fail
  jest.spyOn(require('../../../infrastructure/api/requests/tasks'), 'deleteTask')
    .mockRejectedValueOnce(new Error('Network error'));

  await useTasksStore.getState().deleteTask('1');

  // Task should be restored after rollback
  expect(useTasksStore.getState().tasks).toHaveLength(1);
});
```

---

## Hook Tests — React Native Testing Library

```ts
// lib/presentation/hooks/__tests__/useLogin.test.ts
import { renderHook, act } from '@testing-library/react-hooks';
import { useLogin } from '../useLogin';
import { useAuthStore } from '@/lib/application/store/authStore';
import { server } from '@/test/server';
import { http, HttpResponse } from 'msw';

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeEach(() => {
  useAuthStore.setState({ token: null, refreshToken: null, user: null });
});

it('sets auth store on successful login', async () => {
  server.use(
    http.post('*/auth/login', () =>
      HttpResponse.json({ token: 'tok_123', refreshToken: 'ref_abc', user: { id: '1', email: 'a@b.com' } })
    )
  );

  const { result } = renderHook(() => useLogin());

  await act(async () => {
    result.current.form.setValue('email', 'a@b.com');
    result.current.form.setValue('password', 'password123');
    await result.current.onSubmit();
  });

  expect(useAuthStore.getState().token).toBe('tok_123');
});

it('shows flash message on login failure', async () => {
  const { showMessage } = require('react-native-flash-message');
  server.use(
    http.post('*/auth/login', () => HttpResponse.json({ message: 'Invalid credentials' }, { status: 401 }))
  );

  const { result } = renderHook(() => useLogin());
  await act(async () => {
    result.current.form.setValue('email', 'a@b.com');
    result.current.form.setValue('password', 'wrongpass1');
    await result.current.onSubmit();
  });

  expect(showMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'danger' }));
});
```

---

## Component Tests — RNTL

```tsx
// lib/presentation/components/__tests__/TaskCard.test.tsx
import { render, screen, fireEvent } from '@testing-library/react-native';
import { TaskCard } from '../TaskCard';

const mockTask = { id: '1', title: 'Write tests', completed: false };

it('renders task title', () => {
  render(<TaskCard task={mockTask} onPress={jest.fn()} />);
  expect(screen.getByText('Write tests')).toBeTruthy();
});

it('calls onPress with task id when tapped', () => {
  const onPress = jest.fn();
  render(<TaskCard task={mockTask} onPress={onPress} />);
  fireEvent.press(screen.getByText('Write tests'));
  expect(onPress).toHaveBeenCalledWith('1');
});

it('shows completed indicator when task is done', () => {
  render(<TaskCard task={{ ...mockTask, completed: true }} onPress={jest.fn()} />);
  expect(screen.getByTestId('completed-indicator')).toBeTruthy();
});
```

---

## MSW Server Setup

```ts
// test/server.ts
import { setupServer } from 'msw/node';
import { handlers } from './handlers';

export const server = setupServer(...handlers);
```

```ts
// test/handlers.ts
import { http, HttpResponse } from 'msw';

export const handlers = [
  http.get('*/tasks', () =>
    HttpResponse.json([
      { id: '1', title: 'Task one', completed: false },
    ])
  ),
  http.post('*/auth/login', () =>
    HttpResponse.json({ token: 'test_token', refreshToken: 'test_refresh', user: { id: '1' } })
  ),
  http.post('*/auth/refresh', () =>
    HttpResponse.json({ token: 'refreshed_token' })
  ),
];
```

---

## E2E with Maestro

Maestro runs YAML flows against a real device or emulator. No JavaScript required.

```bash
# Install Maestro CLI
curl -Ls "https://get.maestro.mobile.dev" | bash

# Run a flow
maestro test e2e/login.yaml
```

```yaml
# e2e/login.yaml
appId: com.company.appname
---
- launchApp
- assertVisible: "Welcome back"
- tapOn: "Email"
- inputText: "test@example.com"
- tapOn: "Password"
- inputText: "password123"
- tapOn: "Login"
- assertVisible: "Home"
- assertNotVisible: "Login"
```

```yaml
# e2e/create-task.yaml
appId: com.company.appname
---
- launchApp
- runFlow: login.yaml           # reuse flows
- tapOn:
    id: "add-task-button"
- inputText: "My new task"
- tapOn: "Save"
- assertVisible: "My new task"
```

### Maestro best practices
- Use `testID` props on key elements for reliable targeting
- Keep flows short and focused (one journey per file)
- Reuse flows with `runFlow` rather than duplicating steps
- Run E2E against staging build, not development

---

## Sentry — Full Setup

```bash
yarn expo install @sentry/react-native
npx sentry-wizard -i reactNative  # configures native files automatically
```

```ts
// app/_layout.tsx — init before rendering
import * as Sentry from '@sentry/react-native';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  environment: process.env.EXPO_PUBLIC_ENV ?? 'development',
  enabled: process.env.EXPO_PUBLIC_ENV === 'production',
  tracesSampleRate: 0.2,
  attachStacktrace: true,
  integrations: [
    Sentry.reactNativeTracingIntegration(),
  ],
});
```

```ts
// shared/services/logger.ts
import * as Sentry from '@sentry/react-native';

const IS_PROD = process.env.EXPO_PUBLIC_ENV === 'production';

export const logger = {
  error(error: unknown, context?: Record<string, unknown>) {
    if (!IS_PROD) { console.error('[Error]', error, context); return; }
    Sentry.captureException(error, { extra: context });
  },

  warn(message: string, context?: Record<string, unknown>) {
    if (!IS_PROD) { console.warn('[Warn]', message, context); return; }
    Sentry.captureMessage(message, { level: 'warning', extra: context });
  },

  info(message: string) {
    if (!IS_PROD) console.info('[Info]', message);
    // Breadcrumbs in prod for context
    else Sentry.addBreadcrumb({ message, level: 'info' });
  },

  setUser(user: { id: string; email?: string } | null) {
    Sentry.setUser(user);
  },
};
```

```ts
// Set user identity after login, clear on logout
const { token, user } = useAuthStore.getState();
if (user) logger.setUser({ id: user.id, email: user.email });
else logger.setUser(null);
```

### Source maps upload (EAS)
```json
// eas.json — add sentry post-hook
{
  "build": {
    "production": {
      "channel": "production",
      "hooks": {
        "postBuild": "npx sentry-expo-upload-sourcemaps dist"
      }
    }
  }
}
```

---

## Testing Checklist

```
Unit:
- [ ] All Zod validators have pass/fail test cases
- [ ] All pure util functions tested
- [ ] Store actions tested with reset between tests

Hooks:
- [ ] Auth hook tested: success path + error path
- [ ] Form hooks tested with MSW handlers
- [ ] Async state hook tested: loading → success, loading → error

Components:
- [ ] testID on all interactive elements used in tests
- [ ] Rendering tested (content present)
- [ ] User interactions tested (press, type)
- [ ] Conditional rendering tested (empty state, error state)

Integration:
- [ ] MSW handlers cover all API endpoints used in flows
- [ ] server.resetHandlers() called after each test
- [ ] No real network calls in any test

E2E:
- [ ] Login flow covered
- [ ] Core happy path covered (create/read/update)
- [ ] Logout flow covered
- [ ] Runs against staging build before release

Observability:
- [ ] Sentry initialized before first render in _layout.tsx
- [ ] logger.setUser called on login and cleared on logout
- [ ] logger.error used everywhere instead of console.error
- [ ] Source maps uploaded in production EAS build
```
