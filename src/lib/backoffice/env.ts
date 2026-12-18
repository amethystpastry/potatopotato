// Server-only settings for the back office. Set these in Vercel > Settings > Environment Variables
// (never in the repository):
//   SUPABASE_URL              https://xxxx.supabase.co            (the Vercel–Supabase link adds this)
//   SUPABASE_SECRET_KEY       sb_secret_...   (or SUPABASE_SERVICE_ROLE_KEY, which the link adds)
//   SUPABASE_PUBLISHABLE_KEY  sb_publishable_... (or SUPABASE_ANON_KEY): only used to sign staff in
// Optional, for order emails (resend.com, after the sending domain is verified there):
//   RESEND_API_KEY   re_...
//   MAIL_FROM        e.g.  Amethyst Pastry & Cakes <orders@your-domain>
//   NOTIFY_EMAIL     where "new order" and "delivered" alerts go
//   REPLY_TO         where a customer's reply goes (default: NOTIFY_EMAIL)
const env = (...names: string[]) => {
  for (const n of names) if (process.env[n]) return process.env[n] as string;
  return "";
};

export const SB_URL = env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").replace(/\/+$/, "");
export const SB_SECRET = env("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
export const SB_PUBLIC = env("SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
export const RESEND = env("RESEND_API_KEY");
export const MAIL_FROM = env("MAIL_FROM");
export const NOTIFY = env("NOTIFY_EMAIL");
export const REPLY_TO = env("REPLY_TO") || NOTIFY;

/**
 * supabase : connected, the real thing.
 * preview  : this computer only (`next dev`) with no Supabase yet. Sample orders in a local file, no password.
 * off      : a deployed site with no Supabase. The shop works as before; /store says it is not connected.
 */
export const MODE: "supabase" | "preview" | "off" =
  SB_URL && SB_SECRET ? "supabase" : process.env.NODE_ENV === "development" ? "preview" : "off";
export const dbReady = () => MODE !== "off";
export const mailReady = () => !!(RESEND && MAIL_FROM);
