import type { PublicMapReport } from "../types";
import { categoryLabels, severityLabels, statusLabels } from "./mapLabels";

const BULGARIA_BOUNDS = {
  south: 41.2,
  west: 22.3,
  north: 44.3,
  east: 28.7,
};

/** Simplified national border (lng, lat) used for the map mask and outline. */
const BULGARIA_RING: [number, number][] = [
  [22.65715, 44.234923],
  [22.944832, 43.823785],
  [23.332302, 43.897011],
  [24.100679, 43.741051],
  [25.569272, 43.688445],
  [26.065159, 43.943494],
  [27.2424, 44.175986],
  [27.970107, 43.812468],
  [28.558081, 43.707462],
  [28.039095, 43.293172],
  [27.673898, 42.577892],
  [27.99672, 42.007359],
  [27.135739, 42.141485],
  [26.117042, 41.826905],
  [26.106138, 41.328899],
  [25.197201, 41.234486],
  [24.492645, 41.583896],
  [23.692074, 41.309081],
  [22.952377, 41.337994],
  [22.881374, 41.999297],
  [22.380526, 42.32026],
  [22.545012, 42.461362],
  [22.436595, 42.580321],
  [22.604801, 42.898519],
  [22.986019, 43.211161],
  [22.500157, 43.642814],
  [22.410446, 44.008063],
  [22.65715, 44.234923],
];

export function buildMapHtml(reports: PublicMapReport[]): string {
  const markers = reports.filter((report) =>
    report.latitude >= BULGARIA_BOUNDS.south
    && report.latitude <= BULGARIA_BOUNDS.north
    && report.longitude >= BULGARIA_BOUNDS.west
    && report.longitude <= BULGARIA_BOUNDS.east
  ).map((report) => ({
    latitude: report.latitude,
    longitude: report.longitude,
    category: categoryLabels[report.category] ?? "Друг сигнал",
    severity: severityLabels[report.severity] ?? "Неопределена",
    status: statusLabels[report.status] ?? "Подаден",
    municipality: report.municipality,
    createdAt: report.created_at,
  }));
  const markersJson = JSON.stringify(markers).replace(/</g, "\\u003c");
  const outlineJson = JSON.stringify(BULGARIA_RING.map(([lng, lat]) => [lat, lng])).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="bg">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <style>
    html, body, #map { width: 100%; height: 100%; margin: 0; background: #090b0f; }
    * { -webkit-tap-highlight-color: transparent; }
    .leaflet-container { background: #090b0f; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
    .leaflet-popup-content-wrapper {
      border-radius: 12px;
      background: #11151c;
      color: #f5f3ed;
      border: 1px solid #252c38;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
    }
    .leaflet-popup-tip { background: #11151c; border: 1px solid #252c38; }
    .leaflet-popup-content { margin: 12px 14px; font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
    .leaflet-popup-content strong { font-size: 13px; }
    .map-title { font-size: 14px; font-weight: 600; display: block; margin-bottom: 2px; }
    .map-meta { color: #9ba4b2; font-size: 11px; }
    .map-note { color: #f4b942; font-size: 11px; }
    .leaflet-control-attribution {
      background: rgba(9, 11, 15, 0.76) !important;
      color: #6c7685 !important;
      font-size: 9px !important;
      border-radius: 6px 0 0 0;
    }
    .leaflet-control-attribution a { color: #9ba4b2 !important; }
    .leaflet-control-zoom { display: none; }
  </style>
</head>
<body>
  <div id="map" role="application" aria-label="Карта само на България със сигнали от последните 24 часа"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const reports = ${markersJson};
    const borderRing = ${outlineJson};
    const bounds = L.latLngBounds([${BULGARIA_BOUNDS.south}, ${BULGARIA_BOUNDS.west}], [${BULGARIA_BOUNDS.north}, ${BULGARIA_BOUNDS.east}]);
    const map = L.map("map", {
      scrollWheelZoom: false,
      minZoom: 7,
      maxZoom: 18,
      zoomControl: false,
      maxBounds: bounds,
      maxBoundsViscosity: 1
    }).fitBounds(bounds, { padding: [4, 4] });

    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      maxZoom: 18,
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
    }).addTo(map);

    // Dim everything outside the national border so the map reads as Bulgaria only.
    L.polygon([
      [[-85, -180], [-85, 180], [85, 180], [85, -180]],
      borderRing
    ], {
      stroke: false,
      fillColor: "#090b0f",
      fillOpacity: 0.88,
      interactive: false
    }).addTo(map);

    L.polygon(borderRing, {
      color: "#5a6475",
      weight: 1.5,
      fill: false,
      interactive: false
    }).addTo(map);

    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);

    const markers = reports.map((report) => {
      const marker = L.circleMarker([report.latitude, report.longitude], {
        radius: 7,
        color: "#090b0f",
        weight: 2,
        fillColor: "#f4b942",
        fillOpacity: 1
      }).addTo(map);
      const date = new Date(report.createdAt);
      const time = Number.isNaN(date.getTime()) ? "" : date.toLocaleString("bg-BG");
      marker.bindPopup(
        "<span class='map-title'>" + escapeHtml(report.category) + "</span>" +
        "<span class='map-meta'>" + escapeHtml(report.municipality) + "</span><br>" +
        "<span class='map-meta'>Тежест: " + escapeHtml(report.severity) + "</span><br>" +
        "<span class='map-meta'>Статус: " + escapeHtml(report.status) + "</span><br>" +
        "<span class='map-note'>Непотвърден · приблизително местоположение</span>" +
        (time ? "<br><span class='map-meta'>" + escapeHtml(time) + "</span>" : "")
      );
      return marker;
    });

    if (markers.length > 1) {
      map.fitBounds(L.featureGroup(markers).getBounds().pad(0.2), { maxZoom: 13 });
    } else if (markers.length === 1) {
      map.setView(markers[0].getLatLng(), 13);
    }
    setTimeout(() => {
      map.invalidateSize();
      map.setMaxBounds(bounds);
    }, 100);
  </script>
</body>
</html>`;
}
