import Link from "next/link";

export function Kpi({
  titulo,
  valor,
  sub,
  color = "text-brand",
}: {
  titulo: string;
  valor: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div className="card p-4">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className={`text-2xl font-bold mt-1 ${color}`}>{valor}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

export function SectionCard({
  titulo,
  children,
  accion,
}: {
  titulo: string;
  children: React.ReactNode;
  accion?: React.ReactNode;
}) {
  return (
    <div className="card p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-semibold text-gray-800">{titulo}</h2>
        {accion}
      </div>
      {children}
    </div>
  );
}

export function LinkBtn({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="btn-ghost text-xs">
      {children}
    </Link>
  );
}
