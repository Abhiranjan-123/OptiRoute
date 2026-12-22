import { NextResponse } from "next/server";

const FALLBACK_COORDS = {
  begusarai: { lat: 25.4182, lon: 86.1272, display_name: "Begusarai, Bihar, India" },
  patna: { lat: 25.5941, lon: 85.1376, display_name: "Patna, Bihar, India" },
  muzaffarpur: { lat: 26.1197, lon: 85.391, display_name: "Muzaffarpur, Bihar, India" },
  gaya: { lat: 24.7914, lon: 85.0002, display_name: "Gaya, Bihar, India" },
  hajipur: { lat: 25.6858, lon: 85.2146, display_name: "Hajipur, Bihar, India" },
  darbhanga: { lat: 26.1542, lon: 85.8918, display_name: "Darbhanga, Bihar, India" },
  bhagalpur: { lat: 25.2425, lon: 86.9842, display_name: "Bhagalpur, Bihar, India" },
  purnia: { lat: 25.7771, lon: 87.4753, display_name: "Purnia, Bihar, India" },
};

const cache = new Map();
const TTL_MS = 1000 * 60 * 60 * 24;

function normalizeKey(q) {
  return q.toLowerCase().replace(/,\s*india$/i, "").trim();
}

function getFallback(q) {
  const key = normalizeKey(q);
  if (FALLBACK_COORDS[key]) return FALLBACK_COORDS[key];
  const hit = Object.entries(FALLBACK_COORDS).find(([city]) => key.includes(city));
  return hit ? hit[1] : null;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();

  if (!q) {
    return NextResponse.json({ error: "Missing query parameter q" }, { status: 400 });
  }

  const cacheKey = normalizeKey(q);
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ ...cached.data, source: "cache" });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "OptiRoute/1.0 (optiroute-support@example.com)",
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status}`);
    }

    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0) {
      const data = {
        lat: Number(rows[0].lat),
        lon: Number(rows[0].lon),
        display_name: rows[0].display_name,
        source: "nominatim",
      };
      cache.set(cacheKey, { data, expiresAt: Date.now() + TTL_MS });
      return NextResponse.json(data);
    }

    const fallback = getFallback(q);
    if (fallback) {
      return NextResponse.json({ ...fallback, source: "fallback" });
    }

    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  } catch (err) {
    const fallback = getFallback(q);
    if (fallback) {
      return NextResponse.json({
        ...fallback,
        source: "fallback",
        warning: err instanceof Error ? err.message : "Geocoder unavailable",
      });
    }
    return NextResponse.json(
      { error: "Geocoding failed", detail: err instanceof Error ? err.message : "Unknown error" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
