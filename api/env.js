// Hands the app its public settings from the host's environment variables (Vercel: Settings > Environment Variables).
// The Google Maps key is a browser key: it is visible to visitors by design, so restrict it to this site's address
// and to the three APIs the app uses (Map Tiles API, Places API (New), Routes API).
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.end(JSON.stringify({ googleKey: process.env.GOOGLE_MAPS_API_KEY || '' }));
};
