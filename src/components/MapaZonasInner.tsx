"use client";

import { MapContainer, TileLayer, CircleMarker, Tooltip, Polygon } from "react-leaflet";
import "leaflet/dist/leaflet.css";

export interface PuntoBodega {
  id: number;
  nombre: string;
  lat: number;
  lng: number;
  color: string;
}
export interface PuntoCiudad {
  ciudad: string;
  lat: number;
  lng: number;
  bodegaId: number;
  bodegaNombre: string;
  color: string;
  externa: number;
  ibague: number;
  total: number;
}
export interface ZonaArea {
  bodegaId: number;
  bodegaNombre: string;
  color: string;
  positions: [number, number][];
}

export default function MapaZonasInner({
  bodegas,
  ciudades,
  zonas,
}: {
  bodegas: PuntoBodega[];
  ciudades: PuntoCiudad[];
  zonas: ZonaArea[];
}) {
  const center: [number, number] = [4.6, -74.3];

  return (
    <MapContainer
      center={center}
      zoom={6}
      scrollWheelZoom
      style={{ height: 540, width: "100%", borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {/* Áreas sombreadas: zona que cubre cada bodega */}
      {zonas.map((z) => (
        <Polygon
          key={"z" + z.bodegaId}
          positions={z.positions}
          pathOptions={{ color: z.color, fillColor: z.color, fillOpacity: 0.18, weight: 1.5, opacity: 0.7 }}
        >
          <Tooltip sticky>
            <b>{z.bodegaNombre}</b> — zona de cobertura
          </Tooltip>
        </Polygon>
      ))}

      {/* Ciudades, coloreadas según su bodega */}
      {ciudades.map((c, i) => (
        <CircleMarker
          key={"c" + i}
          center={[c.lat, c.lng]}
          radius={4}
          pathOptions={{ color: c.color, fillColor: c.color, fillOpacity: 0.9, weight: 1 }}
        >
          <Tooltip>
            <div style={{ fontSize: 12 }}>
              <b>{c.ciudad}</b>
              <br />
              Zona: {c.bodegaNombre}
              <br />
              Externa: {c.externa} · Ibagué: {c.ibague} · Total: {c.total}
            </div>
          </Tooltip>
        </CircleMarker>
      ))}

      {/* Bodegas externas (marcador grande con borde) */}
      {bodegas.map((b) => (
        <CircleMarker
          key={"b" + b.id}
          center={[b.lat, b.lng]}
          radius={10}
          pathOptions={{ color: "#111827", fillColor: b.color, fillOpacity: 1, weight: 2.5 }}
        >
          <Tooltip direction="top" offset={[0, -6]}>
            <b>{b.nombre}</b> (bodega)
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
