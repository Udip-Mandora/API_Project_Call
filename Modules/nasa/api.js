// Mars photos from NASA.
// Curiosity's cameras come from NASA's raw image feed (the same data behind
// mars.nasa.gov's raw images page), so every page shows the rover's latest photos.
// Opportunity's PANCAM comes from the NASA Image and Video Library.
// Neither source needs an API key.

const RAW_IMAGES = "https://mars.nasa.gov/api/v1/raw_image_items/";
const IMAGE_LIBRARY = "https://images-api.nasa.gov/search";
const FEED_PAGE_SIZE = 24; // feed rows per page; about half are thumbnails we skip
const LIBRARY_PAGE_SIZE = 12;
const CACHE_MS = 15 * 60 * 1000;
const TIMEOUT_MS = 8000;

// One entry per camera page, in the order they are shown.
// `instrument` is the camera's ID in the raw image feed.
const cameras = {
    fhaz: {
        code: "FHAZ",
        rover: "Curiosity",
        name: "Front Hazard Avoidance Camera",
        job: "Spots rocks and drops in front of the wheels.",
        about: "A pair of wide-angle cameras low on the front of the rover. Curiosity uses them to spot rocks, slopes and drops before it drives, and to watch the robotic arm at work.",
        instrument: "FHAZ_LEFT_B",
    },
    rhaz: {
        code: "RHAZ",
        rover: "Curiosity",
        name: "Rear Hazard Avoidance Camera",
        job: "Watches behind the rover when it reverses.",
        about: "The rear pair of hazard cameras. They keep watch behind the rover so it can back up and turn without running into anything.",
        instrument: "RHAZ_LEFT_B",
    },
    mast: {
        code: "MAST",
        rover: "Curiosity",
        name: "Mast Camera",
        job: "Colour landscape views from about 2 m up.",
        about: "Mastcam sits on top of the rover's mast at about human eye height. It takes the colour photos of the landscape that most people picture when they think of Mars.",
        instrument: "MAST_LEFT",
    },
    chemcam: {
        code: "CHEMCAM",
        rover: "Curiosity",
        name: "Chemistry and Camera Complex",
        job: "Close-ups of rock spots hit by its laser.",
        about: "ChemCam fires a laser at rocks up to 7 m away and reads the light from the spark to work out what they are made of. Its Remote Micro-Imager photographs each target spot.",
        instrument: "CHEMCAM_RMI",
    },
    mahlicam: {
        code: "MAHLI",
        rover: "Curiosity",
        name: "Mars Hand Lens Imager",
        job: "Magnified views of soil and rock grains.",
        about: "A colour camera on the end of the robotic arm that works like a geologist's hand lens, showing grains of soil and rock up close. It also takes Curiosity's selfies.",
        instrument: "MAHLI",
    },
    mardicam: {
        code: "MARDI",
        rover: "Curiosity",
        name: "Mars Descent Imager",
        job: "Points straight down at the ground below.",
        about: "Mounted under the rover, MARDI filmed Curiosity's landing in 2012. Now it photographs the ground directly beneath the rover.",
        instrument: "MARDI",
    },
    navcam: {
        code: "NAVCAM",
        rover: "Curiosity",
        name: "Navigation Camera",
        job: "Stereo views used to plan each drive.",
        about: "Black-and-white stereo cameras on the mast. The team on Earth uses their 3D views to plan where Curiosity drives and where it points its instruments.",
        instrument: "NAV_LEFT_B",
    },
    pancam: {
        code: "PANCAM",
        rover: "Opportunity",
        name: "Panoramic Camera",
        job: "Opportunity's colour panoramas, 2004–2018.",
        about: "Opportunity's high-resolution colour camera photographed Meridiani Planum during a mission planned for 90 days that lasted almost 15 years. These photos come from NASA's image library.",
        instrument: null,
    },
};

const cache = new Map();

async function cached(key, load) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) {
        return hit.value;
    }
    const value = await load();
    cache.set(key, { at: Date.now(), value });
    return value;
}

async function getJson(url) {
    const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
        throw new Error(`Request failed (${response.status}): ${url}`);
    }
    return response.json();
}

// One page of full-size photos from one of Curiosity's cameras, newest first.
async function getCuriosityPhotos(instrument, page) {
    const params = new URLSearchParams({
        order: "sol desc",
        per_page: String(FEED_PAGE_SIZE),
        page: String(page),
        condition_1: "msl:mission",
        condition_2: `${instrument}:instrument`,
    });
    const data = await getJson(`${RAW_IMAGES}?${params}`);
    const photos = data.items
        .filter((item) => !item.is_thumbnail && item.https_url)
        .map((item) => ({
            src: item.https_url,
            sol: item.sol,
            label: `SOL ${item.sol}`,
            caption: (item.date_taken || "").slice(0, 10),
        }));
    return {
        photos,
        hasMore: (page + 1) * FEED_PAGE_SIZE < (data.total || 0),
    };
}

// Opportunity's PANCAM photos from the NASA Image and Video Library.
async function getOpportunityPancamPhotos(page) {
    const params = new URLSearchParams({
        q: "Opportunity panoramic camera",
        media_type: "image",
        page_size: String(LIBRARY_PAGE_SIZE),
        page: String(page + 1),
    });
    const data = await getJson(`${IMAGE_LIBRARY}?${params}`);
    const photos = data.collection.items
        .filter((item) => item.links && item.links.length)
        .map((item) => ({
            src: item.links[0].href,
            sol: null,
            label: (item.data[0].date_created || "").slice(0, 4),
            caption: item.data[0].title,
        }));
    const total = (data.collection.metadata && data.collection.metadata.total_hits) || 0;
    return { photos, hasMore: (page + 1) * LIBRARY_PAGE_SIZE < total };
}

// `page` counts from 0 (newest photos).
function getCameraPhotos(slug, page = 0) {
    const camera = cameras[slug];
    return cached(`${slug}:${page}`, () =>
        camera.instrument
            ? getCuriosityPhotos(camera.instrument, page)
            : getOpportunityPancamPhotos(page)
    );
}

// The newest photo from every camera, for the cards on the home page.
// A camera whose feed fails just gets no cover instead of breaking the page.
async function getCameraCovers() {
    const slugs = Object.keys(cameras);
    const results = await Promise.allSettled(slugs.map((slug) => getCameraPhotos(slug, 0)));
    const covers = {};
    let latestSol = null;
    results.forEach((result, index) => {
        if (result.status !== "fulfilled") {
            console.error(result.reason);
            return;
        }
        const photo = result.value.photos[0] || null;
        covers[slugs[index]] = photo;
        if (photo && photo.sol !== null && (latestSol === null || photo.sol > latestSol)) {
            latestSol = photo.sol;
        }
    });
    return { covers, latestSol };
}

module.exports = {
    cameras,
    getCameraPhotos,
    getCameraCovers,
};
