> **Resolution (2026-08-29):** [vuejs/core#15369](https://github.com/vuejs/core/issues/15369) closed as not planned — dual is an unsupported duplicate-runtime graph. Soft HMR works under stock and under pinned (ue → ue.runtime.esm-bundler.js + optimizeDeps.exclude). See README.

### Vue version

3.6.0-rc.6

### Link to minimal reproduction

https://github.com/bompus/vapor-hmr-repro

### Steps to reproduce

1. Clone https://github.com/bompus/vapor-hmr-repro and install (`bun install` / `npm i` / `pnpm i`).
2. Soft HMR **works** (control):

```bash
bun run probe:hmr
# expect softHmrUpdated: true
```

3. Soft HMR **fails** when `vue` is aliased to a shim that re-exports raw `@vue/runtime-vapor` while `main` still imports `createVaporApp` from bare `@vue/runtime-vapor` (Vite prebundle):

```bash
bun run probe:hmr:dual
# expect softHmrUpdated: false (mount still succeeds; label stuck at hmr-marker-v1)
```

`probe:hmr:dual` clears `node_modules/.vite` first — a cache warmed under `stock` can mask the dual failure.

Manual: `REPRO_MODE=dual bunx vite --port 5188`, open the app, edit `src/App.vue` (`hmr-marker-v1` → `v2`), observe the heading not updating without a full reload.

### What is expected?

After editing the vapor SFC, soft HMR updates the DOM marker the same way it does in the stock (no-alias) control — without a full page reload.

### What is actually happening?

- **stock** (`bun run probe:hmr`): soft HMR updates the marker (`softHmrUpdated: true`).
- **dual** (`bun run probe:hmr:dual`): app mounts, but soft HMR does **not** update the marker (`softHmrUpdated: false`).

Transformed imports under dual: SFC helpers come from the aliased `vue` shim (raw vapor dist); `createVaporApp` comes from Vite’s prebundled `@vue/runtime-vapor`.

In a larger app with a similar dual graph we also hit:

`TypeError: Cannot read properties of null (reading 'isMounted')` at `ensureMounted` → `applyTextModel` (stack mixing `.vite/deps/@vue_runtime-vapor.js` with raw `runtime-vapor.esm-bundler.js`).

### System Info

```shell
System:
  OS: Windows 11 10.0.26200
  CPU: (32) x64 AMD Ryzen 9 9950X3D 16-Core Processor
  Memory: 70.52 GB / 127.38 GB
Binaries:
  Node: 26.7.0
  npm: 11.19.0
  bun: 1.4.0
Browsers:
  Edge: Chromium (151.0.4129.107)
npmPackages:
  vue: 3.6.0-rc.6
  vite: 8.2.2
  @vitejs/plugin-vue: 6.0.8 (features.vapor: true)
```

### Any additional comments?

Filing as a vapor + Vite graph / HMR footgun: SFCs resolve vapor helpers via `vue`, but `createVaporApp` is not on `vue`’s runtime ESM entry and typically comes from `@vue/runtime-vapor`, so aliases easily desync the two.

Possible directions (not prescribing a fix): export `createVaporApp` from the same `vue` entry SFCs use; have `@vitejs/plugin-vue` import vapor helpers from `@vue/runtime-vapor` consistently; or document / warn on mismatched graphs. Happy to move this to `vitejs/vite-plugin-vue` if that’s a better home.

Related:

- https://github.com/vuejs/core/issues/14416
- https://github.com/vuejs/core/issues/13687
