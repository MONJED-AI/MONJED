import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  CircleMarker,
  Tooltip,
  useMap,
} from "react-leaflet";
import { useTheme } from "../lib/theme.jsx";
import "leaflet/dist/leaflet.css";

// Local 50m GeoJSON containing ALL 54 sovereign African nations (including Cabo Verde,
// Comoros, Mauritius, Seychelles, São Tomé and Príncipe, Gambia, Djibouti, Eswatini, Lesotho).
const LOCAL_AFRICA_GEO_URL = "/geo/africa-countries.json";

const SMALL_OR_ISLAND_CODES = new Set([
  "CV", "ST", "KM", "SC", "MU", "GM", "GW", "DJ", "RW", "BI", "GQ", "LS", "SZ", "TG",
]);

const RISK_COLOR = {
  high: "#e11d48",
  medium: "#f59e0b",
  low: "#0d9488",
};

function riskColor(level) {
  return RISK_COLOR[level] ?? "#94a3b8";
}

function FlyToSelected({ country }) {
  const map = useMap();
  useEffect(() => {
    if (country?.lat == null || country?.lng == null) return;
    const zoom = SMALL_OR_ISLAND_CODES.has(country.code) ? 5.5 : 4.6;
    map.flyTo([country.lat, country.lng], zoom, { duration: 0.7 });
  }, [country?.code, country?.lat, country?.lng, map]);
  return null;
}

/**
 * Interactive basemap with crisp 50m country borders for all 54 African nations
 * tinted by independent flood or seismic risk.
 */
export default function RiskMap({
  countries,
  selected,
  onSelect,
  metric = "flood",
  className = "",
}) {
  const { isDark } = useTheme();
  const [geoFeatures, setGeoFeatures] = useState(null);

  const byCode = useMemo(
    () => Object.fromEntries(countries.map((c) => [c.code, c])),
    [countries]
  );

  useEffect(() => {
    let cancelled = false;
    fetch(LOCAL_AFRICA_GEO_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((fc) => {
        if (cancelled) return;
        setGeoFeatures(Array.isArray(fc?.features) ? fc.features : []);
      })
      .catch(() => {
        if (!cancelled) setGeoFeatures([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const styleFeature = (feat) => {
    const code = String(feat?.properties?.code || "").toUpperCase();
    const country = code ? byCode[code] : null;
    if (!country) {
      return {
        fillColor: isDark ? "#1a2438" : "#e2e8f0",
        fillOpacity: isDark ? 0.35 : 0.28,
        color: isDark ? "#2a3548" : "#cbd5e1",
        weight: 0.6,
        opacity: 0.75,
      };
    }
    const level = country[metric];
    const color = riskColor(level);
    const isSelected = selected?.code === code;
    return {
      fillColor: color,
      fillOpacity: isSelected ? 0.58 : 0.4,
      color: isSelected ? (isDark ? "#e8eef8" : "#0f172a") : color,
      weight: isSelected ? 2.2 : 1.1,
      opacity: 0.95,
    };
  };

  const onEachFeature = (feat, layer) => {
    const code = String(feat?.properties?.code || "").toUpperCase();
    const country = code ? byCode[code] : null;
    if (!country) {
      layer.options.interactive = false;
      return;
    }
    const score =
      metric === "flood" ? country.floodScore : country.quakeScore;
    layer.bindTooltip(
      `<strong>${country.name}</strong><br/>${
        metric === "flood" ? "Flood" : "Earthquake"
      }: ${String(country[metric]).toUpperCase()} · ${score}`,
      { sticky: true, opacity: 0.95 }
    );
    layer.on({
      click: () => onSelect(country),
      mouseover: (e) => {
        e.target.setStyle({ fillOpacity: 0.65, weight: 2.2 });
      },
      mouseout: (e) => {
        e.target.setStyle(styleFeature(feat));
      },
    });
  };

  const geoKey = `${metric}-${isDark ? "d" : "l"}-${countries
    .map(
      (c) =>
        `${c.code}:${c[metric]}:${metric === "flood" ? c.floodScore : c.quakeScore}`
    )
    .join(",")}-${selected?.code || ""}`;

  // English-only CARTO basemaps (Voyager for light mode, Dark Matter for dark mode)
  const tileUrl = isDark
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-line monjed-risk-map ${className}`}
    >
      {geoFeatures === null && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-panel/80 text-xs font-medium text-slate">
          Loading 54-country borders…
        </div>
      )}

      <MapContainer
        center={[2, 18]}
        zoom={3}
        minZoom={2.5}
        maxZoom={9}
        scrollWheelZoom
        className="h-[440px] w-full z-0"
        worldCopyJump={false}
        maxBounds={[
          [-40, -30],
          [42, 64],
        ]}
        maxBoundsViscosity={0.85}
      >
        <TileLayer
          key={isDark ? "dark" : "light"}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
          url={tileUrl}
        />

        <FlyToSelected country={selected} />

        {geoFeatures && geoFeatures.length > 0 && (
          <GeoJSON
            key={geoKey}
            data={{ type: "FeatureCollection", features: geoFeatures }}
            style={styleFeature}
            onEachFeature={onEachFeature}
          />
        )}

        {/* Clickable pins for all 54 African countries so tiny/island nations stay easy to spot and hit */}
        {countries.map((c) => {
          const level = c[metric];
          const color = riskColor(level);
          const isSelected = selected?.code === c.code;
          const isSmall = SMALL_OR_ISLAND_CODES.has(c.code);
          const score = metric === "flood" ? c.floodScore : c.quakeScore;
          return (
            <CircleMarker
              key={c.code}
              center={[c.lat, c.lng]}
              radius={isSelected ? 8 : isSmall ? 5.5 : 4.5}
              pathOptions={{
                color: "#ffffff",
                weight: isSelected ? 2 : 1.5,
                fillColor: color,
                fillOpacity: 1,
              }}
              eventHandlers={{ click: () => onSelect(c) }}
            >
              <Tooltip direction="top" offset={[0, -4]} opacity={0.95}>
                <span className="text-xs font-medium tabular-nums">
                  {c.name} · {String(level)} · {score}
                </span>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {geoFeatures && geoFeatures.length === 0 && (
        <p className="absolute bottom-2 left-2 right-2 z-[500] rounded bg-panel/95 px-2.5 py-1.5 text-xs font-medium text-crimson">
          Borders failed to load, but all 54 country pins still work.
        </p>
      )}
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export { riskColor, RISK_COLOR };
