// Cálculos de la libreta. Siguen las mismas reglas que las vistas SQL (database/sqlite/02_views.sql).
(function (g) {
  const vivo = x => !x.deleted_at;
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const prom = a => a.length ? r2(a.reduce((s, x) => s + x, 0) / a.length) : null;
  const VALOR_FALTA = { presente: 0, tarde: 0.5, ausente: 1, justificada: 0 };

  const periodosDe = (db, cicloId) => db.periodo.filter(p => vivo(p) && p.ciclo_lectivo_id === cicloId).sort((a, b) => a.orden - b.orden);
  // Período de una fecha. Las del receso van al que sigue.
  const periodoDe = (ps, f) => (ps.find(p => f <= p.fecha_fin) || ps.at(-1))?.id;

  function resumen(db, asigId) {
    const asig = db.asignacion.find(a => a.id === asigId);
    const curso = db.curso.find(c => c.id === asig.curso_id);
    const inst = db.institucion.find(i => i.id === curso.institucion_id);
    const limite = asig.max_inasistencias ?? inst.max_inasistencias;
    const ps = periodosDe(db, asig.ciclo_lectivo_id);
    const clases = new Map(db.clase.filter(c => vivo(c) && c.asignacion_id === asigId).map(c => [c.id, periodoDe(ps, c.fecha)]));
    const acts = new Map(db.actividad.filter(a => vivo(a) && a.asignacion_id === asigId).map(a => [a.id, a]));
    const faltas = {}, porPeriodo = {}, puntos = {}, notas = {}, intens = {};
    for (const s of db.asistencia) {
      if (!vivo(s) || !clases.has(s.clase_id)) continue;
      const m = s.matricula_id, p = clases.get(s.clase_id);
      faltas[m] = (faltas[m] || 0) + s.valor_falta;
      (porPeriodo[m] ||= {})[p] = (porPeriodo[m][p] || 0) + s.valor_falta;
      // Si faltó, el puntaje no se tiene en cuenta.
      if (typeof s.participacion === 'number' && (s.estado === 'presente' || s.estado === 'tarde')) ((puntos[m] ||= {})[p] ||= []).push(s.participacion);
    }
    for (const k of db.calificacion) {
      const a = acts.get(k.actividad_id);
      if (!a || !vivo(k) || k.nota == null) continue;
      if (a.tipo === 'intensificacion') { if (k.nota >= inst.nota_aprobacion) (intens[k.matricula_id] ||= new Set()).add(a.periodo_id); continue; }
      ((notas[k.matricula_id] ||= {})[a.periodo_id] ||= []).push(k.nota);
    }
    return db.matricula
      .filter(m => vivo(m) && m.curso_id === asig.curso_id && m.ciclo_lectivo_id === asig.ciclo_lectivo_id)
      .map(m => ({ m, al: db.alumno.find(a => a.id === m.alumno_id) }))
      .filter(x => x.al && vivo(x.al))
      .map(({ m, al }) => {
        const periodos = {}, participaciones = {}, pts = puntos[m.id] || {};
        for (const [p, ns] of Object.entries(pts)) participaciones[p] = prom(ns);
        // Si la escuela lo eligió, la participación del período suma como una nota más.
        for (const [p, ns] of Object.entries(notas[m.id] || {})) periodos[p] = prom(inst.participacion_cuenta && participaciones[p] != null ? [...ns, participaciones[p]] : ns);
        const promedio = prom(Object.values(periodos));
        const inasistencias = faltas[m.id] || 0;
        // Intensifica hasta aprobar la intensificación de cada período desaprobado. El promedio no cambia.
        const bajo = promedio != null && promedio < inst.nota_aprobacion;
        const debe = bajo && Object.entries(periodos).some(([p, n]) => n < inst.nota_aprobacion && !intens[m.id]?.has(p));
        const condicion = inasistencias > limite ? 'libre'
          : debe ? 'intensifica' : 'regular';
        return { id: m.id, alumno: al, situacion: m.situacion, periodos, notas: notas[m.id] || {}, participaciones, participacion: prom(Object.values(pts).flat()), faltas: porPeriodo[m.id] || {}, promedio, inasistencias, limite, condicion, aprobo: bajo && !debe };
      })
      .sort((a, b) => (a.alumno.apellido + ' ' + a.alumno.nombre).localeCompare(b.alumno.apellido + ' ' + b.alumno.nombre, 'es'));
  }

  // Devuelve null si está vacía, un número si es válida o undefined si no lo es.
  function leerNota(t) {
    t = t.trim().replace(',', '.');
    if (t === '') return null;
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return undefined;
    const n = Number(t);
    return n <= 10 ? n : undefined;
  }
  g.Calculos = { periodosDe, periodoDe, vivo, prom, resumen, leerNota, VALOR_FALTA };
})(typeof window === 'undefined' ? globalThis : window);
