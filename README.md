# Trailhead

A free, no-build web app for planning a New York trip and using it on the street.

## What it does
- **Trip and hotel**: dates, hotel name and address (found on the map automatically).
- **Plan by day**: a timeline per day that starts and ends at your hotel, with walking time between stops. Set times, notes, mark visited.
- **Best order**: one tap reorders a day's stops into the shortest loop from the hotel (for walking or driving), so you don't go back and forth.
- **Hotel breaks**: drop a "back to the hotel" break anywhere in a day; the best order respects it.
- **Wishlist**: places not tied to a day, sorted by how close they are to you.
- **Your location**: live blue dot on the map.
- **Search as you type** (Photon, OpenStreetMap data) plus a list of popular sights.
- **Photos** for places from Wikipedia.
- **Travel times** from your hotel (or from you, with one tap): walking and driving routes, an Uber time and rough fare range, plus one-tap links for subway directions and the Uber app.
- **Nearby alerts**: while the page is open with location on, you get a banner, a vibration and (if allowed) a notification when you are within 150 to 800 m of a place on your lists.
- **Nearby places**: sights, food, coffee, bars, parks and shops around you, one tap to add to the wishlist.
- **Events**: ticketed events near you (needs a free Ticketmaster key).
- **Share my location**: sends friends a link that opens the app with your pin on their map.
- **Backup**: export or import your trip as a file. Installable to the home screen.

## Free services used (no keys)
| What | Service | Notes |
|---|---|---|
| Map tiles | CARTO basemaps (OpenStreetMap data), light and dark | Free for light, non-commercial use. Falls back to standard OpenStreetMap tiles. |
| Search as you type | Photon by komoot (OpenStreetMap) | Free, fair use. |
| Address lookup | Nominatim (OpenStreetMap) | Max about 1 search per second. |
| Place photos | Wikipedia API | Free. |
| Walk and drive routes, best order | OSRM at routing.openstreetmap.de | Drive times have no live traffic. |
| Nearby places | Overpass API | Can be slow at busy times. |

## Keys you may want
- **Ticketmaster Discovery API** (free): needed for the Events tab. Get it at https://developer.ticketmaster.com and paste it in Trip, Events. The key is stored only in your browser.
- **Uber**: no key. Uber no longer gives out its price estimate API to most developers, so the app shows a rough fare range and opens the Uber app for the real price.
- **Subway times**: no free transit routing API covers this well, so the app opens directions in a maps app.

## Google Maps (optional)
With a Google Maps key the app uses Google for the map, search autofill and travel times (walking, driving with live traffic, and transit). Without a key, or if Google refuses a request, each part falls back to the free service above on its own.

1. In Google Cloud, enable these three APIs for the key: **Map Tiles API**, **Places API (New)**, **Routes API**.
2. Restrict the key: Application restriction "Websites" with your site's address (for example `https://travelapp-puce-nu.vercel.app/*`), and API restriction to the three APIs above. The key is a browser key, so visitors can see it; the restriction is what protects it.
3. On Vercel: Project, Settings, Environment Variables, add `GOOGLE_MAPS_API_KEY`, then redeploy. The app reads it from `/api/env`. On another host, put the key in `config.js` as `googleKey`.

Google bills per request after a free monthly allowance per API. "Nearby" also uses Google Places with a key. "Best order" keeps using the free service.

## Limits worth knowing
- Data is saved only in the browser on that device. Use Export backup to move it.
- Web pages cannot run in the background on phones, so nearby alerts need the page open (screen can be locked on Android Chrome for a while; iOS pauses it).
- Location sharing is a snapshot link. Live, always-updating sharing needs a small backend (for example Supabase's free tier); that is the natural next step.

## Run it
Any static host works (Vercel, Netlify, GitHub Pages). Location only works over **https** (or localhost).
Locally: `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

## Accounts and admin panel (optional)
Accounts use Supabase with a username and password (no email is collected; the username is stored as `username@usernameDomain` from `config.js`). To turn them on:
1. Run `supabase/schema.sql` in the Supabase project (SQL editor or migration).
2. Put the project URL and publishable (anon) key in `config.js`.
3. In Supabase, Authentication, Sign In / Providers, Email: turn **Confirm email** off, since there is no real address to confirm.

Without an email a forgotten password cannot be reset.

With `config.js` empty the app works without accounts and keeps everything on the device.
The first account to sign in becomes the admin. Admins see who has an account and how much they have planned
(not the places themselves), and can make admins, block accounts, or delete a saved trip.

## Trip groups, live view and usage numbers
Run `supabase/groups-and-usage.sql` in the Supabase SQL editor (after `schema.sql`) to switch these on:
- **Trip groups**: create a group, share its code, and members who turn on sharing see each other live on the map. Positions are only readable by people in the same group and are erased when sharing is switched off.
- **Live view**: the Map tab opens the full map, follows you, keeps the screen on, and points to your next stop.
- **Google usage** in the admin panel: requests counted by the app this month against Google's free monthly allowances.

## Bookings
On any place you can switch on **Booking confirmed** and add the time, guest count, confirmation number and a PDF or photo of the confirmation. "Best order" keeps booked stops at their time and fits the other stops around them. Attachments are stored privately per account; run `supabase/bookings.sql` once to create that storage.
