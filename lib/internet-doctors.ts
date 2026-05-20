import "server-only";
import { type Doctor } from "@/lib/doctors-data";

const DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const DEFAULT_OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const OSM_TIMEOUT_MS = 20_000;
const SEARCH_RADIUS_METERS = 8_000;
const CACHE_TTL_MS = 15 * 60 * 1000;

const specialtyRules: Array<{ specialty: Doctor["specialty"]; keywords: string[] }> = [
  {
    specialty: "Pulmonologist",
    keywords: ["pulmo", "respirat", "asthma", "lung", "chest"],
  },
  {
    specialty: "Cardiologist",
    keywords: ["cardio", "heart", "vascular"],
  },
  {
    specialty: "Neurologist",
    keywords: ["neuro", "brain", "stroke", "nerve", "epile"],
  },
  {
    specialty: "Orthopedist",
    keywords: ["ortho", "bone", "joint", "spine", "fracture"],
  },
  {
    specialty: "Gastroenterologist",
    keywords: ["gastro", "digest", "stomach", "liver", "hepat", "gi "],
  },
  {
    specialty: "General Physician",
    keywords: ["general", "family", "physician", "internal medicine"],
  },
];

type CacheEntry = {
  expiresAt: number;
  doctors: Doctor[];
};

type NominatimResult = {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    state_district?: string;
    state?: string;
    postcode?: string;
  };
};

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: {
    lat?: number;
    lon?: number;
  };
  tags?: Record<string, string>;
};

const doctorsCache = new Map<string, CacheEntry>();

const getNominatimUrl = () =>
  process.env.OSM_NOMINATIM_URL ?? process.env.DOCTORS_GEOCODE_URL ?? DEFAULT_NOMINATIM_URL;

const getOverpassUrl = () =>
  process.env.OSM_OVERPASS_URL ?? process.env.DOCTORS_OVERPASS_URL ?? DEFAULT_OVERPASS_URL;

const getUserAgent = () =>
  process.env.OSM_USER_AGENT ?? "medical-platform/0.1 (doctor-search)";

const fetchJson = async <T>(url: string, init?: RequestInit): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OSM_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": getUserAgent(),
        ...init?.headers,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`${response.status} ${text}`.trim());
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
};

const roundDistance = (distanceKm: number) => Math.round(distanceKm * 10) / 10;

const haversineDistanceKm = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) => {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
};

const buildAddress = (tags: Record<string, string>, fallbackCity: string) => {
  const parts = [
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] ?? tags["addr:neighbourhood"],
    tags["addr:city"] ?? fallbackCity,
    tags["addr:postcode"],
  ]
    .map((part) => part?.trim())
    .filter(Boolean);

  return parts.length > 0 ? parts.join(", ") : fallbackCity;
};

const buildSourceUrl = (type: OverpassElement["type"], id: number) =>
  `https://www.openstreetmap.org/${type}/${id}`;

const buildGoogleMapsUrl = (
  latitude: number | null,
  longitude: number | null,
  fallbackQuery: string,
) => {
  if (latitude !== null && longitude !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${latitude},${longitude}`,
    )}`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    fallbackQuery,
  )}`;
};

const inferSpecialty = (
  tags: Record<string, string>,
  preferredSpecialties: string[],
): Doctor["specialty"] => {
  const tagText = [
    tags["healthcare:speciality"],
    tags.speciality,
    tags.description,
    tags.healthcare,
    tags.amenity,
    tags.name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  for (const rule of specialtyRules) {
    if (rule.keywords.some((keyword) => tagText.includes(keyword))) {
      return rule.specialty;
    }
  }

  if (preferredSpecialties.length === 1) {
    const onlySpecialty = preferredSpecialties[0];
    if (
      onlySpecialty === "Pulmonologist" ||
      onlySpecialty === "Cardiologist" ||
      onlySpecialty === "Neurologist" ||
      onlySpecialty === "Orthopedist" ||
      onlySpecialty === "Gastroenterologist" ||
      onlySpecialty === "General Physician"
    ) {
      return onlySpecialty;
    }
  }

  return "General Physician";
};

const geocodePincode = async (pincode: string) => {
  const url = new URL(getNominatimUrl());
  url.searchParams.set("postalcode", pincode);
  url.searchParams.set("country", "India");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("addressdetails", "1");

  const results = await fetchJson<NominatimResult[]>(url.toString());
  const topResult = results[0];
  const lat = Number(topResult?.lat);
  const lon = Number(topResult?.lon);

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error("Could not find coordinates for that pincode.");
  }

  const address = topResult.address;
  const city =
    address?.city ??
    address?.town ??
    address?.village ??
    address?.suburb ??
    address?.county ??
    address?.state_district ??
    address?.state ??
    topResult.display_name ??
    `PIN ${pincode}`;

  return { lat, lon, city };
};

const searchNearbyProviders = async (lat: number, lon: number) => {
  const query = `
[out:json][timeout:25];
(
  node(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="doctors"];
  way(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="doctors"];
  relation(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="doctors"];
  node(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="doctor"];
  way(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="doctor"];
  relation(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="doctor"];
  node(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="clinic"];
  way(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="clinic"];
  relation(around:${SEARCH_RADIUS_METERS},${lat},${lon})["amenity"="clinic"];
  node(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="clinic"];
  way(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="clinic"];
  relation(around:${SEARCH_RADIUS_METERS},${lat},${lon})["healthcare"="clinic"];
);
out center tags;
`.trim();

  const response = await fetchJson<{ elements?: OverpassElement[] }>(
    getOverpassUrl(),
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
      },
      body: query,
    },
  );

  return response.elements ?? [];
};

const normalizeDoctor = (
  element: OverpassElement,
  pincode: string,
  fallbackCity: string,
  origin: { lat: number; lon: number },
  preferredSpecialties: string[],
): Doctor | null => {
  const tags = element.tags ?? {};
  const name = tags.name?.trim() || tags.operator?.trim();
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;

  if (
    !name ||
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return null;
  }

  const latitude = lat;
  const longitude = lon;

  const specialty = inferSpecialty(tags, preferredSpecialties);
  const distanceKm = roundDistance(
    haversineDistanceKm(origin.lat, origin.lon, latitude, longitude),
  );
  const phone = tags["contact:phone"]?.trim() || tags.phone?.trim() || null;
  const address = buildAddress(tags, fallbackCity);
  const about =
    tags.description?.trim() ||
    tags["healthcare:speciality"]?.trim() ||
    (tags.amenity === "clinic" || tags.healthcare === "clinic"
      ? "Nearby clinic listing from OpenStreetMap."
      : "Nearby doctor listing from OpenStreetMap.");

  return {
    id: `${element.type}-${element.id}`,
    name,
    specialty,
    gender: "unknown",
    experienceYears: null,
    patientStories: null,
    consultationFee: null,
    city: fallbackCity,
    address,
    phone,
    qualification: null,
    about,
    source: "OpenStreetMap",
    sourceUrl: buildSourceUrl(element.type, element.id),
    mapUrl: buildGoogleMapsUrl(latitude, longitude, `${name}, ${address}`),
    latitude,
    longitude,
    distanceKm,
    pincode,
  };
};

const preferredSpecialtyScore = (doctor: Doctor, preferredSpecialties: string[]) =>
  preferredSpecialties.includes(doctor.specialty) ? 1 : 0;

export const fetchInternetDoctors = async (
  pincode: string,
  count = 30,
  options?: {
    preferredSpecialties?: string[];
    minPreferredMatches?: number;
  },
): Promise<Doctor[]> => {
  const normalizedPincode = pincode.trim();
  if (!/^\d{6}$/.test(normalizedPincode)) {
    throw new Error("Valid 6-digit pincode is required.");
  }

  const preferredSpecialties =
    options?.preferredSpecialties?.map((item) => item.trim()).filter(Boolean) ?? [];
  const total = Math.max(5, Math.min(50, count));
  const cacheKey = JSON.stringify({
    pincode: normalizedPincode,
    preferredSpecialties,
    total,
  });
  const cached = doctorsCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.doctors;
  }

  const origin = await geocodePincode(normalizedPincode);
  const providers = await searchNearbyProviders(origin.lat, origin.lon);
  const dedupe = new Set<string>();

  const doctors = providers
    .map((provider) =>
      normalizeDoctor(
        provider,
        normalizedPincode,
        origin.city,
        { lat: origin.lat, lon: origin.lon },
        preferredSpecialties,
      ),
    )
    .filter((doctor): doctor is Doctor => doctor !== null)
    .filter((doctor) => {
      const dedupeKey = `${doctor.name.toLowerCase()}|${doctor.address.toLowerCase()}`;
      if (dedupe.has(dedupeKey)) return false;
      dedupe.add(dedupeKey);
      return true;
    })
    .sort((a, b) => {
      const preferredScoreDiff =
        preferredSpecialtyScore(b, preferredSpecialties) -
        preferredSpecialtyScore(a, preferredSpecialties);
      if (preferredScoreDiff !== 0) return preferredScoreDiff;

      const distanceA = a.distanceKm ?? Number.POSITIVE_INFINITY;
      const distanceB = b.distanceKm ?? Number.POSITIVE_INFINITY;
      if (distanceA !== distanceB) return distanceA - distanceB;

      return a.name.localeCompare(b.name);
    })
    .slice(0, total);

  if (doctors.length === 0) {
    throw new Error("No live doctor listings were found near that pincode.");
  }

  doctorsCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    doctors,
  });

  return doctors;
};

export const fetchInternetDoctorById = async (id: string) => {
  const [type, ...idParts] = id.split("-");
  if (
    (type !== "node" && type !== "way" && type !== "relation") ||
    !/^\d+$/.test(idParts.join("-"))
  ) {
    return null;
  }

  for (const entry of doctorsCache.values()) {
    const matched = entry.doctors.find((doctor) => doctor.id === id);
    if (matched) return matched;
  }

  return null;
};
