# Unofficial Food Map for BuyMeALL (Israel)

An unofficial, community-maintained static web map of **455 active restaurants, cafes, bakeries, bars, and wineries across Israel** that accept BuyMeALL, with live GPS sorting, cuisine filters, a `Hide chains` toggle, direct Google Maps & menu links, and a **Graveyard** of closed places still listed on BuyMeALL.

**Live site:** https://yanivshahar.github.io/buyme-food-map/

> **Disclaimer:** This is an **unofficial community project** and is **not affiliated with, endorsed by, or sponsored by BuyMe**. All trademarks and brand names belong to their respective owners. Restaurant participation, branch eligibility, and opening status can change at any time without notice; always verify directly on the official BuyMe website before visiting. Provided as-is with no warranty.

## Features
- **All-Israel coverage:** 455 active places across 100+ areas (Tel Aviv, Ramat Gan, Givatayim, Jerusalem, Haifa, Krayot, Galilee, Golan, Caesarea, Sharon, Shfela, Be'er Sheva, Negev, and Eilat), checked against all 386 BuyMeALL food listings plus participating dining & cafe chain branches.
- **Map clustering:** Groups nearby pins when zoomed out and expands into individual cuisine icons with name labels at street zoom.
- **Live GPS (`Near Me`):** Updates your position as you walk, draws a distance ring, and sorts places by distance and walk/drive time.
- **Filters:** Instant search by name/area/cuisine, distance pills (`≤ 2 km`, `≤ 5 km`, `≤ 15 km`), category pills, `Kosher`, and `Hide chains` toggles.
- **Graveyard & Data Info:** Lists permanently closed places still shown on BuyMeALL (with links and search hints), shows when the data was last updated, and includes a 1-click **Report issue** link on every popup.
- **No API key for visitors:** Runs purely as static HTML/CSS/JS on GitHub Pages with OpenStreetMap tiles, Light/Dark themes, and Add-to-Home-Screen PWA support.

> **Nationwide chains:** Covers independent BuyMeALL spots across Israel plus verified dining & cafe chain branches. Large chains (McDonald's, Cafe Cafe, Cafe Greg, Burgeranch) have selected branches only; check BuyMeALL for full branch lists.

## Files
- `index.html`, `styles.css`, `app.js`: Static web app (Leaflet + MarkerCluster + OpenStreetMap).
- `data/restaurants.js`: Active places (`window.BUYME_PLACES`), closed places (`window.BUYME_GRAVEYARD`), and last updated date (`window.BUYME_LAST_UPDATED`).
- `manifest.webmanifest`, `icon.svg`: Mobile PWA metadata and icon.
- `scripts/evaluate_dataset.py`: Offline dataset validation script (JS syntax, schema, Israel & regional bounds, collisions, HTTPS links).

## Validation (Optional)
With Python 3 and Node.js installed, run:
```bash
python scripts/evaluate_dataset.py
```
Checks JS syntax, schema, unique IDs, Israel & regional bounding boxes, pin collisions, HTTPS menu links, and Graveyard integrity.
