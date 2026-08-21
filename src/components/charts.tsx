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
  LabelList,
} from "recharts";
import { mesCorto, num, money } from "@/lib/format";

const MORADO = "#3B2860";
const ROJO = "#D40024";
const COLORS = [MORADO, ROJO, "#10b981", "#8b5cf6", "#ef4444", "#14b8a6"];

export function SerieMensual({
  data,
  campo = "galones",
}: {
  data: { periodo: string; cantidad: number; galones: number; venta_neta: number }[];
  campo?: "galones" | "cantidad" | "venta_neta";
}) {
  const d = data.map((r) => ({ ...r, mes: mesCorto(r.periodo) }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={d} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="mes" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 11 }} width={54} tickFormatter={(v) => num(v)} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Line type="monotone" dataKey={campo} stroke={MORADO} strokeWidth={2} dot={{ r: 2 }}>
          <LabelList dataKey={campo} position="top" fontSize={9} formatter={(v: number) => num(v)} />
        </Line>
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
    <ResponsiveContainer width="100%" height={Math.max(260, d.length * 28)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 48, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="nombre" tick={{ fontSize: 10 }} width={160} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Bar dataKey="galones" fill={MORADO} radius={[0, 4, 4, 0]}>
          <LabelList dataKey="galones" position="right" fontSize={10} formatter={(v: number) => num(v)} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Dona({ externa, ibague }: { externa: number; ibague: number }) {
  const total = externa + ibague || 1;
  const data = [
    { name: "Bodegas externas", value: externa },
    { name: "Planta Ibagué", value: ibague },
  ];
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={55}
          outerRadius={92}
          paddingAngle={2}
          label={({ value }) => `${num(value as number)} (${(((value as number) / total) * 100).toFixed(1)}%)`}
          labelLine={false}
          fontSize={11}
        >
          <Cell fill={ROJO} />
          <Cell fill={MORADO} />
        </Pie>
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function DonaMulti({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((a, d) => a + Number(d.value), 0) || 1;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={50}
          outerRadius={90}
          paddingAngle={2}
          label={({ value }) => `${(((value as number) / total) * 100).toFixed(0)}%`}
          labelLine={false}
          fontSize={11}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function BarrasBodegas({
  data,
  color = MORADO,
}: {
  data: { nombre: string; valor: number }[];
  color?: string;
}) {
  const d = data.map((r) => ({ nombre: r.nombre, valor: Number(r.valor) }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, d.length * 38)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 48, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="nombre" tick={{ fontSize: 11 }} width={130} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Bar dataKey="valor" fill={color} radius={[0, 4, 4, 0]}>
          <LabelList dataKey="valor" position="right" fontSize={11} formatter={(v: number) => num(v)} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LineaPorc({ data }: { data: { periodo: string; pct: number }[] }) {
  const d = data.map((r) => ({ mes: mesCorto(r.periodo), pct: Number(r.pct) }));
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={d} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="mes" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 11 }} width={40} tickFormatter={(v) => `${v}%`} domain={[0, "auto"]} />
        <Tooltip formatter={(v: number) => `${v}%`} />
        <Line type="monotone" dataKey="pct" stroke={ROJO} strokeWidth={2} dot={{ r: 2 }}>
          <LabelList dataKey="pct" position="top" fontSize={9} formatter={(v: number) => `${v}%`} />
        </Line>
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
    <ResponsiveContainer width="100%" height={Math.max(280, d.length * 32)}>
      <BarChart data={d} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" horizontal={false} />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => num(v)} />
        <YAxis type="category" dataKey="ciudad" tick={{ fontSize: 10 }} width={110} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Externa" stackId="a" fill={ROJO}>
          <LabelList dataKey="Externa" position="insideRight" fontSize={9} fill="#fff" formatter={(v: number) => (v > 0 ? num(v) : "")} />
        </Bar>
        <Bar dataKey="Ibagué" stackId="a" fill={MORADO}>
          <LabelList dataKey="Ibagué" position="insideRight" fontSize={9} fill="#fff" formatter={(v: number) => (v > 0 ? num(v) : "")} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Despachos por mes (histórico): externa vs Ibagué apilado, con etiqueta de total por mes.
export function BarrasDespachosMes({
  data,
}: {
  data: { periodo: string; desp_externa: number; desp_ibague: number }[];
}) {
  const d = data.map((r) => ({
    mes: mesCorto(r.periodo),
    Externas: Number(r.desp_externa),
    Ibagué: Number(r.desp_ibague),
    total: Number(r.desp_externa) + Number(r.desp_ibague),
  }));
  const renderTotal = (props: any) => {
    const { x, y, width, index } = props;
    const t = d[index]?.total ?? 0;
    if (!t) return null;
    return (
      <text x={x + width / 2} y={y - 4} textAnchor="middle" fontSize={10} fill="#374151" fontWeight={600}>
        {num(t)}
      </text>
    );
  };
  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={d} margin={{ top: 22, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="mes" tick={{ fontSize: 10 }} interval="preserveStartEnd" angle={-30} textAnchor="end" height={50} />
        <YAxis tick={{ fontSize: 11 }} width={44} tickFormatter={(v) => num(v)} />
        <Tooltip formatter={(v: number) => num(v)} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="Externas" stackId="a" fill={ROJO} />
        <Bar dataKey="Ibagué" stackId="a" fill={MORADO}>
          <LabelList content={renderTotal} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Colores por clasificación ABC-Tendencia (verde = alta rotación … rojo = sin rotación).
export const ABC_COLORS: Record<string, string> = {
  "A+": "#15803d",
  "A-": "#22c55e",
  "B+": "#4d7c0f",
  "B-": "#84cc16",
  "C+": "#a16207",
  "C-": "#eab308",
  "D+": "#c2410c",
  "D-": "#f97316",
  "E+": "#7f1d1d",
  "E-": "#ef4444",
};

// Barras horizontales apiladas: inventario por bodega, segmentado por ABC-Tendencia.
export function BarrasApiladasABC({
  data,
  keys,
  formato = "money",
}: {
  data: any[];
  keys: string[];
  formato?: "money" | "num";
}) {
  const fmt = (v: number) => (formato === "money" ? money(v) : num(v));
  const alto = Math.max(220, data.length * 64 + 60);
  return (
    <ResponsiveContainer width="100%" height={alto}>
      <BarChart layout="vertical" data={data} margin={{ top: 8, right: 20, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={fmt} />
        <YAxis type="category" dataKey="bodega" tick={{ fontSize: 11 }} width={130} />
        <Tooltip formatter={(v: number, n: any) => [fmt(v), n]} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {keys.map((k) => (
          <Bar key={k} dataKey={k} stackId="a" fill={ABC_COLORS[k] ?? "#9ca3af"} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
