# Wedding Invite Website Template

A scroll-driven wedding invitation website with a real-time 3D baraat. Guests follow a horse-drawn rath through a palace gate, then read the invitation, see the events and venues, and RSVP.

It started as a real wedding site and has been cleaned up for reuse. Every name, date, venue, photo and phone number here is a placeholder.

## Screenshots

> Placeholder: add your own images to `docs/` and link them here.
>
> `docs/entrance.png` · `docs/invitation.png` · `docs/rsvp.png`

## What you get

- 3D entrance built with Three.js and React Three Fiber, with lighter models and lower frame rates on phones
- Invitation, events, venues, live countdown, calendar file, Google Calendar links and directions
- Personal links: `/rahul` greets Rahul by name and changes the link preview
- RSVP form saved to a Cloudflare D1 database, with an optional prefilled WhatsApp message and Google Sheets copy
- Private guest dashboard at `/guest-dashboard` with search, totals and CSV export

Built with React 19, TanStack Start, Vite, Tailwind CSS, GSAP and Cloudflare Workers.

## Run it

You need a recent Node.js (tested on 26).

```bash
npm install
npm run dev
```

Saving RSVPs needs the Cloudflare database, so the form shows an error in `npm run dev`. Everything else works.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Generates routes and checks types |
| `npm run build` | Type check and production build into `dist/` |
| `npm test` | RSVP and dashboard tests (needs [Bun](https://bun.sh)) |

## Make it yours

1. Edit [`src/wedding.config.ts`](src/wedding.config.ts): names, hashtag, events, venues, WhatsApp number, site address and timezone.
2. Replace the pictures in `public/assets/placeholder/`. If you use other file names or types, update the paths in the config.
3. Replace the icons in `public/` (`icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon.ico`).
4. For music, add a track you have the rights to and set `music` in the config. The button stays hidden until you do.

The event keys `haldi`, `lagan` and `wedding` choose the colour theme. The titles shown to guests can be anything.

## Deploy to Cloudflare

```bash
cp wrangler.example.jsonc wrangler.jsonc
npx wrangler login
npx wrangler d1 create wedding-rsvp
```

Put the database ID it prints into `wrangler.jsonc`, then:

```bash
npx wrangler d1 migrations apply wedding-rsvp --remote
npx wrangler secret put WEDDING_ADMIN_KEY
npm run build
npx wrangler deploy
```

`WEDDING_ADMIN_KEY` is the dashboard access code (at least 8 characters). `wrangler.jsonc` and `.dev.vars` are ignored by git; keep them that way.

To copy RSVPs into a Google Sheet, follow the notes in [`deploy/google-sheets-apps-script.gs`](deploy/google-sheets-apps-script.gs) and set `SHEETS_URL` in `wrangler.jsonc`. Treat that URL as a secret.

## Optional 3D models

The code supports three extras that are switched off under `models` in the config, because their files are not included:

| Setting | Files it needs | Why they are missing |
| --- | --- | --- |
| `groom` | `rig-v5/groom-seated.glb`, `rig-v5/groom-seated-mobile.glb`, `rig-lite/groom-seated-mobile.glb` | The original was modelled on a real person. A replacement needs a seated rig with the same `seatedPlacement` metadata as `driver-seated.glb`. |
| `dancers` | `cast/man-kurta.glb`, `cast/man-kurta-2.glb`, `cast/anim-walk.json`, `anim-walk2.json`, `anim-twist.json`, `anim-clap.json` | Sketchfab Standard licence and Mixamo motion, which cannot be redistributed |
| `petalWomen` | `cast/saree-woman.glb` | Sketchfab Standard licence |

All paths are under `public/assets/`.

## Credits and licence

The code is under the [MIT License](LICENSE). Third-party models keep their own licences: the peacock is by Pigcraft (CC BY 4.0) and the trees, shrubs, lantern and vase are from Poly Haven (CC0). See [`public/credits.txt`](public/credits.txt). Keep the peacock credit if you use it. The driver and drummer are AI-generated. The remaining models and textures come from the original site, which was first built with Higgsfield.
