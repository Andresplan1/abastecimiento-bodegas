"use client";

import dynamic from "next/dynamic";
import type { PuntoBodega, PuntoCiudad, ZonaArea } from "./MapaZonasInner";

// Leaflet necesita 'window', así que el mapa se carga solo en el cliente.
const Inner = dynamic(() => import("./MapaZonasInner"), {
  ssr: false,
  loading: () => (
    <div className="h-[540px] grid place-items-center text-gray-400 bg-gray-50 rounded-xl">
      Cargando mapa…
    </div>
  ),
});

export default function MapaZonas(props: { bodegas: PuntoBodega[]; ciudades: PuntoCiudad[]; zonas: ZonaArea[] }) {
  return <Inner {...props} />;
}
