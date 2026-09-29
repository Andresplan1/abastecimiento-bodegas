// Genera un documento imprimible / descargable como PDF con el resumen del envío,
// en un formato limpio inspirado en el traslado de Prolub. Abre una ventana nueva
// con el documento listo para "Imprimir" o "Guardar como PDF".

export interface LineaResumen {
  articulo: string;
  descripcion: string | null;
  cantidad: number;
  kg: number;
}

export interface ResumenEnvio {
  bodega: string;
  periodo: string; // 'YYYY-MM' o 'YYYY-MM-DD'
  lineas: LineaResumen[];
  trn?: string | null;
}

const nf = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string)
  );
}

export function imprimirResumenEnvio(r: ResumenEnvio) {
  const fecha = new Date().toLocaleDateString("es-CO", { year: "numeric", month: "2-digit", day: "2-digit" });
  const periodo = r.periodo.slice(0, 7);

  let totalUnid = 0;
  let totalKg = 0;
  const filas = r.lineas
    .filter((l) => Number(l.cantidad) > 0)
    .map((l) => {
      totalUnid += Number(l.cantidad) || 0;
      totalKg += Number(l.kg) || 0;
      return `<tr>
        <td class="sku">${esc(l.articulo)}</td>
        <td>${esc(l.descripcion ?? "")}</td>
        <td class="n">${nf.format(Number(l.cantidad) || 0)}</td>
        <td class="n">${nf1.format(Number(l.kg) || 0)}</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8" />
<title>Resumen de envío · ${esc(r.bodega)} · ${esc(periodo)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
  body { color:#111; font-size:12px; margin:0; }
  .head { display:flex; justify-content:space-between; align-items:flex-start; gap:16px;
          border-bottom:3px solid #3B2860; padding-bottom:10px; }
  .company h1 { font-size:16px; margin:0 0 2px; color:#3B2860; }
  .company p { margin:1px 0; font-size:10px; color:#333; }
  .box { border:1px solid #111; min-width:220px; }
  .box .r { padding:4px 9px; border-bottom:1px solid #111; font-size:10.5px; }
  .box .r:last-child { border-bottom:0; }
  .box .t { font-weight:bold; background:#3B2860; color:#fff; text-align:center; letter-spacing:.5px; }
  h2.title { text-align:center; margin:16px 0 6px; font-size:15px; letter-spacing:1px; color:#111; }
  .tag { display:inline-block; border:1px solid #3B2860; color:#3B2860; padding:2px 10px;
         font-weight:bold; font-size:10px; border-radius:4px; }
  table { width:100%; border-collapse:collapse; font-size:11px; margin-top:6px; }
  th, td { border:1px solid #bbb; padding:6px 8px; vertical-align:top; }
  th { background:#3B2860; color:#fff; text-align:left; }
  th.n, td.n { text-align:right; white-space:nowrap; }
  td.sku { font-family:"Courier New", monospace; white-space:nowrap; }
  tbody tr:nth-child(even) { background:#f5f3f9; }
  tfoot td { font-weight:bold; background:#efeaf7; font-size:12px; }
  .note { margin-top:18px; font-size:10px; color:#666; border-top:1px solid #ddd; padding-top:8px; }
  @media print { .noprint { display:none; } }
</style></head>
<body>
  <div class="head">
    <div class="company">
      <h1>PRODUCTORES DE LUBRICANTES S.A.</h1>
      <p>NIT: 900.044.844-3</p>
      <p>Ibagué - Parque Logístico Nal. del Tolima Km 10 Vía Ibagué - Gualanday</p>
      <p>PBX: +(57-8) 277 0323</p>
    </div>
    <div class="box">
      <div class="r t">RESUMEN DE ENVÍO</div>
      <div class="r">Bodega: <b>${esc(r.bodega)}</b></div>
      <div class="r">Periodo: <b>${esc(periodo)}</b></div>
      <div class="r">Fecha: <b>${esc(fecha)}</b></div>
      ${r.trn ? `<div class="r">TRN: <b>${esc(r.trn)}</b></div>` : ""}
    </div>
  </div>

  <h2 class="title">PRODUCTOS A ENVIAR</h2>
  <div style="text-align:center;margin-bottom:8px"><span class="tag">DOCUMENTO INFORMATIVO</span></div>

  <table>
    <thead>
      <tr>
        <th>SKU</th>
        <th>Descripción del producto</th>
        <th class="n">Cantidad a enviar</th>
        <th class="n">Kilos</th>
      </tr>
    </thead>
    <tbody>${filas || `<tr><td colspan="4" style="text-align:center;color:#777">Sin productos con cantidad.</td></tr>`}</tbody>
    <tfoot>
      <tr>
        <td colspan="2">TOTAL (${r.lineas.filter((l) => Number(l.cantidad) > 0).length} productos)</td>
        <td class="n">${nf.format(totalUnid)}</td>
        <td class="n">${nf1.format(totalKg)} kg</td>
      </tr>
    </tfoot>
  </table>

  <p class="note">Documento informativo generado desde el aplicativo de Abastecimiento de Bodegas Externas de Prolub.
     No reemplaza el traslado oficial (TRN).</p>

  <script>window.onload=function(){setTimeout(function(){window.print();},250);}</script>
</body></html>`;

  const w = window.open("", "_blank", "width=900,height=760");
  if (!w) {
    alert("Para descargar el PDF, permite las ventanas emergentes de este sitio e inténtalo de nuevo.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}
