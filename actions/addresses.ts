"use server";

export async function searchAddresses(text: string) {
  if (typeof text !== "string" || text.trim().length < 3 || text.length > 300) {
    return {
      addresses: [],
      error: "Enter at least three characters of the address.",
    };
  }
  return getAddresses("v1/geocode/autocomplete", {
    text: text.trim(),
    limit: "5",
  });
}

export async function resolveAddress(placeId: string) {
  if (!placeId || placeId.length > 4096)
    return {
      addresses: [],
      error: "Select an address from the search results.",
    };
  return getAddresses("v2/place-details", { id: placeId });
}

async function getAddresses(endpoint: string, query: Record<string, string>) {
  const apiKey = process.env.GEOAPIFY_API_KEY;
  if (!apiKey)
    return { addresses: [], error: "Address search is not configured." };
  const url = new URL(`https://api.geoapify.com/${endpoint}`);
  url.search = new URLSearchParams({
    ...query,
    apiKey,
    lang: "en",
  }).toString();
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch {
    return {
      addresses: [],
      error: "Address search is unavailable. Try again.",
    };
  }
  if (!response.ok)
    return {
      addresses: [],
      error: "Address search is unavailable. Try again.",
    };
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== "object" ||
    !("features" in data) ||
    !Array.isArray(data.features)
  ) {
    return {
      addresses: [],
      error: "Address search is unavailable. Try again.",
    };
  }
  const addresses: { label: string; timezone: string; placeId: string }[] = [];
  for (const feature of data.features) {
    const result = feature?.properties;
    if (!result || typeof result !== "object") continue;
    if (
      typeof result.formatted !== "string" ||
      typeof result.place_id !== "string" ||
      typeof result.timezone?.name !== "string"
    )
      continue;
    if (addresses.some((address) => address.label === result.formatted))
      continue;
    addresses.push({
      label: result.formatted,
      timezone: result.timezone.name,
      placeId: result.place_id,
    });
  }
  return { addresses, error: "" };
}
