// Express app. Exported so it runs both locally (index.js) and on Vercel (api/index.js).
const express = require("express");
const path = require("path");
const nasaAPI = require("./Modules/nasa/api");
const roadsterAPI = require("./Modules/roadster/roadsterAPI");

const app = express();

// Don't advertise the framework.
app.disable("x-powered-by");

// Security headers for every page. The pages run no JavaScript, so scripts are blocked
// outright; photos come from NASA's servers and fonts from Google Fonts.
const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'none'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' https://*.nasa.gov",
    "connect-src 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "upgrade-insecure-requests",
].join("; ");

app.use((request, response, next) => {
    response.set({
        "Content-Security-Policy": CONTENT_SECURITY_POLICY,
        "X-Frame-Options": "DENY",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    });
    next();
});

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "pug");
// On Vercel, files in public/ are served directly; this covers local runs.
app.use(express.static(path.join(__dirname, "public")));

const number = (value, digits = 0) =>
    value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

// Shared by every page: helpers, the camera list for navigation, and the current path.
app.use((request, response, next) => {
    response.locals.number = number;
    response.locals.cameras = nasaAPI.cameras;
    response.locals.path = request.path;
    response.locals.year = new Date().getFullYear();
    next();
});

app.get("/", async (request, response) => {
    const [{ covers, latestSol }, roadster] = await Promise.all([
        nasaAPI.getCameraCovers(),
        roadsterAPI.getRoadsterDataQuickly(6000),
    ]);
    response.render("index", { covers, latestSol, roadster });
});

app.get("/roadster", async (request, response) => {
    try {
        const data = await roadsterAPI.getRoadsterData();
        response.render("roadster", { data });
    } catch (error) {
        console.error(error);
        response.status(502).render("error", {
            message: "NASA JPL's tracking service didn't respond. Please try again in a minute.",
        });
    }
});

// One route per camera: /fhaz, /rhaz, /mast, /chemcam, /mahlicam, /mardicam, /navcam, /pancam
app.get("/:camera", async (request, response, next) => {
    const slug = request.params.camera;
    const camera = Object.hasOwn(nasaAPI.cameras, slug) ? nasaAPI.cameras[slug] : null;
    if (!camera) {
        return next();
    }
    // ?page=N shows older photos; page 0 is the newest.
    const page = Math.min(Math.max(parseInt(request.query.page, 10) || 0, 0), 500);
    try {
        const { photos, hasMore } = await nasaAPI.getCameraPhotos(slug, page);
        response.render("camera", { slug, camera, photos, page, hasMore });
    } catch (error) {
        console.error(error);
        response.status(502).render("error", {
            message: "NASA's image service didn't respond. Please try again in a minute.",
        });
    }
});

app.use((request, response) => {
    response.status(404).render("error", { message: "That page doesn't exist." });
});

module.exports = app;
