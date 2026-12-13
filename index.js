// Local development server. On Vercel the app runs from api/index.js instead.
const app = require("./app");

const port = process.env.PORT || 8888;

app.listen(port, () => {
    console.log(`Listening on http://localhost:${port}`);
});
