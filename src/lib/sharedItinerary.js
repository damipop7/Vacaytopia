/**
 * One shared plan by its unguessable id (migration 041): the RPC returns only what this
 * page shows, never the owner's user id. Until 041 is applied the RPC doesn't exist,
 * so fall back to the old table read.
 */
export async function fetchSharedItinerary(client, id) {
  const { data, error } = await client.rpc("get_shared_itinerary", { p_id: id });
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    return client.from("itineraries").select("*").eq("id", id).maybeSingle();
  }
  if (error) return { data: null, error };
  return { data: (Array.isArray(data) ? data[0] : data) ?? null, error: null };
}
