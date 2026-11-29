# Big Apple Trip

A free, no-build web app for planning a New York trip and using it on the street.

## What it does
- **Trip and hotel**: dates, hotel name and address (found on the map automatically).
- **Plan by day**: search any place in New York and add it to a day, reorder stops, add notes, mark visited.
- **Wishlist**: places not tied to a day, sorted by how close they are to you.
- **Your location**: live blue dot on the map.
- **Travel times** from you (or your hotel): walking and driving routes, an Uber time and rough fare range, plus one-tap links for subway directions and the Uber app.
- **Nearby alerts**: while the page is open with location on, you get a banner, a vibration and (if allowed) a notification when you are within 150 to 800 m of a place on your lists.
- **Nearby places**: sights, food, coffee, bars, parks and shops around you, one tap to add to the wishlist.
- **Events**: ticketed events near you (needs a free Ticketmaster key).
- **Share my location**: sends friends a link that opens the app with your pin on their map.
- **Backup**: export or import your trip as a file. Installable to the home screen.

## Free services used (no keys)
| What | Service | Notes |
|---|---|---|
| Map tiles | OpenStreetMap | Fine for personal use. For heavy public use switch to a tile provider such as MapTiler or Stadia (free tiers). |
| Place search | Nominatim (OpenStreetMap) | Max about 1 search per second. |
| Walk and drive routes | OSRM at routing.openstreetmap.de | Drive times have no live traffic. |
| Nearby places | Overpass API | Can be slow at busy times. |

## Keys you may want
- **Ticketmaster Discovery API** (free): needed for the Events tab. Get it at https://developer.ticketmaster.com and paste it in Trip, Events. The key is stored only in your browser.
- **Uber**: no key. Uber no longer gives out its price estimate API to most developers, so the app shows a rough fare range and opens the Uber app for the real price.
- **Subway times**: no free transit routing API covers this well, so the app opens directions in a maps app.

## Limits worth knowing
- Data is saved only in the browser on that device. Use Export backup to move it.
- Web pages cannot run in the background on phones, so nearby alerts need the page open (screen can be locked on Android Chrome for a while; iOS pauses it).
- Location sharing is a snapshot link. Live, always-updating sharing needs a small backend (for example Supabase's free tier); that is the natural next step.

## Run it
Any static host works (Vercel, Netlify, GitHub Pages). Location only works over **https** (or localhost).
Locally: `python3 -m http.server 8000` in this folder, then open http://localhost:8000.
