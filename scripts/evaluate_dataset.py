#!/usr/bin/env python3
"""
Automated offline accuracy & quality evaluator for BuyMeALL Food Map.

Checks:
1. JS syntax validity (node --check on data/restaurants.js and app.js)
2. Schema completeness & allowed categories
3. Unique IDs and zero coordinate collisions (<3m)
4. Israel geographic bounding box (29.45..33.35 N, 34.20..35.90 E) + 21 regional bounds
5. Valid HTTPS URLs for menu links
6. Graveyard integrity & freshness timestamp presence
"""

import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ALLOWED_CATS = {"asian", "chef", "grill", "italian", "cafe", "bar"}

# Regional bounding boxes: (min_lat, max_lat, min_lng, max_lng)
REGION_BOUNDS = {
    "Jerusalem": (31.68, 31.86, 35.10, 35.30),
    "Gush Etzion": (31.60, 31.72, 35.06, 35.22),
    "Haifa": (32.72, 32.87, 34.93, 35.10),
    "Krayot": (32.78, 32.89, 35.04, 35.14),
    "Eilat": (29.48, 29.60, 34.90, 35.02),
    "Be'er Sheva": (31.20, 31.30, 34.74, 34.86),
    "Ramat Gan": (32.03, 32.12, 34.79, 34.86),
    "Givatayim": (32.05, 32.09, 34.79, 34.83),
    "Bnei Brak": (32.07, 32.11, 34.81, 34.86),
    "Petah Tikva": (32.06, 32.13, 34.84, 34.93),
    "Herzliya": (32.13, 32.20, 34.78, 34.88),
    "Ramat HaSharon": (32.11, 32.17, 34.80, 34.87),
    "Hod HaSharon": (32.12, 32.18, 34.86, 34.93),
    "Ra'anana": (32.16, 32.21, 34.84, 34.90),
    "Netanya": (32.26, 32.36, 34.83, 34.89),
    "Rishon LeZion": (31.93, 32.01, 34.72, 34.85),
    "Rehovot": (31.87, 31.93, 34.78, 34.84),
    "Ashdod": (31.76, 31.84, 34.62, 34.68),
    "Ashkelon": (31.63, 31.71, 34.53, 34.61),
    "Caesarea": (32.47, 32.54, 34.87, 34.94),
    "Golan": (32.75, 33.32, 35.60, 35.90),
}


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def load_js_data() -> dict:
    cmd = [
        "node",
        "-e",
        (
            "global.window={}; require('./data/restaurants.js'); "
            "console.log(JSON.stringify({"
            "places: window.BUYME_PLACES || [], "
            "graveyard: window.BUYME_GRAVEYARD || [], "
            "updated: window.BUYME_LAST_UPDATED || ''"
            "}));"
        ),
    ]
    out = subprocess.check_output(cmd, cwd=ROOT, text=True, encoding="utf-8")
    return json.loads(out)


def main() -> None:
    errors: list[str] = []
    warnings: list[str] = []

    # 1. JS syntax checks
    for js_file in ("data/restaurants.js", "app.js"):
        res = subprocess.run(["node", "--check", js_file], cwd=ROOT, capture_output=True, text=True)
        if res.returncode != 0:
            errors.append(f"JS syntax error in {js_file}: {res.stderr.strip()}")

    data = load_js_data()
    places = data["places"]
    graveyard = data["graveyard"]
    updated = data["updated"]

    if not updated:
        warnings.append("BUYME_LAST_UPDATED is empty.")

    # 2. Schema, bounds, URLs, uniqueness
    seen_ids: set[str] = set()
    coords: list[tuple[float, float, str]] = []

    for p in places:
        pid = p.get("id", "")
        if not pid:
            errors.append(f"Missing id: {p}")
            continue
        if pid in seen_ids:
            errors.append(f"Duplicate id: {pid}")
        seen_ids.add(pid)

        for req in ("name", "cat", "lat", "lng", "addr", "area"):
            if p.get(req) in (None, ""):
                errors.append(f"{pid}: missing required field '{req}'")

        if p.get("cat") not in ALLOWED_CATS:
            errors.append(f"{pid}: invalid category '{p.get('cat')}'")

        lat, lng = float(p["lat"]), float(p["lng"])
        if not (29.45 <= lat <= 33.35 and 34.20 <= lng <= 35.90):
            errors.append(f"{pid} ({p['name']}): coords ({lat}, {lng}) outside Israel bounds!")
        elif p["area"] in REGION_BOUNDS:
            min_lat, max_lat, min_lng, max_lng = REGION_BOUNDS[p["area"]]
            if not (min_lat <= lat <= max_lat and min_lng <= lng <= max_lng):
                errors.append(
                    f"{pid} ({p['name']}): coords ({lat:.4f}, {lng:.4f}) outside declared area '{p['area']}'!"
                )

        menu_u = p.get("menu", "")
        if menu_u and not menu_u.startswith("https://"):
            errors.append(f"{pid}: menu URL must be HTTPS ('{menu_u}')")

        coords.append((lat, lng, pid))

    # Collision check (<3m)
    for i in range(len(coords)):
        for j in range(i + 1, len(coords)):
            d = haversine_m(coords[i][0], coords[i][1], coords[j][0], coords[j][1])
            if d < 3.0:
                errors.append(f"Coordinate collision ({d:.1f}m): {coords[i][2]} & {coords[j][2]}")

    # 3. Graveyard checks
    gy_ids = set()
    for g in graveyard:
        gid = g.get("id", "")
        if gid in seen_ids:
            errors.append(f"Graveyard id '{gid}' also exists in active BUYME_PLACES!")
        if gid in gy_ids:
            errors.append(f"Duplicate graveyard id '{gid}'")
        gy_ids.add(gid)

    # Regional breakdown
    areas: dict[str, int] = {}
    chains = 0
    for p in places:
        areas[p["area"]] = areas.get(p["area"], 0) + 1
        if p.get("chain"):
            chains += 1
    top_areas = sorted(areas.items(), key=lambda kv: (-kv[1], kv[0]))[:12]

    print("=== BuyMeALL Food Map Dataset Evaluation ===")
    print(f"Active places:    {len(places)} ({len(places) - chains} independent, {chains} chain branches)")
    print(f"Graveyard places: {len(graveyard)}")
    print(f"Last updated:     {updated or '(missing)'}")
    print(f"Unique areas:     {len(areas)}")
    print("Top areas:        " + ", ".join(f"{a} ({n})" for a, n in top_areas))
    print(f"Errors:           {len(errors)}")
    print(f"Warnings:         {len(warnings)}")

    if warnings:
        print("\n--- Warnings ---")
        for w in warnings:
            print(f"  WARN: {w}")

    if errors:
        print("\n--- Errors ---")
        for e in errors:
            print(f"  ERR:  {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
