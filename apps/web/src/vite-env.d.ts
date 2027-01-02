/// <reference types="vite/client" />

// Firebase web config (spec #67, ADR-0004) — see .env.example. Public
// identifiers, not secrets; provided via Vite env vars at build/dev time.
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
