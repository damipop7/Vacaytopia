/**
 * GET /functions/v1/place-photo?id=<experience uuid>&n=<photo #, default 0>
 * → 302 to a fresh Google photo for that listing, or 404 (the page then shows
 *   its fallback / drops that gallery slide). Used directly as an <img src>, so
 *   it is public: deploy with --no-verify-jwt. Logic, caching and the spend cap
 *   live in ../_shared/placePhoto.ts.
 *
 * Secrets: GOOGLE_PLACES_API_KEY (server key), optional PHOTO_DAILY_CAP (default 300).
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseIndex, resolvePlacePhoto } from "../_shared/placePhoto.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);
const GOOGLE_KEY = Deno.env.get("GOOGLE_PLACES_API_KEY") ?? "";
const DAILY_CAP = Number(Deno.env.get("PHOTO_DAILY_CAP") ?? "300");

const deps = {
  async getListing(id: string) {
    const { data } = await supabase.from("experiences").select("id, google_place_id, google_photos")
      .eq("id", id).eq("is_active", true).maybeSingle();
    return data;
  },
  async getUri(id: string, idx: number) {
    const { data } = await supabase.from("place_photo_cache").select("photo_uri, checked_at")
      .eq("experience_id", id).eq("idx", idx).maybeSingle();
    return data;
  },
  async putUri(id: string, idx: number, uri: string, checkedAt: string) {
    await supabase.from("place_photo_cache").upsert({ experience_id: id, idx, photo_uri: uri, checked_at: checkedAt });
  },
  async putNames(id: string, names: string[]) {
    await supabase.from("experiences").update({ google_photos: names }).eq("id", id);
  },
  async takeBudget(calls: number) {
    const { data, error } = await supabase.rpc("take_photo_budget", { n: calls, cap: DAILY_CAP });
    return !error && data === true;
  },
  fetch,
  googleKey: GOOGLE_KEY,
  now: () => Date.now(),
};

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response(null, { status: 405 });
  if (!GOOGLE_KEY) return new Response("not configured", { status: 503 });
  const url = new URL(req.url);
  try {
    const r = await resolvePlacePhoto(url.searchParams.get("id") ?? "", parseIndex(url.searchParams.get("n")), deps);
    const headers: Record<string, string> = {
      "Cache-Control": `public, max-age=${r.maxAge}`,
      "Access-Control-Allow-Origin": "*",
    };
    if (r.status === 302) return new Response(null, { status: 302, headers: { ...headers, Location: r.location } });
    return new Response(null, { status: 404, headers });
  } catch {
    return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  }
});
