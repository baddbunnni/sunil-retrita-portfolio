// Public values only. The publishable (anon) key cannot read any table on its own:
// every table needs a signed-in session that passed the authenticator step.
// Only the origin is used, so a pasted URL with an extra path such as /rest/v1/
// (as the Supabase dashboard shows it) still works.
function origin(raw: string) {
  try { return raw ? new URL(raw.trim()).origin : ""; } catch { return ""; }
}
export const supabaseUrl = origin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const supabaseConfigured = Boolean(supabaseUrl && supabaseKey);
