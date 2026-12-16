/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Google sign in client id (public). Empty or missing turns Google sign in off. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
