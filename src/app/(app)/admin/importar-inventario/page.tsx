import { requireRole } from "@/lib/auth";
import { SectionCard, Ayuda } from "@/components/ui";
import ImportarInventarioHist from "@/components/ImportarInventarioHist";

export const dynamic = "force-dynamic";

export default async function ImportarInventarioPage() {
  await requireRole(["admin", "logistica", "planeacion"]);
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Importar histórico de inventario</h1>
        <p className="text-gray-600 mt-1">
          Carga todas las fotos diarias de inventario de la carpeta de Drive, cada una con su fecha. Sirve para que los
          motivos de despacho desde Ibagué comparen contra el stock que había ese día.
        </p>
      </div>

      <Ayuda titulo="Cómo funciona">
        Presiona el botón y deja la ventana abierta: el histórico se carga por lotes y la barra muestra el avance.
        Puede tardar varios minutos porque son muchos archivos. Al final revisa que la <b>fecha asignada</b> a cada
        archivo sea correcta; si alguna dice “por fecha de archivo”, es que no se encontró la fecha en el nombre.
      </Ayuda>

      <SectionCard titulo="Carga del histórico">
        <ImportarInventarioHist />
      </SectionCard>
    </div>
  );
}
