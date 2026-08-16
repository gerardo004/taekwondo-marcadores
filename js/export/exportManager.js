// js/export/exportManager.js
// -----------------------------------------------------------------------
// Exportación de resultados (sección 28).
//
//  - JSON y CSV: generación y descarga directa, sin dependencias.
//  - PDF: los navegadores no exponen una API nativa para "generar un PDF
//    binario desde JS" sin usar una librería de terceros. En vez de
//    inventar una API inexistente, se genera un reporte HTML imprimible
//    y se invoca `window.print()`, donde el usuario elige el destino
//    "Guardar como PDF" (disponible en todos los navegadores modernos).
//    Si se desea un PDF generado 100% en el cliente sin diálogo de
//    impresión, se puede integrar una librería real como jsPDF o
//    pdf-lib; no se incluye aquí para no depender de una CDN externa
//    dentro de una app pensada para funcionar offline en un torneo.
// -----------------------------------------------------------------------

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildResultPayload({ config, matchResult, history }) {
  return {
    fecha: new Date().toISOString(),
    reglamento: config.ruleProfile,
    competidores: config.competitors,
    resultado: matchResult,
    historial: history.getAll(),
  };
}

export function exportJSON(payload) {
  const filename = `combate_${Date.now()}.json`;
  downloadBlob(JSON.stringify(payload, null, 2), filename, 'application/json');
}

export function exportCSV(history) {
  const filename = `historial_${Date.now()}.csv`;
  downloadBlob(history.toCSV(), filename, 'text/csv');
}

export function exportPDF(payload) {
  const win = window.open('', '_blank');
  if (!win) {
    alert('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para exportar a PDF.');
    return;
  }
  const { competidores, resultado, historial, fecha, reglamento } = payload;
  const rows = historial
    .map(
      (h) => `<tr><td>${new Date(h.timestamp).toLocaleTimeString()}</td><td>${h.round ?? ''}</td><td>${h.judge ?? ''}</td><td>${h.competitor ?? ''}</td><td>${h.actionLabel ?? ''}</td><td>${h.pointsDelta ?? 0}</td></tr>`
    )
    .join('');
  win.document.write(`
    <html><head><title>Resultado de combate</title>
    <style>
      body{font-family:Arial,sans-serif;padding:24px;color:#111}
      h1{margin-bottom:0}
      table{width:100%;border-collapse:collapse;margin-top:16px}
      td,th{border:1px solid #ccc;padding:6px 8px;font-size:12px;text-align:left}
      .score{font-size:28px;font-weight:bold}
      .blue{color:#1155cc}.red{color:#cc1111}
    </style>
    </head><body>
      <h1>Resultado de Combate — Taekwondo WT</h1>
      <p>Fecha: ${new Date(fecha).toLocaleString()} — Reglamento: ${reglamento}</p>
      <p class="score blue">AZUL: ${competidores.azul.nombre || 'Azul'} — ${resultado.azul.roundsWon} rounds — ${resultado.azul.score} pts</p>
      <p class="score red">ROJO: ${competidores.rojo.nombre || 'Rojo'} — ${resultado.rojo.roundsWon} rounds — ${resultado.rojo.score} pts</p>
      <p><strong>Ganador: ${resultado.winner ? resultado.winner.toUpperCase() : 'N/D'}</strong></p>
      <h3>Historial de acciones</h3>
      <table>
        <thead><tr><th>Hora</th><th>Round</th><th>Juez</th><th>Competidor</th><th>Acción</th><th>Puntos</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <script>window.onload = () => window.print();</script>
    </body></html>
  `);
  win.document.close();
}
