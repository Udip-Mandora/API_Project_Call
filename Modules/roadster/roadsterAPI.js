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
const AU_KM = 149597870.7;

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
    const response = await fetch(`${HORIZONS}?${params}`, { signal: AbortSignal.timeout(10000) });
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

    // Positions in the plane of Earth's orbit, in AU, with the Sun at (0, 0).
    // Earth = Roadster's position from the Sun minus its position from Earth; same for Mars.
    const roadster = { x: field(fromSun, "X") / AU_KM, y: field(fromSun, "Y") / AU_KM };
    const earth = {
        x: roadster.x - field(fromEarth, "X") / AU_KM,
        y: roadster.y - field(fromEarth, "Y") / AU_KM,
    };
    const mars = {
        x: roadster.x - field(fromMars, "X") / AU_KM,
        y: roadster.y - field(fromMars, "Y") / AU_KM,
    };

    return {
        ...launch,
        dataDate: epochOf(fromSun),
        eccentricity: field(elements, "EC"),
        inclinationDeg: field(elements, "IN"),
        periodDays: field(elements, "PR") / 86400,
        perihelionAu: field(elements, "QR") / AU_KM,
        aphelionAu: field(elements, "AD") / AU_KM,
        speedKph: speedKms * 3600,
        speedMph: speedKms * 3600 * KM_TO_MI,
        earthDistanceKm: earthKm,
        earthDistanceMi: earthKm * KM_TO_MI,
        marsDistanceKm: marsKm,
        marsDistanceMi: marsKm * KM_TO_MI,
        sunDistanceKm: sunKm,
        orbitMap: orbitMap({
            roadster,
            earth,
            mars,
            semiMajorAu: field(elements, "A") / AU_KM,
            eccentricity: field(elements, "EC"),
            // Longitude of perihelion: where the orbit comes closest to the Sun.
            perihelionDeg: field(elements, "OM") + field(elements, "W"),
        }),
    };
}

// Turns positions in AU into coordinates for a 400 x 400 SVG with the Sun in the middle.
// The Roadster's orbit is tilted only about 1 degree, so a flat drawing is accurate.
function orbitMap({ roadster, earth, mars, semiMajorAu, eccentricity, perihelionDeg }) {
    const size = 400;
    const centre = size / 2;
    const scale = (centre - 24) / (semiMajorAu * (1 + eccentricity));
    const point = ({ x, y }) => ({
        x: +(centre + x * scale).toFixed(1),
        y: +(centre - y * scale).toFixed(1),
    });
    const radius = ({ x, y }) => +(Math.hypot(x, y) * scale).toFixed(1);

    const p = semiMajorAu * (1 - eccentricity * eccentricity);
    const turn = (perihelionDeg * Math.PI) / 180;
    const path = [];
    for (let deg = 0; deg <= 360; deg += 4) {
        const nu = (deg * Math.PI) / 180;
        const r = p / (1 + eccentricity * Math.cos(nu));
        const { x, y } = point({ x: r * Math.cos(nu + turn), y: r * Math.sin(nu + turn) });
        path.push(`${deg === 0 ? "M" : "L"}${x} ${y}`);
    }

    return {
        size,
        centre,
        roadsterPath: `${path.join(" ")} Z`,
        roadster: point(roadster),
        earth: { ...point(earth), orbit: radius(earth) },
        mars: { ...point(mars), orbit: radius(mars) },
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

// For the home page: the Roadster data if it arrives within `ms`, otherwise null.
// A slow answer still fills the cache for the next visitor.
function getRoadsterDataQuickly(ms) {
    const data = getRoadsterData().catch((error) => {
        console.error(error);
        return null;
    });
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), ms));
    return Promise.race([data, timeout]);
}

module.exports = {
    getRoadsterData,
    getRoadsterDataQuickly,
};
