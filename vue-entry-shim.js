/**
 * `vue` alias that re-exports vapor + DOM, and *also* re-exports core internals
 * from the deep ESM path. Vite's prebundled `@vue/runtime-vapor` closes over
 * `@vue/runtime-core` via package exports — a second module instance.
 */
export * from "./node_modules/@vue/runtime-dom/dist/runtime-dom.esm-bundler.js";
export {
  currentInstance,
  getCurrentInstance,
  initFeatureFlags,
  queueJob,
  queuePostFlushCb,
  setCurrentInstance,
  restoreCurrentInstance,
  createAppAPI,
  onMounted,
  onBeforeMount,
  onUnmounted,
  onBeforeUnmount,
  onUpdated,
  onBeforeUpdate,
} from "./node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js";
export * from "./node_modules/@vue/runtime-vapor/dist/runtime-vapor.esm-bundler.js";
