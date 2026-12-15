/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_TAPTAP_LEADERBOARD_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
