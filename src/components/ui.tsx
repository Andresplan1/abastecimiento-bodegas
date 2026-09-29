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
      <p className="text-sm text-gray-500">{titulo}</p>
      <p className={`text-3xl font-bold mt-1 ${color}`}>{valor}</p>
      {sub && <p className="text-sm text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

export function SectionCard({
  titulo,
  desc,
  children,
  accion,
}: {
  titulo: string;
  desc?: string;
  children: React.ReactNode;
  accion?: React.ReactNode;
}) {
  return (
    <div className="card p-4 md:p-6">
      <div className="flex items-start justify-between mb-4 gap-3">
        <div>
          <h2 className="font-bold text-xl text-gray-800">{titulo}</h2>
          {desc && <p className="text-base text-gray-500 mt-1 max-w-2xl">{desc}</p>}
        </div>
        {accion}
      </div>
      {children}
    </div>
  );
}

/**
 * Cuadro de ayuda en palabras simples: dice qué es esta pantalla y qué hacer.
 * `pasos` (opcional) muestra una lista numerada de "qué sigue".
 */
export function Ayuda({
  titulo,
  children,
  pasos,
}: {
  titulo: string;
  children?: React.ReactNode;
  pasos?: string[];
}) {
  return (
    <div className="ayuda">
      <span className="text-2xl leading-none">💡</span>
      <div className="flex-1">
        <p className="ayuda-titulo text-lg">{titulo}</p>
        {children && <div className="mt-1">{children}</div>}
        {pasos && pasos.length > 0 && (
          <ol className="mt-2 space-y-1.5">
            {pasos.map((p, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="paso-num !w-7 !h-7 !text-sm">{idx + 1}</span>
                <span className="pt-0.5">{p}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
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
