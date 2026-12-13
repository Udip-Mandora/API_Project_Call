# Space Exploration: Mars Rover Photos & Tesla Roadster Tracking

A Node.js, Express and Pug web app that brings NASA space data together in one place.

**Live demo:** https://api-project-call.vercel.app
**Case study:** https://udipmandora.com/projects/nasa-spacex-api

## What it shows

- **Mars rover cameras:** a page for each of Curiosity's cameras (FHAZ, RHAZ, MAST, ChemCam, MAHLI, MARDI and NAVCAM) with the latest raw images the rover has sent back, plus Opportunity's PANCAM.
- **Tesla Roadster tracking:** where the Roadster launched on the first Falcon Heavy in 2018 is today: distance from Earth, Mars and the Sun, speed, and its orbit around the Sun.

## Data sources

No API keys are needed.

| Data | Source |
|------|--------|
| Curiosity camera photos | NASA's Mars raw image feed (`mars.nasa.gov/api/v1/raw_image_items`) |
| Opportunity PANCAM photos | NASA Image and Video Library (`images-api.nasa.gov`) |
| Tesla Roadster position and orbit | NASA JPL Horizons (`ssd.jpl.nasa.gov/api/horizons.api`), object -143205 |

### 2026 update

The project originally used NASA's Mars Rover Photos API and the SpaceX API. Both have since gone offline, so the app now uses the sources above. Roadster data is cached for an hour, and Horizons is queried one request at a time because it rejects parallel requests.

### Design

The site uses a dark "mission control" design: every camera card on the home page shows that camera's newest photo, camera pages page back through older sols, and the Roadster page draws a to-scale orbit map from live Horizons positions. The original 2023 design is kept on the [`legacy-design`](https://github.com/Udip-Mandora/API_Project_Call/tree/legacy-design) branch.

## Run locally

```bash
npm install
npm start        # http://localhost:8888
```

## Project structure

- `app.js`: Express routes (one shared route for all camera pages)
- `index.js`: local server
- `api/index.js` and `vercel.json`: run the app as a Vercel serverless function
- `Modules/nasa/api.js`: Mars photos
- `Modules/roadster/roadsterAPI.js`: Roadster data from JPL Horizons
- `views/`: Pug templates
- `public/`: styles and images
