"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { mesCorto, num } from "@/lib/format";

const COLORS = ["#0e5a8a", "#f59e0b", "#10b981", "#8b5cf6", "#ef4444", "#14b8a6"];

export function SerieMensual({
  data,
  campo = "galones",
}: {
  data: { periodo: string; cantidad: number; galones: number; venta_neta: number }[];
  campo?: "galones" | "cantidad" | "venta_neta";
}) {
  const d = data.map((r) => ({ ...r, mes: mesCorto(r.periodo) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={d} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="mes" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 11 }} width={54} tickFormatter={(v) => num(v)} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Line type="monotone" dataKey={campo} stroke="#0e5a8a" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BarrasProductos({
  data,
}: {
  data: { descripcion: string | null; articulo: string; galones: number }[];
}) {
  const d = data.map((r) => ({
    nombre: (r.descripcion ?? r.articulo).slice(0, 26),
    galones: Number(r.galones),
  }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(260, d.length * 26)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="nombre" tick={{ fontSize: 10 }} width={160} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Bar dataKey="galones" fill="#0e5a8a" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Dona({
  externa,
  ibague,
}: {
  externa: number;
  ibague: number;
}) {
  const data = [
    { name: "Bodegas externas", value: externa },
    { name: "Planta Ibagué", value: ibague },
  ];
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
          <Cell fill="#f59e0b" />
          <Cell fill="#0e5a8a" />
        </Pie>
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function BarrasBodegas({
  data,
  color = "#0e5a8a",
}: {
  data: { nombre: string; valor: number }[];
  color?: string;
}) {
  const d = data.map((r) => ({ nombre: r.nombre, valor: Number(r.valor) }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, d.length * 34)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="nombre" tick={{ fontSize: 11 }} width={130} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Bar dataKey="valor" fill={color} radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineaPorc({ data }: { data: { periodo: string; pct: number }[] }) {
  const d = data.map((r) => ({ mes: mesCorto(r.periodo), pct: Number(r.pct) }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={d} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="mes" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 11 }} width={40} tickFormatter={(v) => `${v}%`} domain={[0, "auto"]} />
        <Tooltip formatter={(v: number) => `${v}%`} />
        <Line type="monotone" dataKey="pct" stroke="#f59e0b" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BarrasCiudad({
  data,
}: {
  data: { ciudad_entrega: string; gal_desde_bodega: number; gal_desde_ibague: number }[];
}) {
  const d = data.slice(0, 15).map((r) => ({
    ciudad: r.ciudad_entrega || "(sin ciudad)",
    Externa: Number(r.gal_desde_bodega),
    Ibagué: Number(r.gal_desde_ibague),
  }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(280, d.length * 30)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="ciudad" tick={{ fontSize: 10 }} width={110} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Externa" stackId="a" fill="#f59e0b" />
        <Bar dataKey="Ibagué" stackId="a" fill="#0e5a8a" />
      </BarChart>
    </ResponsiveContainer>
  );
}
