// vite.config.ts puts these in place of @supabase/realtime-js and @supabase/storage-js. FrogType uses neither, but
// supabase-js creates both clients in its constructor, so every visitor would download them (86 kB minified).
// To use Realtime or Storage, remove the two aliases.
export class RealtimeClient {
  /** supabase-js passes every new access token on to Realtime */
  async setAuth() {}
}
export class StorageClient {}
export class StorageApiError extends Error {}
