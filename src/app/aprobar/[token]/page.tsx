import { createAdminClient } from "@/lib/supabase/server";
import { num, nf1, kilos } from "@/lib/format";
import { aprobarPorToken, rechazarPorToken } from "./actions";

export const dynamic = "force-dynamic";

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: "#f1f5f9", minHeight: "100vh", padding: "24px 14px" }}>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 16 }}>
          <div style={{ fontWeight: 800, color: "#1f5fa8", fontSize: 20 }}>Prolub · Bodegas externas</div>
        </div>
        {children}
        <p style={{ textAlign: "center", color: "#94a3b8", fontSize: 13, marginTop: 20 }}>
          Página segura de esta solicitud. No necesitas usuario ni contraseña.
        </p>
      </div>
    </div>
  );
}

const card: React.CSSProperties = {
  background: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 16,
  boxShadow: "0 6px 20px rgba(20,40,80,.06)",
  padding: 24,
};

export default async function AprobarPage({ params }: { params: { token: string } }) {
  const admin = createAdminClient();
  const { data: ped } = await admin.from("pedidos_traslado").select("*").eq("token", params.token).single();

  if (!ped) {
    return (
      <Marco>
        <div style={{ ...card, textAlign: "center" }}>
          <div style={{ fontSize: 40 }}>🔍</div>
          <h1 style={{ fontSize: 22, margin: "8px 0" }}>No encontramos esta solicitud</h1>
          <p style={{ color: "#64748b" }}>Es posible que el enlace haya cambiado. Escríbenos y con gusto te reenviamos el correo.</p>
        </div>
      </Marco>
    );
  }

  const p = ped as any;
  const { data: bodega } = await admin.from("bodegas").select("nombre, ciudad, jefe_nombre").eq("id", p.bodega_id).single();
  const b = bodega as any;

  const { data: lineasData } = await admin
    .from("asignaciones")
    .select("articulo, cantidad_asignada, cantidad_aprobada, productos(descripcion, galones_por_unidad)")
    .eq("periodo", p.periodo)
    .eq("bodega_id", p.bodega_id)
    .eq("tipo", "abastecer")
    .order("articulo");
  const lineas = (lineasData ?? []) as any[];

  const periodo = String(p.periodo).slice(0, 7);
  const resuelto = p.estado && p.estado !== "pendiente_aprobacion";

  // --- Ya respondido: mostrar el resultado ---
  if (resuelto) {
    const aprobado = p.estado === "aprobado";
    return (
      <Marco>
        <div style={{ ...card, textAlign: "center", borderTop: `6px solid ${aprobado ? "#0f7a3a" : "#b3261e"}` }}>
          <div style={{ fontSize: 44 }}>{aprobado ? "✅" : "✖️"}</div>
          <h1 style={{ fontSize: 22, margin: "8px 0" }}>
            {aprobado ? "¡Gracias! Ya registramos tu aprobación" : "Registramos tu respuesta"}
          </h1>
          <p style={{ color: "#475569", fontSize: 16 }}>
            Envío para <b>{b?.nombre}</b> · periodo {periodo}.
          </p>
          {aprobado ? (
            <p style={{ color: "#475569", fontSize: 16 }}>
              {p.aprobado_total ? "Aprobaste todo el envío." : "Aprobaste el envío con ajustes."} Ya avisamos a
              logística para coordinar el traslado. No tienes que hacer nada más.
            </p>
          ) : (
            <p style={{ color: "#475569", fontSize: 16 }}>
              Rechazaste el envío. Motivo: <i>{p.motivo_rechazo}</i>. Planeación lo corregirá y te reenviará el correo.
            </p>
          )}
        </div>
      </Marco>
    );
  }

  // --- Pendiente: formularios de respuesta ---
  let totalKg = 0;
  const filas = lineas.map((l) => {
    const cant = Number(l.cantidad_asignada ?? 0);
    const kg = kilos(cant, Number(l.productos?.galones_por_unidad ?? 0));
    totalKg += kg;
    return { ...l, cant, kg };
  });

  return (
    <Marco>
      <div style={{ ...card, borderTop: "6px solid #1f5fa8" }}>
        <h1 style={{ fontSize: 24, margin: "0 0 4px" }}>Envío por aprobar</h1>
        <p style={{ color: "#475569", fontSize: 16, marginTop: 0 }}>
          Hola{b?.jefe_nombre ? " " + b.jefe_nombre : ""}, este es el envío para <b>{b?.nombre}</b>
          {b?.ciudad ? ` (${b.ciudad})` : ""} · periodo <b>{periodo}</b>.
        </p>
        <p style={{ color: "#475569", fontSize: 16 }}>
          Puedes <b>aprobar todo</b>, o si no te cabe, escribir en cada producto la <b>cantidad que sí puedes recibir</b> y
          aprobar solo eso. Si no lo puedes recibir, puedes rechazarlo abajo.
        </p>

        {/* FORM APROBAR */}
        <form action={aprobarPorToken}>
          <input type="hidden" name="token" value={params.token} />
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15, marginTop: 8 }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                  <th style={{ padding: "10px 8px" }}>Producto</th>
                  <th style={{ padding: "10px 8px", textAlign: "right" }}>Propuesto</th>
                  <th style={{ padding: "10px 8px", textAlign: "right" }}>Puedo recibir</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.articulo} style={{ borderBottom: "1px solid #eef2f7" }}>
                    <td style={{ padding: "10px 8px" }}>
                      <div style={{ fontWeight: 600 }}>{f.productos?.descripcion ?? f.articulo}</div>
                      <div style={{ fontSize: 12, color: "#94a3b8" }}>{f.articulo}</div>
                    </td>
                    <td style={{ padding: "10px 8px", textAlign: "right", whiteSpace: "nowrap" }}>{num(f.cant)}</td>
                    <td style={{ padding: "10px 8px", textAlign: "right" }}>
                      <input
                        type="number"
                        name={`cant::${f.articulo}`}
                        defaultValue={f.cant}
                        min={0}
                        max={f.cant}
                        step="any"
                        style={{
                          width: 96,
                          padding: "8px 10px",
                          fontSize: 16,
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          textAlign: "right",
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ fontWeight: 700 }}>
                  <td style={{ padding: "10px 8px" }}>Total del envío</td>
                  <td colSpan={2} style={{ padding: "10px 8px", textAlign: "right", color: "#1f5fa8" }}>
                    {nf1.format(totalKg)} kg
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 20 }}>
            <button
              name="modo"
              value="total"
              style={{
                flex: "1 1 220px",
                background: "#0f7a3a",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                padding: "16px 18px",
                fontSize: 18,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✅ Aprobar todo
            </button>
            <button
              name="modo"
              value="parcial"
              style={{
                flex: "1 1 220px",
                background: "#1f5fa8",
                color: "#fff",
                border: "none",
                borderRadius: 12,
                padding: "16px 18px",
                fontSize: 18,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✂️ Aprobar solo estas cantidades
            </button>
          </div>
        </form>

        {/* FORM RECHAZAR */}
        <form action={rechazarPorToken} style={{ marginTop: 24, borderTop: "1px dashed #e2e8f0", paddingTop: 18 }}>
          <input type="hidden" name="token" value={params.token} />
          <label style={{ fontWeight: 700, fontSize: 15 }}>¿No puedes recibirlo? Cuéntanos por qué (opcional):</label>
          <textarea
            name="motivo"
            rows={2}
            placeholder="Ej.: no hay espacio de almacenamiento esta semana"
            style={{
              width: "100%",
              marginTop: 8,
              padding: 12,
              fontSize: 16,
              border: "1px solid #cbd5e1",
              borderRadius: 10,
              boxSizing: "border-box",
            }}
          />
          <button
            style={{
              marginTop: 12,
              background: "#fff",
              color: "#b3261e",
              border: "2px solid #f2c7c4",
              borderRadius: 12,
              padding: "14px 18px",
              fontSize: 16,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            ✖️ Rechazar el envío
          </button>
        </form>
      </div>
    </Marco>
  );
}
