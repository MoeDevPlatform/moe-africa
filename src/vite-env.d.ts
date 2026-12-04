/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_DEMO_MODE_ENABLED?: string;
  readonly VITE_DEMO_API_BASE_URL?: string;
  /** Clerk publishable key (pk_test_… / pk_live_…). Omit to disable Clerk. */
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
