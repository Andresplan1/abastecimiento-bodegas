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
      <p className="text-[0.82rem] font-medium text-gray-500">{titulo}</p>
      <p className={`text-[2rem] leading-none font-bold mt-2 tnum ${color}`}>{valor}</p>
      {sub && <p className="text-sm text-gray-400 mt-1.5 tnum">{sub}</p>}
    </div>
  );
}

export function SectionCard({
  titulo,
  desc,
  children,
  accion,
  destacado = false,
}: {
  titulo: string;
  desc?: string;
  children: React.ReactNode;
  accion?: React.ReactNode;
  /** Módulo principal de la pantalla: una elevación leve para darle foco. */
  destacado?: boolean;
}) {
  return (
    <section className={`${destacado ? "card-raised" : "card"} p-4 md:p-6`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-semibold text-[1.15rem] text-tinta tracking-[-0.01em]">{titulo}</h2>
          {desc && <p className="text-base text-gray-500 mt-1 max-w-2xl">{desc}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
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
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6 flex-none text-brand mt-0.5" aria-hidden="true">
        <path d="M9 18h6" />
        <path d="M10 21h4" />
        <path d="M12 3a6 6 0 0 1 4 10.5c-.7.6-1 1-1 2v.5H9v-.5c0-1-.3-1.4-1-2A6 6 0 0 1 12 3z" />
      </svg>
      <div className="flex-1">
        <p className="ayuda-titulo text-lg">{titulo}</p>
        {children && <div className="mt-1">{children}</div>}
        {pasos && pasos.length > 0 && (
          <ol className="mt-3 space-y-2">
            {pasos.map((p, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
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
    <Link href={href} className="btn-ghost text-sm">
      {children}
    </Link>
  );
}
