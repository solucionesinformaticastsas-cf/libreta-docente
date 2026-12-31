// Cuenta y sincronización con Supabase. La clave de acá es pública: lo que protege los datos
// son los permisos de database/supabase/01_tablas_y_permisos.sql.
(function (g) {
  const BASE = 'https://blcogyffioncjomvkwsz.supabase.co', LLAVE = 'sb_publishable_ft8dJ4alLZCbpj9VCZV7Rw_MhuCXsx4';
  const SESION = 'libreta-nube-sesion';
  // Primero las tablas de las que dependen las demás.
  const TABLAS = {
    institucion: 'cue nombre tipo nivel calle numero localidad max_inasistencias nota_aprobacion participacion_cuenta',
    docente: 'dni nombre apellido',
    ciclo_lectivo: 'institucion_id anio fecha_inicio fecha_fin',
    periodo: 'ciclo_lectivo_id nombre orden fecha_inicio fecha_fin',
    curso: 'institucion_id anio_curso division turno',
    materia: 'institucion_id nombre',
    asignacion: 'docente_id materia_id curso_id ciclo_lectivo_id max_inasistencias',
    alumno: 'dni nombre apellido fecha_nacimiento',
    matricula: 'alumno_id curso_id ciclo_lectivo_id situacion',
    clase: 'asignacion_id fecha tema caracter',
    asistencia: 'clase_id matricula_id estado valor_falta participacion',
    unidad: 'asignacion_id orden titulo descripcion',
    contenido: 'unidad_id orden titulo descripcion',
    actividad: 'asignacion_id periodo_id unidad_id tipo titulo fecha obligatoria observaciones',
    calificacion: 'actividad_id matricula_id nota fecha_entrega observaciones',
    archivo: 'contenido_id actividad_id nombre_original tipo_mime ruta tamano_bytes'
  };
  for (const t in TABLAS) TABLAS[t] = ['id', ...TABLAS[t].split(' '), 'updated_at', 'deleted_at'];

  class Falla extends Error { constructor(tipo, detalle) { super(detalle || tipo); this.tipo = tipo; } } // red, sesion, clave, espera, correo, servidor
  const sesion = () => { try { return JSON.parse(localStorage.getItem(SESION)); } catch { return null; } };
  const anotar = d => {
    const s = { a: d.access_token, r: d.refresh_token, v: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user.id, correo: d.user.email };
    localStorage.setItem(SESION, JSON.stringify(s)); return s;
  };
  const uno = (nombre, f) => navigator.locks ? navigator.locks.request(nombre, f) : f(); // una sola pestaña a la vez

  async function pedir(ruta, { metodo = 'GET', cuerpo, token, cabeceras = {}, espera = 25000, crudo } = {}) {
    let r;
    const h = { apikey: LLAVE, ...cabeceras };
    if (token) h.Authorization = 'Bearer ' + token;
    if (cuerpo && !(cuerpo instanceof Blob)) { h['Content-Type'] = 'application/json'; cuerpo = JSON.stringify(cuerpo); }
    const c = new AbortController(), t = setTimeout(() => c.abort(), espera);
    try {
      r = await fetch(BASE + ruta, { method: metodo, headers: h, body: cuerpo, signal: c.signal, cache: 'no-store' });
      if (r.ok) return crudo ? await r.blob() : JSON.parse(await r.text() || 'null');
    } catch (e) { throw new Falla('red', e.message); } finally { clearTimeout(t); }
    const d = await r.json().catch(() => ({}));
    const e = new Falla(r.status === 429 ? 'espera' : r.status >= 500 ? 'red' : 'servidor', d.msg || d.message || d.error_description || d.error || String(r.status));
    e.codigo = d.error_code || d.code || d.error; e.estado = r.status;
    throw e;
  }
  async function token(renovar) {
    const s = sesion();
    if (!s) throw new Falla('sesion');
    if (!renovar && s.v - Date.now() > 60000) return s.a;
    return uno('libreta-sesion', async () => {
      const n = sesion();
      if (!n) throw new Falla('sesion');
      if (n.a !== s.a) return n.a; // otra pestaña ya la renovó
      try { return anotar(await pedir('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', cuerpo: { refresh_token: n.r } })).a; }
      catch (e) { throw e.tipo === 'servidor' ? new Falla('sesion', e.message) : e; }
    });
  }
  async function conCuenta(ruta, o = {}) {
    try { return await pedir(ruta, { ...o, token: await token() }); }
    catch (e) { if (e.estado !== 401) throw e; return pedir(ruta, { ...o, token: await token(true) }); }
  }

  // ---------- Cuenta ----------
  async function entrar(correo, clave) {
    try { return anotar(await pedir('/auth/v1/token?grant_type=password', { metodo: 'POST', cuerpo: { email: correo, password: clave } })); }
    catch (e) { throw e.codigo === 'invalid_credentials' || e.codigo === 'invalid_grant' ? new Falla('clave') : e.codigo === 'email_not_confirmed' ? new Falla('correo') : e; }
  }
  const recuperar = correo => pedir('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { metodo: 'POST', cuerpo: { email: correo } });
  const ponerClave = clave => conCuenta('/auth/v1/user', { metodo: 'PUT', cuerpo: { password: clave } });
  // Pide la actual para que nadie la cambie desde un dispositivo que quedó abierto.
  async function cambiarClave(actual, nueva) { await entrar(sesion().correo, actual); await ponerClave(nueva); }
  async function salir() {
    const s = sesion(); localStorage.removeItem(SESION);
    if (s) await pedir('/auth/v1/logout?scope=local', { metodo: 'POST', token: s.a, espera: 5000 }).catch(() => {});
  }
  // Al llegar desde el correo de invitación o de contraseña olvidada, los datos vienen en la dirección.
  async function llegada() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('access_token') && !p.has('error_code')) return null;
    history.replaceState(null, '', location.pathname);
    if (p.has('error_code')) return { error: true };
    try {
      const user = await pedir('/auth/v1/user', { token: p.get('access_token') });
      anotar({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: Number(p.get('expires_in')), user });
      return { tipo: p.get('type') };
    } catch { return { error: true }; }
  }

  // ---------- Sincronización ----------
  // Una fila con _p tiene cambios que todavía no subieron.
  const iso = x => x ? new Date(x).toISOString() : null;
  const pendientes = db => Object.keys(TABLAS).reduce((n, t) => n + db[t].filter(f => f._p).length, 0);

  // Trae lo nuevo de cada tabla. No toca nada hasta tener todo, para no mostrar datos a medias.
  async function traer(desde) {
    const hasta = { ...desde }, filas = {};
    await Promise.all(Object.keys(TABLAS).map(async t => {
      filas[t] = [];
      for (;;) {
        const r = await conCuenta(`/rest/v1/${t}?select=${TABLAS[t]},version&version=gt.${hasta[t] || 0}&order=version&limit=1000`);
        if (!r.length) break;
        filas[t].push(...r); hasta[t] = r.at(-1).version;
      }
    }));
    return { filas, hasta };
  }
  // Devuelve si cambió algo. Modifica cada fila en su lugar, por si hay un formulario usándola.
  function aplicar(db, filas) {
    let cambio = false;
    for (const t in TABLAS) {
      const mias = new Map(db[t].map(f => [f.id, f]));
      for (const { version, ...f } of filas[t]) {
        f.updated_at = iso(f.updated_at); f.deleted_at = iso(f.deleted_at);
        const m = mias.get(f.id);
        if (!m) { db[t].push(f); mias.set(f.id, f); cambio = true; continue; }
        if (m._p && m.updated_at > f.updated_at) continue; // lo mío es más nuevo y todavía no subió
        if (Object.keys(f).some(k => k !== 'updated_at' && (m[k] ?? null) !== f[k])) cambio = true;
        Object.assign(m, f); delete m._p;
      }
    }
    return cambio;
  }
  // leer() devuelve siempre los datos actuales: pueden cambiar mientras se espera al servidor.
  async function subir(leer, alSubir) {
    const uid = sesion()?.uid;
    for (const t in TABLAS) {
      for (;;) {
        const lote = leer()[t].filter(f => f._p).slice(0, 500);
        if (!lote.length) break;
        if (t === 'archivo') for (const f of lote) if (!f.deleted_at) await subirArchivo(f, uid);
        const marcas = new Map(lote.map(f => [f.id, f.updated_at]));
        await conCuenta(`/rest/v1/${t}?on_conflict=dueno,id&columns=${TABLAS[t]}`, { metodo: 'POST', cabeceras: { Prefer: 'resolution=merge-duplicates,return=minimal' }, cuerpo: lote.map(f => Object.fromEntries(TABLAS[t].map(c => [c, f[c] ?? null]))) });
        for (const f of leer()[t]) if (f._p && marcas.get(f.id) === f.updated_at) delete f._p; // si cambió mientras subía, queda pendiente
        alSubir();
      }
    }
  }
  async function subirArchivo(f, uid) {
    const b = await Archivos.leer(f.id);
    if (!b) return; // lo adjuntó otro dispositivo
    f.ruta = `${uid}/${f.id}`;
    try { await conCuenta(`/storage/v1/object/materiales/${f.ruta}`, { metodo: 'POST', cuerpo: b, cabeceras: { 'Content-Type': f.tipo_mime }, espera: 120000 }); }
    catch (e) { if (!/exist|duplicate/i.test(`${e.message} ${e.codigo}`)) throw e; }
  }
  const bajarArchivo = f => conCuenta(`/storage/v1/object/authenticated/materiales/${f.ruta}`, { crudo: true, espera: 120000 });
  const borrarArchivo = f => conCuenta('/storage/v1/object/materiales', { metodo: 'DELETE', cuerpo: { prefixes: [f.ruta] } });

  g.Nube = { TABLAS, sesion, entrar, recuperar, ponerClave, cambiarClave, salir, llegada, traer, aplicar, subir, pendientes, bajarArchivo, borrarArchivo, uno };
})(window);
