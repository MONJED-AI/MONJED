/** Complete catalog of all 54 sovereign African nations.
 * Live weather and seismic risk levels come from GET /dashboard/live-feeds.
 */

const RAW_AFRICA_ZONES = [
  // North Africa (6)
  ["EG", "Egypt", "Cairo", "North Africa", 30.04, 31.24, "30.04°N 31.24°E", [1, 8, 5], [4.4, 20, 110]],
  ["MA", "Morocco", "Al Haouz", "North Africa", 31.34, -7.95, "31.34°N 07.95°W", [3, 15, 10], [6.2, 10, 40]],
  ["DZ", "Algeria", "Algiers", "North Africa", 36.75, 3.06, "36.75°N 03.06°E", [6, 28, 18], [5.0, 12, 65]],
  ["TN", "Tunisia", "Tunis", "North Africa", 36.81, 10.18, "36.81°N 10.18°E", [5, 22, 14], [4.1, 16, 110]],
  ["LY", "Libya", "Derna", "North Africa", 32.76, 22.64, "32.76°N 22.64°E", [12, 62, 30], [4.5, 18, 120]],
  ["MR", "Mauritania", "Nouakchott", "North Africa", 18.09, -15.98, "18.09°N 15.98°W", [4, 18, 10], [2.2, 24, 260]],
  // East Africa (15)
  ["KE", "Kenya", "Kisumu", "East Africa", -0.09, 34.77, "00.09°S 34.77°E", [18, 95, 70], [3.2, 18, 120]],
  ["ET", "Ethiopia", "Awash", "East Africa", 8.99, 40.17, "08.99°N 40.17°E", [4, 18, 12], [5.1, 12, 80]],
  ["SO", "Somalia", "Beledweyne", "East Africa", 4.74, 45.2, "04.74°N 45.20°E", [22, 110, 85], [2.8, 22, 200]],
  ["SD", "Sudan", "Khartoum", "East Africa", 15.5, 32.56, "15.50°N 32.56°E", [15, 80, 65], [3.0, 22, 180]],
  ["SS", "South Sudan", "Bor", "East Africa", 6.21, 31.56, "06.21°N 31.56°E", [18, 92, 70], [2.7, 20, 190]],
  ["TZ", "Tanzania", "Dar es Salaam", "East Africa", -6.79, 39.21, "06.79°S 39.21°E", [12, 55, 48], [3.5, 16, 150]],
  ["UG", "Uganda", "Kasese", "East Africa", 0.18, 30.08, "00.18°N 30.08°E", [14, 68, 52], [4.0, 15, 95]],
  ["RW", "Rwanda", "Kigali", "East Africa", -1.94, 30.06, "01.94°S 30.06°E", [13, 60, 44], [4.2, 14, 85]],
  ["BI", "Burundi", "Bujumbura", "East Africa", -3.38, 29.36, "03.38°S 29.36°E", [14, 64, 48], [4.4, 13, 75]],
  ["ER", "Eritrea", "Asmara", "East Africa", 15.33, 38.93, "15.33°N 38.93°E", [5, 22, 14], [4.3, 15, 100]],
  ["DJ", "Djibouti", "Djibouti City", "East Africa", 11.59, 43.15, "11.59°N 43.15°E", [6, 26, 16], [4.7, 11, 70]],
  ["MG", "Madagascar", "Toamasina", "East Africa", -18.14, 49.4, "18.14°S 49.40°E", [20, 102, 74], [2.6, 24, 220]],
  ["MU", "Mauritius", "Port Louis", "East Africa", -20.16, 57.5, "20.16°S 57.50°E", [16, 78, 55], [2.1, 28, 300]],
  ["KM", "Comoros", "Moroni", "East Africa", -11.7, 43.26, "11.70°S 43.26°E", [14, 66, 46], [3.6, 16, 130]],
  ["SC", "Seychelles", "Victoria", "East Africa", -4.62, 55.45, "04.62°S 55.45°E", [12, 52, 36], [2.0, 30, 320]],
  // West Africa (15)
  ["NG", "Nigeria", "Lokoja", "West Africa", 7.8, 6.74, "07.80°N 06.74°E", [10, 45, 40], [4.6, 15, 90]],
  ["GH", "Ghana", "Accra", "West Africa", 5.6, -0.19, "05.60°N 00.19°W", [9, 42, 35], [2.4, 28, 280]],
  ["SN", "Senegal", "Dakar", "West Africa", 14.72, -17.47, "14.72°N 17.47°W", [8, 38, 26], [2.2, 26, 290]],
  ["CI", "Côte d'Ivoire", "Abidjan", "West Africa", 5.36, -4.01, "05.36°N 04.01°W", [13, 62, 45], [2.3, 25, 270]],
  ["ML", "Mali", "Bamako", "West Africa", 12.64, -8.0, "12.64°N 08.00°W", [9, 40, 28], [2.0, 30, 310]],
  ["NE", "Niger", "Niamey", "West Africa", 13.51, 2.13, "13.51°N 02.13°E", [11, 50, 34], [2.1, 28, 300]],
  ["BF", "Burkina Faso", "Ouagadougou", "West Africa", 12.37, -1.52, "12.37°N 01.52°W", [8, 36, 25], [2.0, 28, 310]],
  ["GN", "Guinea", "Conakry", "West Africa", 9.64, -13.58, "09.64°N 13.58°W", [17, 84, 62], [2.5, 22, 240]],
  ["BJ", "Benin", "Cotonou", "West Africa", 6.37, 2.39, "06.37°N 02.39°E", [11, 52, 38], [2.2, 26, 280]],
  ["TG", "Togo", "Lomé", "West Africa", 6.13, 1.22, "06.13°N 01.22°E", [10, 46, 32], [2.2, 26, 280]],
  ["SL", "Sierra Leone", "Freetown", "West Africa", 8.46, -13.23, "08.46°N 13.23°W", [18, 90, 68], [2.4, 24, 250]],
  ["LR", "Liberia", "Monrovia", "West Africa", 6.31, -10.8, "06.31°N 10.80°W", [16, 82, 60], [2.2, 26, 260]],
  ["GM", "Gambia", "Banjul", "West Africa", 13.45, -16.58, "13.45°N 16.58°W", [9, 44, 30], [2.0, 28, 300]],
  ["GW", "Guinea-Bissau", "Bissau", "West Africa", 11.86, -15.6, "11.86°N 15.60°W", [12, 56, 40], [2.1, 26, 290]],
  ["CV", "Cabo Verde", "Praia", "West Africa", 14.93, -23.51, "14.93°N 23.51°W", [6, 24, 15], [3.4, 16, 140]],
  // Central Africa (9)
  ["CD", "DR Congo", "Goma", "Central Africa", -1.66, 29.22, "01.66°S 29.22°E", [11, 50, 44], [4.8, 14, 70]],
  ["CM", "Cameroon", "Douala", "Central Africa", 4.05, 9.77, "04.05°N 09.77°E", [15, 76, 54], [3.1, 18, 140]],
  ["TD", "Chad", "N'Djamena", "Central Africa", 12.13, 15.05, "12.13°N 15.05°E", [13, 64, 46], [2.0, 25, 260]],
  ["AO", "Angola", "Luanda", "Central Africa", -8.84, 13.23, "08.84°S 13.23°E", [10, 48, 32], [2.6, 22, 210]],
  ["CG", "Republic of the Congo", "Brazzaville", "Central Africa", -4.27, 15.24, "04.27°S 15.24°E", [12, 58, 42], [2.4, 24, 230]],
  ["CF", "Central African Republic", "Bangui", "Central Africa", 4.39, 18.56, "04.39°N 18.56°E", [11, 52, 38], [2.2, 25, 250]],
  ["GA", "Gabon", "Libreville", "Central Africa", 0.42, 9.47, "00.42°N 09.47°E", [13, 60, 44], [2.3, 24, 240]],
  ["GQ", "Equatorial Guinea", "Malabo", "Central Africa", 3.75, 8.78, "03.75°N 08.78°E", [14, 66, 48], [2.8, 20, 190]],
  ["ST", "São Tomé and Príncipe", "São Tomé", "Central Africa", 0.34, 6.73, "00.34°N 06.73°E", [12, 54, 38], [2.5, 22, 220]],
  // Southern Africa (9)
  ["ZA", "South Africa", "Durban", "Southern Africa", -29.86, 31.02, "29.86°S 31.02°E", [2, 12, 8], [4.8, 10, 110]],
  ["MZ", "Mozambique", "Beira", "Southern Africa", -19.84, 34.84, "19.84°S 34.84°E", [16, 88, 60], [2.5, 25, 250]],
  ["MW", "Malawi", "Blantyre", "Southern Africa", -15.79, 35.01, "15.79°S 35.01°E", [16, 84, 58], [3.8, 14, 110]],
  ["ZW", "Zimbabwe", "Harare", "Southern Africa", -17.83, 31.05, "17.83°S 31.05°E", [9, 44, 30], [2.9, 20, 180]],
  ["ZM", "Zambia", "Lusaka", "Southern Africa", -15.39, 28.32, "15.39°S 28.32°E", [10, 48, 34], [3.2, 18, 160]],
  ["BW", "Botswana", "Gaborone", "Southern Africa", -24.63, 25.91, "24.63°S 25.91°E", [4, 18, 12], [4.2, 14, 140]],
  ["NA", "Namibia", "Windhoek", "Southern Africa", -22.56, 17.08, "22.56°S 17.08°E", [3, 14, 8], [2.4, 24, 240]],
  ["LS", "Lesotho", "Maseru", "Southern Africa", -29.32, 27.48, "29.32°S 27.48°E", [7, 32, 20], [4.1, 14, 150]],
  ["SZ", "Eswatini", "Mbabane", "Southern Africa", -26.31, 31.14, "26.31°S 31.14°E", [8, 38, 24], [3.9, 16, 160]],
];

export const ZONES = RAW_AFRICA_ZONES.map(
  ([code, name, city, region, lat, lng, coords, f, q]) => ({
    code,
    zone_id: code,
    name,
    city,
    region,
    lat,
    lng,
    coords,
    floodObs: {
      rainfall_1h_mm: f[0],
      rainfall_24h_mm: f[1],
      previous_rainfall_24h_mm: f[2],
    },
    quakeObs: {
      magnitude: q[0],
      depth_km: q[1],
      distance_km: q[2],
    },
  })
);

export function zoneByCode(code) {
  const c = String(code || "").toUpperCase();
  return ZONES.find((z) => z.code === c || z.zone_id === c) || ZONES[0];
}

/** Map API risk_level → map color key used by RiskMap / badges */
export function mapLevel(apiLevel) {
  const n = String(apiLevel || "low").toLowerCase();
  if (n === "critical" || n === "high") return "high";
  if (n === "moderate" || n === "medium") return "medium";
  return "low";
}
