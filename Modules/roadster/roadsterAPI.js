// Live tracking data for the Tesla Roadster launched on the first Falcon Heavy.
// The SpaceX API this project used is offline, so positions and orbit now come from
// NASA JPL's Horizons system (https://ssd.jpl.nasa.gov/horizons/), which tracks the
// Roadster as object -143205. No API key is needed.

const HORIZONS = "https://ssd.jpl.nasa.gov/api/horizons.api";
const ROADSTER_ID = "-143205";
const SUN = "500@10";
const EARTH = "500@399";
const MARS = "500@499";
const KM_TO_MI = 0.621371;
const CACHE_MS = 60 * 60 * 1000; // Horizons data changes slowly: refresh hourly

// Fixed facts about the launch and the car.
const launch = {
    name: "Elon Musk's Tesla Roadster",
    launchDateUtc: "2018-02-06 20:45 UTC",
    launchVehicle: "Falcon Heavy (test flight)",
    launchMassKg: 1350,
    noradId: 43205,
    orbitType: "Heliocentric (orbits the Sun, crossing the orbit of Mars)",
};

let cache = { at: 0, data: null };

function dayRange() {
    const start = new Date();
    const stop = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const iso = (d) => d.toISOString().slice(0, 10);
    return { start: iso(start), stop: iso(stop) };
}

// Runs one Horizons query and returns the text of the first data record.
async function horizons(ephemType, center, extra = {}) {
    const { start, stop } = dayRange();
    const params = new URLSearchParams({
        format: "json",
        COMMAND: `'${ROADSTER_ID}'`,
        OBJ_DATA: "'NO'",
        MAKE_EPHEM: "'YES'",
        EPHEM_TYPE: `'${ephemType}'`,
        CENTER: `'${center}'`,
        START_TIME: `'${start}'`,
        STOP_TIME: `'${stop}'`,
        STEP_SIZE: "'1 d'",
        OUT_UNITS: "'KM-S'",
        ...extra,
    });
    const response = await fetch(`${HORIZONS}?${params}`);
    if (!response.ok) {
        throw new Error(`Horizons request failed (${response.status})`);
    }
    const { result } = await response.json();
    const match = /\$\$SOE([\s\S]*?)\$\$EOE/.exec(result || "");
    if (!match) {
        throw new Error("Horizons returned no data");
    }
    return match[1];
}

function field(text, name) {
    const match = new RegExp(`\\b${name}\\s*=\\s*([-+]?[\\d.]+(?:E[-+]?\\d+)?)`).exec(text);
    if (!match) {
        throw new Error(`Missing ${name} in Horizons data`);
    }
    return Number(match[1]);
}

function epochOf(text) {
    const match = /A\.D\.\s+(\d{4}-\w{3}-\d{2})/.exec(text);
    return match ? match[1] : "";
}

async function fetchRoadster() {
    // Horizons answers 503 to parallel requests from one client, so query one at a time.
    const vectors = { VEC_TABLE: "'3'" };
    const fromSun = await horizons("VECTORS", SUN, vectors);
    const fromEarth = await horizons("VECTORS", EARTH, vectors);
    const fromMars = await horizons("VECTORS", MARS, vectors);
    const elements = await horizons("ELEMENTS", SUN);

    const speedKms = Math.hypot(field(fromSun, "VX"), field(fromSun, "VY"), field(fromSun, "VZ"));
    const earthKm = field(fromEarth, "RG");
    const marsKm = field(fromMars, "RG");
    const sunKm = field(fromSun, "RG");

    return {
        ...launch,
        dataDate: epochOf(fromSun),
        eccentricity: field(elements, "EC"),
        inclinationDeg: field(elements, "IN"),
        periodDays: field(elements, "PR") / 86400,
        speedKph: speedKms * 3600,
        speedMph: speedKms * 3600 * KM_TO_MI,
        earthDistanceKm: earthKm,
        earthDistanceMi: earthKm * KM_TO_MI,
        marsDistanceKm: marsKm,
        marsDistanceMi: marsKm * KM_TO_MI,
        sunDistanceKm: sunKm,
    };
}

async function getRoadsterData() {
    if (cache.data && Date.now() - cache.at < CACHE_MS) {
        return cache.data;
    }
    const data = await fetchRoadster();
    cache = { at: Date.now(), data };
    return data;
}

module.exports = {
    getRoadsterData,
};
