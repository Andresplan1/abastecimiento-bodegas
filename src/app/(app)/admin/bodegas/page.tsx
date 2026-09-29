import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SectionCard, Ayuda } from "@/components/ui";
import { actualizarJefeBodega, crearBodega } from "./actions";
import ContactosInfoManager from "@/components/ContactosInfoManager";

export const dynamic = "force-dynamic";

export default async function AdminBodegasPage() {
  await requireRole(["admin"]);
  const supabase = createClient();
  const [{ data }, { data: contactosData }] = await Promise.all([
    supabase
      .from("bodegas")
      .select("id, nombre, ciudad, operador, jefe_nombre, jefe_email")
      .eq("es_externa", true)
      .order("nombre"),
    supabase.from("contactos_info").select("*").order("created_at", { ascending: true }),
  ]);
  const bodegas = (data ?? []) as any[];
  const contactos = (contactosData ?? []) as any[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-800">Bodegas y jefes</h1>
        <p className="text-gray-500 text-lg mt-1 max-w-2xl">
          Configura quién aprueba en cada bodega y quiénes reciben copia informativa de los envíos.
        </p>
      </div>

      <SectionCard
        titulo="Crear una bodega nueva"
        desc="Agrega una bodega externa cuando se requiera. Aparecerá de inmediato en Planeación, Inventario y en la lista de abajo."
      >
        <form action={crearBodega} className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="label">Nombre de la bodega</label>
            <input name="nombre" required className="input" placeholder="Ej.: Equitel Manizales" />
          </div>
          <div>
            <label className="label">Ciudad</label>
            <input name="ciudad" className="input" placeholder="Ej.: Manizales" />
          </div>
          <div>
            <label className="label">Tipo de bodega</label>
            <select name="operador" defaultValue="Equitel/Consignación" className="input">
              <option value="Equitel/Consignación">Equitel — el jefe debe aprobar</option>
              <option value="OL&T">OL&amp;T — solo informativo (no aprueba)</option>
            </select>
          </div>
          <div className="md:col-span-2 grid md:grid-cols-2 gap-3">
            <div>
              <label className="label">Nombre del jefe (opcional)</label>
              <input name="jefe_nombre" className="input" placeholder="Nombre" />
            </div>
            <div>
              <label className="label">Correo del jefe (opcional)</label>
              <input name="jefe_email" type="email" className="input" placeholder="correo@ejemplo.com" />
            </div>
          </div>
          <div className="md:col-span-2">
            <button className="btn-primary">Crear bodega</button>
          </div>
        </form>
        <p className="text-sm text-gray-400 mt-3">
          Nota: para que el <b>inventario</b> de una bodega totalmente nueva se sincronice solo desde el archivo de
          Drive, avísame el código con el que aparece en ese archivo y lo enlazo. Mientras tanto, la bodega ya
          funciona para el flujo de envíos y aprobaciones.
        </p>
      </SectionCard>

      <SectionCard
        titulo="Jefe de cada bodega (aprobación)"
        desc="A este correo llega la solicitud de aprobación. Las bodegas Equitel deben aprobar; las OL&T solo reciben aviso."
      >
        <div className="space-y-3">
          {bodegas.map((b) => {
            const olt = (b.operador ?? "").toUpperCase().includes("OL&T") || (b.operador ?? "").toUpperCase().includes("OLT");
            return (
              <form
                key={b.id}
                action={actualizarJefeBodega}
                className="flex flex-col md:flex-row md:items-end gap-3 border-b border-gray-100 pb-3"
              >
                <input type="hidden" name="id" value={b.id} />
                <div className="md:w-56">
                  <p className="font-semibold text-gray-800">{b.nombre}</p>
                  <p className="text-xs text-gray-500">
                    {b.ciudad} ·{" "}
                    <span className={olt ? "text-emerald-700" : "text-amber-700"}>
                      {olt ? "OL&T (informativo)" : "Equitel (aprueba)"}
                    </span>
                  </p>
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500">Nombre del jefe</label>
                  <input
                    name="jefe_nombre"
                    defaultValue={b.jefe_nombre ?? ""}
                    placeholder="Nombre"
                    className="w-full text-sm border border-gray-300 rounded-md px-3 py-2"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500">Correo del jefe</label>
                  <input
                    name="jefe_email"
                    type="email"
                    defaultValue={b.jefe_email ?? ""}
                    placeholder="correo@ejemplo.com"
                    className="w-full text-sm border border-gray-300 rounded-md px-3 py-2"
                  />
                </div>
                <button className="btn-primary text-sm">Guardar</button>
              </form>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        titulo="Personas que reciben copia (informados)"
        desc="Comerciales, logística, jefes de inventario/almacén, analistas… Reciben por correo qué productos y cantidades aprobadas se van a despachar a cada bodega. No necesitan usuario del aplicativo."
      >
        <Ayuda titulo="¿Cómo funciona?">
          <p>
            Agrega a cada persona con su correo y elige de qué envíos recibe copia: <b>todas</b> las bodegas,
            solo <b>Equitel</b>, solo <b>OL&amp;T</b>, o <b>una bodega</b> en particular. Cuando un envío se aprueba,
            a esas personas les llega un correo con <b>SKU, descripción y cantidad</b> y a qué bodega se despacha.
            Puedes agregar, cambiar el correo o eliminar personas cuando quieras.
          </p>
        </Ayuda>
        <div className="mt-4">
          <ContactosInfoManager
            contactos={contactos}
            bodegas={bodegas.map((b) => ({ id: b.id, nombre: b.nombre }))}
          />
        </div>
      </SectionCard>
    </div>
  );
}
