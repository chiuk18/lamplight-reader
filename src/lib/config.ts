// Server settings come from EXPO_PUBLIC_ variables (see .env.example).
// Without them the app runs in demo mode only.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const SERVER_CONFIGURED = /^https:\/\//.test(SUPABASE_URL) && SUPABASE_KEY.length > 10;

/** Largest PDF the app will open, in bytes. */
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
