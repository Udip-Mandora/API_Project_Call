// Mars photos from NASA.
// Curiosity's cameras come from NASA's raw image feed (the same data behind
// mars.nasa.gov's raw images page), so every page shows the rover's latest photos.
// Opportunity's PANCAM comes from the NASA Image and Video Library.
// Neither source needs an API key.

const RAW_IMAGES = "https://mars.nasa.gov/api/v1/raw_image_items/";
const IMAGE_LIBRARY = "https://images-api.nasa.gov/search";
const PHOTOS_PER_PAGE = 12;

// One entry per camera page. `instrument` is the camera's ID in the raw image feed.
const cameras = {
    fhaz: { name: "Front Hazard Avoidance Camera", instrument: "FHAZ_LEFT_B" },
    rhaz: { name: "Rear Hazard Avoidance Camera", instrument: "RHAZ_LEFT_B" },
    mast: { name: "Mast Camera", instrument: "MAST_LEFT" },
    chemcam: { name: "Chemistry and Camera Complex", instrument: "CHEMCAM_RMI" },
    mahlicam: { name: "Mars Hand Lens Imager", instrument: "MAHLI" },
    mardicam: { name: "Mars Descent Imager", instrument: "MARDI" },
    navcam: { name: "Navigation Camera", instrument: "NAV_LEFT_B" },
    pancam: { name: "Panoramic Camera (Opportunity rover)", instrument: null },
};

async function getJson(url) {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) {
        throw new Error(`Request failed (${response.status}): ${url}`);
    }
    return response.json();
}

// Latest full-size photos from one of Curiosity's cameras.
async function getCuriosityPhotos(instrument) {
    const params = new URLSearchParams({
        order: "sol desc",
        per_page: "50",
        page: "0",
        condition_1: "msl:mission",
        condition_2: `${instrument}:instrument`,
    });
    const data = await getJson(`${RAW_IMAGES}?${params}`);
    return data.items
        .filter((item) => !item.is_thumbnail)
        .slice(0, PHOTOS_PER_PAGE)
        .map((item) => ({
            src: item.https_url,
            caption: `Sol ${item.sol} · ${item.date_taken.slice(0, 10)}`,
        }));
}

// Opportunity's PANCAM photos from the NASA Image and Video Library.
async function getOpportunityPancamPhotos() {
    const params = new URLSearchParams({
        q: "Opportunity panoramic camera",
        media_type: "image",
        page_size: String(PHOTOS_PER_PAGE),
    });
    const data = await getJson(`${IMAGE_LIBRARY}?${params}`);
    return data.collection.items
        .filter((item) => item.links && item.links.length)
        .map((item) => ({
            src: item.links[0].href,
            caption: item.data[0].title,
        }));
}

async function getCameraPhotos(slug) {
    const camera = cameras[slug];
    return camera.instrument
        ? getCuriosityPhotos(camera.instrument)
        : getOpportunityPancamPhotos();
}

module.exports = {
    cameras,
    getCameraPhotos,
};
