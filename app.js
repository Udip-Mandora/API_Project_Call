// Express app. Exported so it runs both locally (index.js) and on Vercel (api/index.js).
const express = require("express");
const path = require("path");
const nasaAPI = require("./Modules/nasa/api");
const roadsterAPI = require("./Modules/roadster/roadsterAPI");

const app = express();

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "pug");
// On Vercel, files in public/ are served directly; this covers local runs.
app.use(express.static(path.join(__dirname, "public")));

const number = (value, digits = 0) =>
    value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

app.get("/", (request, response) => {
    response.render("index");
});

app.get("/roadster", async (request, response) => {
    try {
        const data = await roadsterAPI.getRoadsterData();
        response.render("roadster", { data, number });
    } catch (error) {
        console.error(error);
        response.status(502).render("error", {
            message: "NASA JPL's tracking service didn't respond. Please try again in a minute.",
        });
    }
});

// One route per camera: /fhaz, /rhaz, /mast, /chemcam, /mahlicam, /mardicam, /navcam, /pancam
app.get("/:camera", async (request, response, next) => {
    const camera = nasaAPI.cameras[request.params.camera];
    if (!camera) {
        return next();
    }
    try {
        const photos = await nasaAPI.getCameraPhotos(request.params.camera);
        response.render("camera", { camera, photos });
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
