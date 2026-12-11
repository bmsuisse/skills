---
name: tanstack-best-practices
description: >
  TanStack Query and Router in React: query keys, staleTime, invalidation, mutations, cancelling requests,
  type-safe routes, search params, loaders, Query + Router integration. Trigger on useQuery, useMutation,
  queryOptions, ensureQueryData, createFileRoute, validateSearch, staleTime, optimistic updates.
---

# TanStack Query + Router

## BMS stack: use these instead of hand-rolling

- **API client:** if the backend has an OpenAPI schema, use the generated SDK and `@tanstack/react-query.gen.ts` options (see [openapi-typed-client](../init-app-stack/references/openapi-typed-client.md)). Their keys are typed already; write key factories only for hand-written `queryFn`s.
- **Load/error/empty UI, tables, forms:** `@bmsuisse/ui` and `@bmsuisse/datagrid`, see the `bmsui` skill. `AsyncBoundary` instead of own boundaries/skeletons, `DataGrid` (server mode) instead of `useReactTable`, `FormField` + TanStack Form instead of react-hook-form.
- Wire `DataGrid` server mode like any paginated query: grid state in the `queryKey`, forward `signal`.

## Query

- Keys are arrays with every dependency: `['todo', id]`. Factories for many query types; combine with `queryOptions()` and reuse it in components and loaders.

  ```tsx
  export const todoKeys = {
    all: ['todos'] as const,
    list: (f: Filters) => [...todoKeys.all, 'list', f] as const,
    detail: (id: number) => [...todoKeys.all, 'detail', id] as const,
  }
  export const todoQueries = {
    detail: (id: number) => queryOptions({ queryKey: todoKeys.detail(id), queryFn: () => fetchTodo(id), staleTime: 5 * 60_000 }),
  }
  ```

- `staleTime` by change rate (default 0 refetches on every mount): live 0, notifications 30s–1min, user content 1–5min, reference data 10–30min, static `Infinity` (then invalidate after every mutation).
- Invalidate narrowly (`{ queryKey: todoKeys.all }`), never `invalidateQueries()` bare.
- `initialData` is cache (respects `staleTime`); `placeholderData` is not cached. Pagination: `placeholderData: keepPreviousData`.
- Mutations: invalidate related queries in `onSuccess`; `isPending`, not `isLoading`. Optimistic updates, `select`, `useQueries`, retry policy: [references/performance-and-errors.md](references/performance-and-errors.md).
- `useSuspenseQuery` errors: pair the boundary with `useQueryErrorResetBoundary`, or "Try again" does nothing (`AsyncBoundary` covers `useQuery`).

### Cancel superseded requests

TanStack aborts the `signal` when a key is no longer observed, but only if the `queryFn` passes it on. Otherwise old searches keep running on the server (pgdevkit backends cancel the Postgres query when the client disconnects).

```tsx
useQuery({
  queryKey: ['customer-search', debouncedQ],
  queryFn: async ({ signal }) => (await searchCustomers({ query: { q: debouncedQ }, signal, throwOnError: true })).data,
  enabled: debouncedQ.length >= 2,
  placeholderData: keepPreviousData,
})
```

- Generated `xOptions()` already forward `signal`. Wrappers (`fetchUsers(state, signal?)`, combobox `search`) must too.
- Debounce the key, not the fetch. No `AbortController` + `useEffect` for data that fits `useQuery`.
- Aborted is not an error: never toast `AbortError`/`CancelledError`. Never abort writes.
- A key also fetched imperatively (`fetchQuery`, hover prefetch): a `queryFn` that consumes `signal` is cancelled when its last observer unsubscribes (StrictMode does this in dev), rejecting the joined `fetchQuery` promises with `CancelledError`. Don't consume `signal` there, or retry once on `isCancelledError` and catch it in callers. A `fetchQuery` without observers never aborts by itself; use `cancelQueries`.
- Request replays (401 interceptor) keep the original `signal`.

## Router

- Register the router once (`declare module '@tanstack/react-router' { interface Register { router: typeof router } }`); use `Route.useParams()` / `Route.useSearch()`. File-based routes, thin route files.
- Loaders: `queryClient.ensureQueryData(opts)` (not `prefetchQuery`, which swallows errors), component reads with `useSuspenseQuery`. Parallel/deferred loads, code splitting, tests: [references/advanced-router-patterns.md](references/advanced-router-patterns.md).
- Search params are user input: `validateSearch` with a schema using `.catch()` defaults; update with `search: (prev) => ({ ...prev, page: 1 })`; pass them to the loader via `loaderDeps`.
- `<Link>` for user navigation, `useNavigate` for redirects. `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 0`.
- Pass `QueryClient` via router context (`createRootRouteWithContext`), not a singleton; SSR via `setupRouterSsrQueryIntegration`.

## Pitfalls

| Pitfall | Fix |
|---|---|
| Key mismatch across files | Key factory / `queryOptions` |
| `prefetchQuery` in loader | `ensureQueryData` |
| Optimistic update without `cancelQueries`, rollback | Snapshot in `onMutate`, restore in `onError` |
| `select` with unstable function | `useCallback` |
| `useQuery` in a loop | `useQueries` |
| `queryFn` ignores `signal` | Pass it on |
| Hand-written fetch for an OpenAPI endpoint | Generated `xOptions()` |
| Hand-rolled table state | `<DataGrid>` |
