export async function geocodeCity(city) {
  const query = city.includes(",") ? city : `${city}, India`;
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Geocode failed (${res.status})`);
  }
  return data;
}
