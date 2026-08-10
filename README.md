# Wardrobe

Your closet, organized — photograph what you own, and build outfits from it.

A mobile-first web app you can add to your phone's home screen. Everything —
photos included — stays on your device; there is no account, no server, and no
subscription. A one-tap backup gives you a single `.zip` you can keep in iCloud
or Google Drive.

## What it does

**Closet.** Photograph a piece, and the app cuts the background out onto a clean
card and reads its colors straight off the photo. You confirm the category and
how dressy it is; season, cost, brand and notes are optional. Bulk-import a
whole closet by picking many photos at once and tagging them in a queue.

**Outfits.** Build looks by hand from your own pieces, or pick an occasion and
let the app suggest complete outfits from what you actually own. Suggestions
score color harmony, formality, pattern mixing and what you've worn recently,
and explain themselves in a line ("Colors work well together · Dressed right for
Teaching Day"). Shuffle for new ideas, tweak any suggestion in the builder, save
what you like.

**Inspiration.** Save photos of looks you want to try, tag them by occasion, and
link them to pieces you already own so you can see how close you are to
recreating one.

**Calendar.** Log what you wore each day. Insights then show your most-worn
pieces, what you have never worn, and cost-per-wear for anything you entered a
price for.

**Yours to shape.** Categories and occasions are editable — rename them,
reorder them, or add your own ("Back to School Night"). It ships with school-day
occasions alongside the usual ones: Teaching Day, Meetings, Field Trip, Spirit
Day, Work, Date Night, Church, Casual, Formal, Workout, Travel.

## Running it

```bash
npm install
npm run dev          # http://localhost:5173/KendallGoodWardrobeApp/
```

Production build and local preview:

```bash
npm run build
npm run preview      # http://localhost:4173/KendallGoodWardrobeApp/
```

### Putting it on your phone

Enable Pages once under **Settings → Pages → Source → GitHub Actions**. After
that, every push to the repository's default branch — whatever it is named —
publishes to `https://<user>.github.io/KendallGoodWardrobeApp/`. You can also
trigger a deploy by hand from the **Actions** tab.

Then open that URL on your phone and:

- **iPhone:** Share → Add to Home Screen
- **Android:** ⋮ menu → Install app / Add to Home screen

It then opens full-screen like an app and works offline.

Hosting somewhere that serves from the domain root instead? Build with
`BASE_PATH=/ npm run build`.

## Your data

Records and photos live in your browser's IndexedDB on the device you use. That
means it is private and works offline, but also that:

- it does **not** sync between your phone and your computer, and
- clearing your browser's site data would delete it.

So: **Settings → Save a backup** produces `wardrobe-backup-YYYY-MM-DD.zip`
containing every record plus every photo as an ordinary image file. Keep it in
cloud storage. **Restore from a backup** brings it back on any device — either
replacing what's there (new phone) or merging into it (two devices). The app
nudges you if you haven't backed up in two weeks; you can turn that off.

Photos are downscaled to 1200px on the long edge before storage, so a large
closet stays in the tens of megabytes.

## Notes on the automatic bits

**Background removal** floods inward from the edges of the photo, treating
pixels as background while they stay close both to their neighbour and to the
average border color. It handles a plain wall, bed or floor well; a busy or
patterned background less so. Every photo has a strength slider and an off
switch, and if the cut-out looks like it failed (almost everything or almost
nothing removed) the app keeps the original and tells you why. Best results come
from laying pieces flat on a plain surface in even light.

**Color detection** buckets the cut-out's pixels in HSL space, ranks the
buckets, drops slivers, and names the winners from a wardrobe-oriented palette
(navy, camel, blush, olive…). You can remove a color or add one by hand.

**Suggestions** never invent items. They combine a top and bottom (or a dress)
with shoes, optionally adding a layer, bag or accessory, and score the result on
color harmony, formality fit for the occasion, pattern load, and how recently
you wore each piece. Items tagged for a specific occasion are treated as
belonging to that occasion only; untagged items are judged on dressiness.

## Testing

An end-to-end test drives a real browser through the whole app — bulk import,
suggestions, the builder, the inspiration board, the wear log, and a full
backup → wipe → restore round trip.

```bash
npm run build
npm run preview                # in one terminal
npm run test:e2e               # in another
```

Screenshots land in `tests/screenshots/`. Set `PW_CHROMIUM` to a Chromium
binary if Playwright's bundled one isn't installed.

## Layout

```
src/
  lib/
    color.ts     dominant-color extraction, color naming, harmony scoring
    image.ts     decode → downscale → background removal → crop → encode
    suggest.ts   outfit generation and scoring
    backup.ts    export/restore
    zip.ts       dependency-free zip reader/writer
    db.ts        IndexedDB wrapper
    dates.ts     local-time date keys and the calendar grid
  components/    Photo, sheets, chips, toasts, the shared item form
  screens/       Closet, AddItems, ItemDetail, Outfits, OutfitBuilder,
                 OutfitDetail, Inspiration, Calendar, Settings
  store.tsx      app state over IndexedDB
  styles.css     the warm & cozy design system (light + dark)
```

No runtime dependencies beyond React — the image pipeline, zip handling and
suggestion engine are all local code.
