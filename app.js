(() => {
  const THEME_KEY = "buyme_food_map_theme_v2";
  const ORIGIN_KEY = "buyme_food_map_origin_v1";

  const CAT_META = {
    asian: { label: "Asian / Sushi", color: "var(--asian)", icon: "🍣" },
    chef: { label: "Chef / Bistro", color: "var(--chef)", icon: "🍽️" },
    grill: { label: "Grill / Diner", color: "var(--grill)", icon: "🍔" },
    italian: { label: "Italian", color: "var(--italian)", icon: "🍕" },
    cafe: { label: "Cafe / Bakery", color: "var(--cafe)", icon: "☕" },
    bar: { label: "Wine / Bar", color: "var(--bar)", icon: "🍷" }
  };

  const DEFAULT_ORIGIN = window.BUYME_DEFAULT_CENTER || {
    lat: 32.0809,
    lng: 34.7806,
    label: "Tel Aviv"
  };

  const BASE_PLACES = window.BUYME_PLACES || [];
  const GRAVEYARD_PLACES = window.BUYME_GRAVEYARD || [];
  const LAST_UPDATED = window.BUYME_LAST_UPDATED || "";

  const savedOrigin = loadJson(ORIGIN_KEY, null);
  let activeOrigin = savedOrigin
    ? {
        ...savedOrigin,
        isGps: false,
        isCustomAddress: !!savedOrigin.isCustomAddress,
        label: savedOrigin.isGps ? "Last GPS" : savedOrigin.label
      }
    : { ...DEFAULT_ORIGIN, isGps: false, isCustomAddress: false };
  let gpsWatchId = null;
  let gpsCenteredOnce = false;

  let state = {
    filtersOpen: false,
    search: "",
    maxKm: null, // null | 2 | 5 | 15
    cat: "all",
    kosherOnly: false,
    hideChains: false,
    selectedId: null
  };

  // --- Utilities ---
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function travelLabel(km) {
    if (km <= 1.6) return `~${Math.round(km * 13.5)} min walk`;
    const mins = Math.max(4, Math.round(km * 1.4 + 4));
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m ? `~${h}h ${m}m drive` : `~${h}h drive`;
    }
    return `~${mins} min drive`;
  }

  function formatDist(km) {
    return km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function allPlaces() {
    return BASE_PLACES.map((p) => ({
      ...p,
      distKm: haversineKm(activeOrigin.lat, activeOrigin.lng, p.lat, p.lng)
    })).sort((a, b) => a.distKm - b.distKm);
  }

  const SEARCH_SYNONYMS = {
    "נתניה": ["netanya"],
    "תל אביב": ["tel aviv", "tlv", "jaffa", "sarona", "florentin", "neve tzedek", "ramat hahayal"],
    "תא": ["tel aviv", "tlv"],
    "יפו": ["jaffa"],
    "ירושלים": ["jerusalem"],
    "חיפה": ["haifa"],
    "רמת גן": ["ramat gan"],
    "גבעתיים": ["givatayim"],
    "הרצליה": ["herzliya"],
    "רעננה": ["raanana"],
    "כפר סבא": ["kfar saba"],
    "הוד השרון": ["hod hasharon"],
    "רמת השרון": ["ramat hasharon"],
    "פתח תקווה": ["petah tikva"],
    "ראשון לציון": ["rishon lezion"],
    "ראשלצ": ["rishon lezion"],
    "רחובות": ["rehovot"],
    "באר שבע": ["beer sheva", "beersheba"],
    "אילת": ["eilat"],
    "אשדוד": ["ashdod"],
    "אשקלון": ["ashkelon"],
    "מודיעין": ["modiin"],
    "חולון": ["holon"],
    "בת ים": ["bat yam"],
    "בני ברק": ["bnei brak"],
    "קריות": ["krayot", "kiryat"],
    "גליל": ["galilee"],
    "גולן": ["golan"],
    "שרון": ["sharon", "netanya", "herzliya", "raanana", "kfar saba", "hod hasharon"],
    "קיסריה": ["caesarea"],
    "זכרון יעקב": ["zichron"],
    "גדרה": ["gedera"],
    "קריית אונו": ["kiryat ono"],
    "גבעת שמואל": ["givat shmuel"],
    "נס ציונה": ["ness ziona"],
    "נהריה": ["nahariya"],
    "בני ציון": ["bnei zion"],
    "גבעת חן": ["givat hen"],
    "סושי": ["sushi"],
    "פיצה": ["pizza"],
    "המבורגר": ["burger"],
    "בורגר": ["burger"],
    "פסטה": ["pasta"],
    "איטלקי": ["italian"],
    "איטלקית": ["italian"],
    "אסייתי": ["asian"],
    "אסייתית": ["asian"],
    "תאילנדי": ["thai"],
    "תאילנדית": ["thai"],
    "בשר": ["steak", "meat", "grill", "burger"],
    "סטייק": ["steak", "grill"],
    "גריל": ["grill", "steak"],
    "דגים": ["fish", "seafood"],
    "בוקר": ["breakfast", "brunch"],
    "ארוחת בוקר": ["breakfast", "brunch"],
    "בראנץ": ["brunch", "breakfast"],
    "טבעוני": ["vegan"],
    "טבעונית": ["vegan"],
    "קפה": ["cafe", "coffee", "espresso"],
    "מאפייה": ["bakery", "patisserie"],
    "קונדיטוריה": ["patisserie", "bakery", "cake"],
    "יין": ["wine", "winery"],
    "בירה": ["beer", "brewery"],
    "קוקטייל": ["cocktail", "bar"],
    "קוקטיילים": ["cocktail", "bar"],
    "גלידה": ["gelato", "ice cream"],
    "מקסיקני": ["mexican"],
    "מקסיקנית": ["mexican"],
    "יווני": ["greek"],
    "יוונית": ["greek"]
  };

  function normalizeSearch(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/['׳״"`\-.,]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function matchesQuery(hayRaw, qRaw) {
    const q = normalizeSearch(qRaw);
    if (!q) return true;
    const hay = normalizeSearch(hayRaw);
    if (hay.includes(q)) return true;
    const aliases = SEARCH_SYNONYMS[q];
    if (aliases && aliases.some((a) => hay.includes(a))) return true;
    return false;
  }

  function filteredPlaces() {
    const q = state.search.trim();
    return allPlaces().filter((p) => {
      if (state.maxKm && p.distKm > state.maxKm) return false;
      if (state.cat !== "all" && p.cat !== state.cat) return false;
      if (state.kosherOnly && !p.kosher) return false;
      if (state.hideChains && p.chain) return false;
      if (q) {
        const hay = `${p.name} ${p.addr} ${p.area || ""} ${p.note || ""}`;
        if (!matchesQuery(hay, q)) return false;
      }
      return true;
    });
  }

  // --- Map Setup (Leaflet + Keyless OpenStreetMap Tiles) ---
  const map = L.map("map", { zoomControl: false }).setView([activeOrigin.lat, activeOrigin.lng], 11);
  L.control.zoom({ position: "bottomright" }).addTo(map);

  const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const TILE_ATTR =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  L.tileLayer(OSM_TILES, {
    attribution: TILE_ATTR,
    maxZoom: 19
  }).addTo(map);

  function applyTheme(theme) {
    document.body.classList.toggle("light", theme === "light");
    const lbl = theme === "light" ? "🌙 Dark" : "☀️ Light";
    document.getElementById("themeBtn").textContent = lbl;
    const mapThemeBtn = document.getElementById("mapThemeBtn");
    if (mapThemeBtn) mapThemeBtn.textContent = theme === "light" ? "🌙" : "☀️";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "light" ? "#f6f7f9" : "#0f1115");
    saveJson(THEME_KEY, theme);
  }

  applyTheme(loadJson(THEME_KEY, "light"));

  function syncZoomLabels() {
    document.getElementById("map").classList.toggle("map-zoom-far", map.getZoom() < 14);
  }
  map.on("zoomend", syncZoomLabels);
  syncZoomLabels();

  // Dynamic Origin Layer (Origin / Live GPS marker + accuracy halo + distance rings)
  const originLayer = L.layerGroup().addTo(map);
  const markersLayer = L.markerClusterGroup
    ? L.markerClusterGroup({
        maxClusterRadius: 34,
        disableClusteringAtZoom: 14,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        chunkedLoading: true
      }).addTo(map)
    : L.layerGroup().addTo(map);
  let markerMap = new Map();

  const GPS_ICON_SVG =
    '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2"/></svg>';

  function renderOrigin() {
    originLayer.clearLayers();

    if (activeOrigin.isGps) {
      const originIcon = L.divIcon({
        className: "",
        html: `<div class="origin-marker" title="${escapeHtml(activeOrigin.label)}"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });

      L.marker([activeOrigin.lat, activeOrigin.lng], { icon: originIcon, zIndexOffset: 1000 })
        .addTo(originLayer)
        .bindPopup(
          `<div class="popup-body"><div class="popup-title">Your Location (GPS)</div>${escapeHtml(activeOrigin.label)}</div>`
        );

      if (activeOrigin.accuracy) {
        L.circle([activeOrigin.lat, activeOrigin.lng], {
          radius: Math.min(activeOrigin.accuracy, 250),
          color: "#2563eb",
          weight: 1,
          opacity: 0.45,
          fillColor: "#3b82f6",
          fillOpacity: 0.14,
          interactive: false
        }).addTo(originLayer);
      }
    } else if (activeOrigin.isCustomAddress) {
      const addrIcon = L.divIcon({
        className: "",
        html: `<div class="address-marker" title="${escapeHtml(activeOrigin.label)}"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });

      L.marker([activeOrigin.lat, activeOrigin.lng], { icon: addrIcon, zIndexOffset: 1000 })
        .addTo(originLayer)
        .bindPopup(
          `<div class="popup-body"><div class="popup-title">Searched Address</div>${escapeHtml(activeOrigin.label)}</div>`
        );
    }

    if (activeOrigin.isGps || activeOrigin.isCustomAddress || state.maxKm) {
      const rings = state.maxKm ? [state.maxKm * 1000] : [1000, 2000];
      rings.forEach((meters) => {
        L.circle([activeOrigin.lat, activeOrigin.lng], {
          radius: meters,
          color: activeOrigin.isGps ? "#3b82f6" : "#ea580c",
          weight: 1,
          opacity: 0.35,
          dashArray: "5 5",
          fill: false,
          interactive: false
        }).addTo(originLayer);
      });
    }

    const badgeEl = document.getElementById("originBadge");
    if (badgeEl) {
      badgeEl.textContent = activeOrigin.isGps
        ? "GPS: Live tracking"
        : `Near: ${activeOrigin.label} ✎`;
    }
    const locBtn = document.getElementById("locateBtn");
    const isLive = gpsWatchId !== null;
    locBtn.classList.toggle("active", !!activeOrigin.isGps);
    locBtn.classList.toggle("btn-primary", !isLive);
    locBtn.innerHTML = `${GPS_ICON_SVG}<span>${isLive ? "Live GPS" : "Near Me"}</span>`;
    document.getElementById("addressBtn")?.classList.toggle("active", !!activeOrigin.isCustomAddress);
    document.getElementById("clearOriginBtn")?.classList.toggle("hidden", !activeOrigin.isCustomAddress);
    document.getElementById("mapClearAddrBtn")?.classList.toggle("hidden", !activeOrigin.isCustomAddress);
  }

  function shortLabel(name) {
    const clean = String(name || "").split(" (")[0].trim();
    return clean.length > 16 ? clean.slice(0, 15) + "…" : clean;
  }

  function makePinIcon(p, isSelected) {
    const meta = CAT_META[p.cat] || { color: "var(--primary)", icon: "📍" };
    return L.divIcon({
      className: "",
      html: `<div class="pin-wrap ${isSelected ? "selected" : ""}">
        <span class="pin-icon" style="background:${meta.color}">${meta.icon}</span>
        <span class="pin-label">${escapeHtml(shortLabel(p.name))}</span>
      </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0]
    });
  }

  function menuHref(p) {
    return p.menu || `https://www.google.com/search?q=${encodeURIComponent(`${p.name} menu תפריט`)}`;
  }

  function gmapsHref(p) {
    const q = [String(p.name || "").split(" (")[0], p.addr, "Israel"].filter(Boolean).join(", ");
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  function wazeHref(p) {
    return `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
  }

  const TOMBSTONE_SVG =
    '<svg class="tombstone-ico" width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 13V7a4 4 0 1 1 8 0v6h1.5a.5.5 0 0 1 0 1h-11a.5.5 0 0 1 0-1H4zm2.2-6.5a.5.5 0 0 0 0 1h3.6a.5.5 0 0 0 0-1H6.2zm.8 2.3a.5.5 0 0 0 0 1h2a.5.5 0 0 0 0-1H7z"/></svg>';

  function reportHref(p) {
    const title = `Venue issue: ${p.name} (${p.id})`;
    const body = `Venue: ${p.name}\nID: ${p.id}\nAddress: ${p.addr}\n\nWhat's wrong? (wrong pin / permanently closed / no longer on BuyMe / wrong menu):\n`;
    return `https://github.com/yanivshahar/buyme-food-map/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }

  function popupHtml(p) {
    const meta = CAT_META[p.cat] || { label: p.cat, color: "var(--primary)", icon: "📍" };
    return `
      <div class="popup-body">
        <div class="popup-head">
          <span class="popup-icon" style="background:${meta.color}" aria-hidden="true">${meta.icon}</span>
          <div class="popup-head-text">
            <div class="popup-title">${escapeHtml(p.name)}</div>
            <div class="popup-sub">${formatDist(p.distKm)} (${travelLabel(p.distKm)}) · ${escapeHtml(meta.label)}${p.kosher ? " · Kosher" : ""}</div>
          </div>
        </div>
        <div style="opacity:0.75;margin-top:2px;">${escapeHtml(p.addr)}</div>
        ${p.note ? `<div style="margin-top:5px;">${escapeHtml(p.note)}</div>` : ""}
        <div class="popup-links">
          <a class="btn btn-primary" href="${menuHref(p)}" target="_blank" rel="noopener noreferrer">Menu ↗</a>
          <a class="btn" href="${gmapsHref(p)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
          <a class="btn" href="${wazeHref(p)}" target="_blank" rel="noopener noreferrer">Waze ↗</a>
        </div>
        <div class="popup-meta">
          <a class="report-link" href="${reportHref(p)}" target="_blank" rel="noopener noreferrer">Report issue ↗</a>
        </div>
      </div>
    `;
  }

  function renderMarkers(list) {
    markersLayer.clearLayers();
    markerMap.clear();
    list.forEach((p) => {
      const isSel = p.id === state.selectedId;
      const m = L.marker([p.lat, p.lng], {
        icon: makePinIcon(p, isSel),
        zIndexOffset: isSel ? 500 : 100
      })
        .addTo(markersLayer)
        .bindPopup(popupHtml(p));

      m.on("click", () => {
        state.selectedId = p.id;
        renderList();
        highlightSelectedMarker();
        const selCard = document.querySelector(".place-card.selected");
        if (selCard && window.innerWidth > 820) {
          selCard.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      });

      markerMap.set(p.id, m);
    });
  }

  function highlightSelectedMarker() {
    filteredPlaces().forEach((p) => {
      const m = markerMap.get(p.id);
      if (!m) return;
      const isSel = p.id === state.selectedId;
      m.setIcon(makePinIcon(p, isSel));
      m.setZIndexOffset(isSel ? 500 : 100);
    });
  }

  function setMobileView(view) {
    document.body.classList.toggle("mobile-view-map", view === "map");
    document.body.classList.toggle("mobile-view-list", view === "list");

    document.getElementById("mobMapBtn").classList.toggle("active", view === "map");
    document.getElementById("mobListBtn").classList.toggle("active", view === "list");

    if (view === "map") {
      setTimeout(() => map.invalidateSize(), 60);
    }
    renderList();
  }

  function renderList() {
    const listEl = document.getElementById("listContainer");
    const list = filteredPlaces();

    document.getElementById("countBadge").textContent = `(${list.length})`;
    document.getElementById("mobListBtn").textContent = `List (${list.length})`;
    updateFilterToggleLabel();

    listEl.innerHTML = "";
    if (!list.length) {
      const qTrim = state.search.trim();
      listEl.innerHTML = `
        <div class="empty-state">
          <div>No restaurants match your filters.</div>
          ${qTrim ? `<button id="searchAsAddrBtn" type="button" class="btn btn-primary">Show restaurants near "${escapeHtml(qTrim)}"</button>` : ""}
          <button id="resetFiltersBtn" type="button" class="btn ${qTrim ? "" : "btn-primary"}">Reset filters</button>
        </div>
      `;
      document.getElementById("searchAsAddrBtn")?.addEventListener("click", () => {
        state.search = "";
        document.getElementById("searchInput").value = "";
        searchByAddress(qTrim);
      });
      document.getElementById("resetFiltersBtn")?.addEventListener("click", resetFilters);
      return;
    }

    list.forEach((p) => {
      const card = document.createElement("div");
      card.className = `place-card ${p.id === state.selectedId ? "selected" : ""}`;
      const cat = CAT_META[p.cat] || { label: p.cat, color: "#3b82f6" };
      card.innerHTML = `
        <div class="card-top">
          <div class="card-name">${escapeHtml(p.name)}</div>
          <div class="dist-tag">${formatDist(p.distKm)}</div>
        </div>
        <div class="card-badges">
          <span class="badge"><span class="dot" style="background:${cat.color}"></span> ${escapeHtml(cat.label)}</span>
          <span class="badge">${travelLabel(p.distKm)}</span>
          ${p.kosher ? '<span class="badge badge-kosher">Kosher</span>' : ""}
        </div>
        <div class="card-addr">${escapeHtml(p.addr)}</div>
        ${p.note ? `<div class="card-note">${escapeHtml(p.note)}</div>` : ""}
        <div class="card-actions">
          <a class="btn btn-primary" href="${menuHref(p)}" target="_blank" rel="noopener noreferrer">Menu ↗</a>
          <a class="btn" href="${gmapsHref(p)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
          <a class="btn" href="${wazeHref(p)}" target="_blank" rel="noopener noreferrer">Waze ↗</a>
        </div>
      `;
      card.addEventListener("click", (ev) => {
        if (ev.target.closest("a, button")) return;
        state.selectedId = p.id;
        if (window.innerWidth <= 820) setMobileView("map");
        else renderList();
        highlightSelectedMarker();
        setTimeout(() => {
          const m = markerMap.get(p.id);
          if (m && markersLayer.zoomToShowLayer) {
            markersLayer.zoomToShowLayer(m, () => {
              map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 15), { duration: 0.4 });
              m.openPopup();
            });
          } else {
            map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 15), { duration: 0.45 });
            if (m) m.openPopup();
          }
        }, 80);
      });
      listEl.appendChild(card);
    });

    // If user searched for something that matches a closed venue in the Graveyard, show a helpful hint.
    const q = state.search.trim();
    if (q && GRAVEYARD_PLACES.length) {
      const deadMatches = GRAVEYARD_PLACES.filter((g) =>
        matchesQuery(`${g.name} ${g.addr} ${g.area || ""}`, q)
      );
      if (deadMatches.length) {
        const hint = document.createElement("div");
        hint.className = "graveyard-search-hint";
        hint.innerHTML = `${TOMBSTONE_SVG} Also in Graveyard (permanently closed): <strong>${deadMatches
          .map((d) => escapeHtml(d.name))
          .join(", ")}</strong>`;
        hint.addEventListener("click", openGraveyard);
        listEl.appendChild(hint);
      }
    }
  }

  function renderAll() {
    renderOrigin();
    renderMarkers(filteredPlaces());
    renderList();
  }

  // --- Continuous Live GPS Tracking (watchPosition) ---
  function stopLiveLocation() {
    if (gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    gpsCenteredOnce = false;
  }

  function startLiveLocation(recenter = true) {
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by this browser.");
      return;
    }
    if (gpsWatchId !== null) {
      if (recenter && activeOrigin.isGps) {
        map.flyTo([activeOrigin.lat, activeOrigin.lng], Math.max(map.getZoom(), 15), { duration: 0.45 });
        showToast("Centered on your live GPS location");
      }
      return;
    }

    gpsCenteredOnce = false;
    showToast("Starting live GPS tracking...");
    gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const movedMeters = activeOrigin.isGps
          ? haversineKm(activeOrigin.lat, activeOrigin.lng, lat, lng) * 1000
          : Infinity;

        activeOrigin = {
          lat,
          lng,
          accuracy: pos.coords.accuracy,
          label: `Live GPS (±${Math.round(pos.coords.accuracy)}m)`,
          isGps: true,
          isCustomAddress: false
        };
        saveJson(ORIGIN_KEY, activeOrigin);

        if (!gpsCenteredOnce || movedMeters >= 10) {
          renderAll();
        } else {
          renderOrigin();
        }

        if (!gpsCenteredOnce) {
          gpsCenteredOnce = true;
          map.flyTo([lat, lng], 15, { duration: 0.55 });
          showToast("Live GPS active. Updates as you walk.");
        }
      },
      (err) => {
        stopLiveLocation();
        renderOrigin();
        const msg =
          err.code === 1
            ? "Location permission denied. Allow location access in your browser."
            : location.protocol === "file:"
              ? "GPS requires HTTPS (use the GitHub Pages URL on your phone)."
              : "Could not get GPS location. Try again outdoors.";
        showToast(msg);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 }
    );
    renderOrigin();
  }

  document.getElementById("locateBtn").addEventListener("click", () => startLiveLocation(true));

  function clearCustomOrigin() {
    stopLiveLocation();
    activeOrigin = { ...DEFAULT_ORIGIN, isGps: false, isCustomAddress: false };
    saveJson(ORIGIN_KEY, activeOrigin);
    closeAddressBar();
    renderAll();
    map.flyTo([activeOrigin.lat, activeOrigin.lng], 13, { duration: 0.45 });
    showToast(`Centered on ${DEFAULT_ORIGIN.label}`);
  }

  document.getElementById("resetOriginBtn").addEventListener("click", clearCustomOrigin);
  document.getElementById("clearOriginBtn")?.addEventListener("click", clearCustomOrigin);
  document.getElementById("mapClearAddrBtn")?.addEventListener("click", clearCustomOrigin);
  document.getElementById("clearFiltersBtn")?.addEventListener("click", resetFilters);

  // --- Keyless Address Search (OpenStreetMap Nominatim + Photon fallback) ---
  function openAddressBar() {
    const bar = document.getElementById("addressBar");
    const inp = document.getElementById("addressInput");
    bar?.classList.remove("hidden");
    if (inp) {
      inp.value = activeOrigin.isCustomAddress ? activeOrigin.label : "";
      inp.focus();
      inp.select();
    }
  }

  function closeAddressBar() {
    document.getElementById("addressBar")?.classList.add("hidden");
  }

  async function geocodeAddressIL(query) {
    const inIsrael = (lat, lng) => lat >= 29.45 && lat <= 33.35 && lng >= 34.2 && lng <= 35.9;
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&countrycodes=il&format=json&limit=1&accept-language=he,en`;
      const res = await fetch(nomUrl, { headers: { Accept: "application/json" } });
      if (res.ok) {
        const arr = await res.json();
        if (arr && arr.length) {
          const lat = Number(arr[0].lat);
          const lng = Number(arr[0].lon);
          if (inIsrael(lat, lng)) return { lat, lng };
        }
      }
    } catch {}

    try {
      const phUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=1&bbox=34.2,29.45,35.9,33.35`;
      const res = await fetch(phUrl);
      if (res.ok) {
        const data = await res.json();
        const feat = data?.features?.[0];
        if (feat?.geometry?.coordinates) {
          const [lng, lat] = feat.geometry.coordinates;
          if (inIsrael(lat, lng)) return { lat, lng };
        }
      }
    } catch {}
    return null;
  }

  async function searchByAddress(q) {
    const query = String(q || "").trim();
    if (!query) return;
    const goBtn = document.getElementById("addressGoBtn");
    if (goBtn) {
      goBtn.disabled = true;
      goBtn.textContent = "...";
    }
    showToast(`Finding "${query}"...`);
    const hit = await geocodeAddressIL(query);
    if (goBtn) {
      goBtn.disabled = false;
      goBtn.textContent = "Go";
    }

    if (!hit) {
      showToast("Address not found in Israel. Try adding the city name.");
      return;
    }

    stopLiveLocation();
    activeOrigin = {
      lat: hit.lat,
      lng: hit.lng,
      label: query,
      isGps: false,
      isCustomAddress: true
    };
    saveJson(ORIGIN_KEY, activeOrigin);
    closeAddressBar();
    renderAll();
    map.flyTo([hit.lat, hit.lng], 14, { duration: 0.5 });
    showToast(`Showing restaurants near ${query}`);
  }

  document.getElementById("addressBtn")?.addEventListener("click", openAddressBar);
  document.getElementById("originBadge")?.addEventListener("click", openAddressBar);
  document.getElementById("closeAddressBtn")?.addEventListener("click", closeAddressBar);

  document.getElementById("addressForm")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const inp = document.getElementById("addressInput");
    searchByAddress(inp?.value || "");
  });

  // --- Filter & Navigation Events ---
  document.getElementById("mobMapBtn").addEventListener("click", () => setMobileView("map"));
  document.getElementById("mobListBtn").addEventListener("click", () => setMobileView("list"));

  function activeFilterCount() {
    let n = 0;
    if (state.maxKm) n += 1;
    if (state.cat !== "all") n += 1;
    if (state.kosherOnly) n += 1;
    if (state.hideChains) n += 1;
    return n;
  }

  function updateFilterToggleLabel() {
    const btn = document.getElementById("filtersToggleBtn");
    const count = activeFilterCount();
    const hasAny = count > 0 || Boolean(state.search.trim());
    document.getElementById("clearFiltersBtn")?.classList.toggle("hidden", !hasAny);
    if (!btn) return;
    btn.setAttribute("aria-expanded", String(state.filtersOpen));
    btn.textContent = state.filtersOpen ? "Hide" : count ? `Filters (${count})` : "Filters";
  }

  function resetFilters() {
    state.search = "";
    state.maxKm = null;
    state.cat = "all";
    state.kosherOnly = false;
    state.hideChains = false;
    document.getElementById("searchInput").value = "";
    document.querySelectorAll("[data-dist]").forEach((b) => b.classList.toggle("active", b.dataset.dist === "all"));
    document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b.dataset.cat === "all"));
    document.getElementById("kosherToggle").classList.remove("active");
    document.getElementById("hideChainsToggle")?.classList.remove("active");
    renderAll();
  }

  document.getElementById("filtersToggleBtn").addEventListener("click", () => {
    state.filtersOpen = !state.filtersOpen;
    document.getElementById("filterGroups").classList.toggle("mobile-collapsed", !state.filtersOpen);
    updateFilterToggleLabel();
  });

  document.getElementById("searchInput").addEventListener("input", (ev) => {
    state.search = ev.target.value;
    renderAll();
  });

  document.getElementById("searchInput").addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && state.search.trim() && filteredPlaces().length === 0) {
      ev.preventDefault();
      const qTrim = state.search.trim();
      state.search = "";
      ev.currentTarget.value = "";
      searchByAddress(qTrim);
    }
  });

  document.querySelectorAll("[data-dist]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.dist;
      state.maxKm = val === "all" ? null : Number(val);
      document.querySelectorAll("[data-dist]").forEach((b) => b.classList.toggle("active", b === btn));
      renderAll();
      if (state.maxKm === 2) map.flyTo([activeOrigin.lat, activeOrigin.lng], 14, { duration: 0.4 });
      else if (state.maxKm === 5) map.flyTo([activeOrigin.lat, activeOrigin.lng], 13, { duration: 0.4 });
      else if (state.maxKm === 15) map.flyTo([activeOrigin.lat, activeOrigin.lng], 11, { duration: 0.4 });
    });
  });

  document.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.cat = btn.dataset.cat;
      document.querySelectorAll("[data-cat]").forEach((b) => b.classList.toggle("active", b === btn));
      renderAll();
    });
  });

  document.getElementById("kosherToggle").addEventListener("click", (ev) => {
    state.kosherOnly = !state.kosherOnly;
    ev.currentTarget.classList.toggle("active", state.kosherOnly);
    renderAll();
  });

  document.getElementById("hideChainsToggle")?.addEventListener("click", (ev) => {
    state.hideChains = !state.hideChains;
    ev.currentTarget.classList.toggle("active", state.hideChains);
    renderAll();
  });

  document.getElementById("fitAllBtn").addEventListener("click", () => {
    const list = filteredPlaces();
    if (!list.length) return;
    const pts = list.map((p) => [p.lat, p.lng]);
    if (activeOrigin.isGps) pts.push([activeOrigin.lat, activeOrigin.lng]);
    map.fitBounds(L.latLngBounds(pts), { padding: [36, 36] });
  });

  function toggleTheme() {
    const isLight = document.body.classList.contains("light");
    applyTheme(isLight ? "dark" : "light");
  }
  document.getElementById("themeBtn").addEventListener("click", toggleTheme);
  document.getElementById("mapThemeBtn").addEventListener("click", toggleTheme);

  document.getElementById("buymeLink").href = window.BUYME_VOUCHER_URL;

  // --- Freshness Badge & Graveyard Modal ---
  if (LAST_UPDATED) {
    const footEl = document.getElementById("footerUpdated");
    if (footEl) footEl.textContent = `Updated ${LAST_UPDATED}`;
    const gyUpd = document.getElementById("graveyardUpdated");
    if (gyUpd) gyUpd.textContent = `(Updated ${LAST_UPDATED})`;
  }

  const gyCount = document.getElementById("graveyardCount");
  if (gyCount) gyCount.textContent = String(GRAVEYARD_PLACES.length);

  function renderGraveyard() {
    const container = document.getElementById("graveyardList");
    if (!container) return;
    if (!GRAVEYARD_PLACES.length) {
      container.innerHTML = `<div style="padding:16px;color:var(--muted);text-align:center;">No closed venues recorded yet.</div>`;
      return;
    }
    container.innerHTML = GRAVEYARD_PLACES.map(
      (g) => `
      <div class="graveyard-card">
        <div class="graveyard-card-top">
          <div class="graveyard-name">${TOMBSTONE_SVG} ${escapeHtml(g.name)}</div>
          <span class="badge">${escapeHtml(g.area || "")}</span>
        </div>
        <div class="card-addr">${escapeHtml(g.addr || "")}</div>
        ${g.reason ? `<div class="graveyard-reason">${escapeHtml(g.reason)}</div>` : ""}
        <div class="card-actions">
          <a class="btn" href="${gmapsHref(g)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
          ${g.menu ? `<a class="btn" href="${g.menu}" target="_blank" rel="noopener noreferrer">Old Menu ↗</a>` : ""}
        </div>
      </div>
    `
    ).join("");
  }

  let lastFocusedEl = null;

  function openGraveyard() {
    lastFocusedEl = document.activeElement;
    renderGraveyard();
    const modal = document.getElementById("graveyardModal");
    modal?.classList.remove("hidden");
    document.getElementById("closeGraveyardBtn")?.focus();
  }

  function closeGraveyard() {
    const modal = document.getElementById("graveyardModal");
    if (!modal || modal.classList.contains("hidden")) return;
    modal.classList.add("hidden");
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") lastFocusedEl.focus();
  }

  document.getElementById("graveyardBtn")?.addEventListener("click", openGraveyard);
  document.getElementById("mapGraveyardBtn")?.addEventListener("click", openGraveyard);
  document.getElementById("closeGraveyardBtn")?.addEventListener("click", closeGraveyard);
  document.getElementById("graveyardModal")?.addEventListener("click", (ev) => {
    if (ev.target.id === "graveyardModal") closeGraveyard();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      closeGraveyard();
      closeAddressBar();
    }
  });

  // Initial state
  document.body.classList.add("mobile-view-map");
  renderAll();
})();
