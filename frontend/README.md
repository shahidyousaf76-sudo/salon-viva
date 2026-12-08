# Salon Viva booking website

React + TypeScript (Vite) site for booking online at Salon Viva, using the API in `../salon-viva-backend`.

- **Pages:** Home, Services, Stylists, Gallery, About, Contact
- **Book** at `/book`: service → stylist → date → time → details → payment → review → confirmation
- **Manage a booking** at `/booking/<token>`, the link in the confirmation SMS/email: view, move to another time, or cancel
- Works on phones

## Run it

The backend must be running first (`npm run dev` in `salon-viva-backend`, with its database up).

```bash
npm install
npm run dev        # http://localhost:3000
```

While developing, requests to `/api` are forwarded to the backend on port 4000 (see `vite.config.ts`).

## Going live

```bash
VITE_API_URL=https://api.your-salon.dk npm run build   # static files in dist/
```

Host `dist/` on any static host (Netlify, Vercel, Cloudflare Pages) with every path falling back to `index.html`, so `/booking/<token>` links work. Add the site's address to `FRONTEND_URLS` and `PUBLIC_SITE_URL` in the backend's `.env`.

## Content and photos

- **Prices, treatments, stylists, opening hours, address, phone, email:** staff dashboard
- **Website text, social links, reviews, stylist experience:** `src/content.ts`. Empty sections are hidden.
- **Photos:** put jpg, png, webp or avif files in `src/photos` and they appear by themselves

| File | Shown |
|---|---|
| `hero.jpg`, `about.jpg` | Homepage, About |
| `services/<name>.jpg` | e.g. `services/womens-cut-blow-dry.jpg` |
| `stylists/<name>.jpg` | e.g. `stylists/viva.jpg` |
| `gallery/<category>/*.jpg` | `haircuts`, `colour`, `balayage`, `highlights`, `styling`, `salon` |

`<name>` is the name in the dashboard in lower case with dashes.

## Files

```
src/App.tsx                       pages and addresses
src/site.tsx                      salon data and cart, shared by every page
src/pages/                        Home, Services, Stylists, Gallery, About, Contact
src/components/BookingFlow.tsx    the booking steps and the summary
src/components/DateTimePicker.tsx day strip and free times (also used to reschedule)
src/components/PaymentStep.tsx    pay at shop or pay now
src/components/ManageBooking.tsx  view, move, pay or cancel a booking
src/api.ts                        calls to the backend
```
