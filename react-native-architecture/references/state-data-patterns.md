# State & Data Patterns — React Native / Expo

## State Ownership Map

Before writing any state, decide where it lives:

| State Type | Owner | Package |
|-----------|-------|---------|
| Server / async data | Data hooks (custom) | `fetch` + `useState`/`useReducer` |
| Global client state | Zustand store | `zustand` |
| Persisted client state | Zustand + AsyncStorage | `zustand/middleware` + `@react-native-async-storage/async-storage` |
| Form state | React Hook Form | `react-hook-form` + `@hookform/resolvers` |
| Local UI state | Component `useState` | React |
| Navigation state | expo-router | `expo-router` |
| Device/sensor state | Custom hooks | Native modules |

---

## Zustand Store Patterns

### Basic store with persistence
```ts
// lib/application/store/authStore.ts
import { create } from 'zustand';
import { persist, createJSONStorage, devtools } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthStoreState } from '@/lib/types/store/AuthStore';

export const useAuthStore = create<AuthStoreState>()(
  devtools(
    persist(
      (set, get) => ({
        token: null,
        user: null,
        isGuest: false,

        setAuth: (token, user) => set({ token, user, isGuest: false }),
        setGuest: () => set({ token: null, user: null, isGuest: true }),
        clearAuth: () => set({ token: null, user: null, isGuest: false }),

        isAuthenticated: () => !!get().token,
      }),
      {
        name: 'auth-storage',
        storage: createJSONStorage(() => AsyncStorage),
        // Only persist specific keys — avoid persisting transient state
        partialize: (state) => ({ token: state.token, user: state.user, isGuest: state.isGuest }),
      }
    ),
    { name: 'AuthStore' }  // shows in React DevTools
  )
);
```

### Store with async actions
```ts
// lib/application/store/tasksStore.ts
import { create } from 'zustand';
import { fetchTasks, createTask, updateTask, deleteTask } from '../services/tasks/tasksService';
import type { TasksStoreState } from '@/lib/types/store/TasksStore';

export const useTasksStore = create<TasksStoreState>()((set, get) => ({
  tasks: [],
  isLoading: false,
  error: null,

  loadTasks: async () => {
    set({ isLoading: true, error: null });
    try {
      const tasks = await fetchTasks();
      set({ tasks, isLoading: false });
    } catch (err) {
      set({ error: err as Error, isLoading: false });
    }
  },

  addTask: async (dto) => {
    const task = await createTask(dto);
    set((s) => ({ tasks: [task, ...s.tasks] }));
  },

  updateTask: async (id, patch) => {
    // Optimistic update
    set((s) => ({ tasks: s.tasks.map((t) => t.id === id ? { ...t, ...patch } : t) }));
    try {
      await updateTask(id, patch);
    } catch {
      // Rollback on failure
      await get().loadTasks();
    }
  },

  deleteTask: async (id) => {
    const snapshot = get().tasks;
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    try {
      await deleteTask(id);
    } catch {
      set({ tasks: snapshot }); // rollback
    }
  },
}));
```

### Slice pattern for large stores
```ts
// Split a large store into slices, compose them
import { create } from 'zustand';
import type { StateCreator } from 'zustand';

interface FilterSlice {
  filter: string;
  setFilter: (f: string) => void;
}

interface SortSlice {
  sortBy: 'date' | 'name';
  setSortBy: (s: 'date' | 'name') => void;
}

type StoreState = FilterSlice & SortSlice;

const createFilterSlice: StateCreator<StoreState, [], [], FilterSlice> = (set) => ({
  filter: '',
  setFilter: (filter) => set({ filter }),
});

const createSortSlice: StateCreator<StoreState, [], [], SortSlice> = (set) => ({
  sortBy: 'date',
  setSortBy: (sortBy) => set({ sortBy }),
});

export const useListStore = create<StoreState>()((...args) => ({
  ...createFilterSlice(...args),
  ...createSortSlice(...args),
}));
```

---

## Async State Patterns (without React Query)

### Discriminated union for loading state
```ts
// lib/types/AsyncState.ts
export type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: Error };
```

### Custom data hook pattern
```ts
// lib/presentation/hooks/usePosts.ts
import { useState, useEffect, useCallback } from 'react';
import { fetchPosts } from '@/lib/infrastructure/api/requests/posts/fetchPosts';
import type { Post } from '@/lib/types/posts';
import type { AsyncState } from '@/lib/types/AsyncState';

export function usePosts() {
  const [state, setState] = useState<AsyncState<Post[]>>({ status: 'idle' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await fetchPosts();
      setState({ status: 'success', data });
    } catch (error) {
      setState({ status: 'error', error: error as Error });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return { state, reload: load };
}

// Usage in component
const { state, reload } = usePosts();

if (state.status === 'loading') return <Spinner />;
if (state.status === 'error') return <ErrorState onRetry={reload} />;
if (state.status === 'success') return <List data={state.data} />;
```

---

## Form Patterns (React Hook Form + Zod)

### Validator definition
```ts
// lib/application/validators/loginValidator.ts
import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().min(1, 'Required').email('Invalid email'),
  password: z.string().min(8, 'Minimum 8 characters'),
});

export type LoginDTO = z.infer<typeof LoginSchema>;
```

### Form hook (bridge between RHF and component)
```ts
// lib/presentation/hooks/useLogin.ts
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginDTO } from '@/lib/application/validators/loginValidator';
import { loginService } from '@/lib/application/services/auth/login';
import { useAuthStore } from '@/lib/application/store/authStore';
import { showMessage } from 'react-native-flash-message';
import { router } from 'expo-router';

export function useLogin() {
  const setAuth = useAuthStore((s) => s.setAuth);

  const form = useForm<LoginDTO>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit(async (dto) => {
    try {
      const { token, user } = await loginService(dto);
      setAuth(token, user);
      router.replace('/(tabs)');
    } catch (err) {
      showMessage({ message: (err as Error).message, type: 'danger' });
    }
  });

  return { form, onSubmit };
}
```

### Controlled input wiring
```tsx
import { Controller } from 'react-hook-form';

<Controller
  control={form.control}
  name="email"
  render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
    <CustomTextInput
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      error={error?.message}
      label="Email"
      keyboardType="email-address"
      autoCapitalize="none"
    />
  )}
/>
```

---

## Storage Patterns

### AsyncStorage — typed wrapper
```ts
// lib/infrastructure/storage/userSessionStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  SESSION: '@session',
  PREFERENCES: '@preferences',
} as const;

export const userSessionStorage = {
  async getSession(): Promise<Session | null> {
    const raw = await AsyncStorage.getItem(KEYS.SESSION);
    return raw ? (JSON.parse(raw) as Session) : null;
  },

  async setSession(session: Session): Promise<void> {
    await AsyncStorage.setItem(KEYS.SESSION, JSON.stringify(session));
  },

  async clearSession(): Promise<void> {
    await AsyncStorage.removeItem(KEYS.SESSION);
  },
};
```

### SQLite (react-native-sqlite-storage) — service pattern
```ts
// lib/infrastructure/storage/DatabaseInit.ts
import SQLite from 'react-native-sqlite-storage';

SQLite.enablePromise(true);

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  db = await SQLite.openDatabase({ name: 'app.db', location: 'default' });
  return db;
}

// lib/infrastructure/storage/DatabaseSchema.ts
import { getDatabase } from './DatabaseInit';

export async function initSchema(): Promise<void> {
  const db = await getDatabase();
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      completed INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      synced INTEGER DEFAULT 0
    );
  `);
}
```

---

## Offline Sync Architecture

### Sync queue pattern
```ts
// lib/application/services/tasks/syncQueueService.ts
import AsyncStorage from '@react-native-async-storage/async-storage';

type SyncOperation = {
  id: string;
  type: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: unknown;
  timestamp: number;
};

const QUEUE_KEY = '@sync_queue';

export const syncQueueService = {
  async enqueue(op: Omit<SyncOperation, 'id' | 'timestamp'>): Promise<void> {
    const queue = await this.getQueue();
    queue.push({ ...op, id: crypto.randomUUID(), timestamp: Date.now() });
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  },

  async getQueue(): Promise<SyncOperation[]> {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  },

  async remove(id: string): Promise<void> {
    const queue = await this.getQueue();
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue.filter((op) => op.id !== id)));
  },

  async flush(processFn: (op: SyncOperation) => Promise<void>): Promise<void> {
    const queue = await this.getQueue();
    for (const op of queue) {
      try {
        await processFn(op);
        await this.remove(op.id);
      } catch {
        break; // stop on first failure, retry later
      }
    }
  },
};
```

### Network-aware sync trigger
```ts
// lib/presentation/hooks/useSync.ts
import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { syncQueueService } from '@/lib/application/services/tasks/syncQueueService';
import { processOperation } from '@/lib/application/services/tasks/syncProcessor';

export function useSync() {
  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      if (state.isConnected) {
        syncQueueService.flush(processOperation);
      }
    });
  }, []);
}
```

---

## Context vs Zustand — When to Use Each

| Use Context for | Use Zustand for |
|----------------|-----------------|
| Theme (changes rarely, tree-wide) | Auth state (read by many components) |
| Navigation-scoped state | Tasks / domain data |
| Third-party provider wrappers | UI state shared across distant components |
| DI / service injection (inversify) | Persisted state (AsyncStorage-backed) |

```tsx
// Thin provider — just wraps a Zustand store for tree scoping
export const ThemeContext = createContext<Theme>(defaultTheme);

export function ThemeProvider({ children }: PropsWithChildren) {
  const theme = useThemeStore((s) => s.theme); // Zustand is the source of truth
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
```

---

## Zod Runtime Validation

Validate every API response at the infrastructure boundary — never trust raw network data.

```ts
// lib/types/tasks/TaskType.ts
import { z } from 'zod';

export const TaskSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  completed: z.boolean(),
  createdAt: z.string().datetime(),
});

export const TaskListSchema = z.array(TaskSchema);
export type Task = z.infer<typeof TaskSchema>;
```

```ts
// lib/infrastructure/api/requests/tasks/fetchTasks.ts
import { api } from '../../config/apiClient';
import { TaskListSchema, type Task } from '@/lib/types/tasks';

export async function fetchTasks(): Promise<Task[]> {
  const raw = await api.get('/tasks');
  return TaskListSchema.parse(raw); // throws ZodError if shape is wrong
}
```

---

## State Checklist

```
Store design:
- [ ] Each store has a type definition in lib/types/store/
- [ ] Stores use partialize to persist only what's needed
- [ ] Selectors used everywhere — no whole-store subscriptions
- [ ] useShallow used when selecting multiple fields

Data fetching:
- [ ] AsyncState<T> discriminated union used for loading states
- [ ] All hooks return { state, reload } shape
- [ ] Errors shown via react-native-flash-message

Forms:
- [ ] All schemas in lib/application/validators/
- [ ] useForm lives in a dedicated hook, not the screen component
- [ ] Every field uses Controller — no uncontrolled inputs

Storage:
- [ ] AsyncStorage access wrapped in typed service modules
- [ ] SQLite tables initialized via DatabaseInit + DatabaseSchema
- [ ] Offline queue used for all mutating operations

Validation:
- [ ] Zod schema defined for every API response type
- [ ] schema.parse() called in every request function
- [ ] ZodError caught and mapped to user-friendly message
```
