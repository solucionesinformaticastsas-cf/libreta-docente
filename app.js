'use strict';
{
const { vivo, prom, resumen, leerNota, VALOR_FALTA } = Calculos;
// Solo para probar la página: no es seguridad real. La reemplaza el ingreso del servidor.
const PRUEBA = { correo: 'docente@ejemplo.test', clave: 'demo-2026' };
const CLAVE = 'libreta-docente-v1';
const APP = window.LibretaAndroid; // solo existe dentro de la app de Android
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const INSTALADA = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const AQUI = APP ? 'este celular' : INSTALADA ? 'este dispositivo' : 'este navegador';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dlg = $('#dialogo'), aviso = $('#aviso');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => x == null ? '–' : String(x).replace('.', ',');
const fecha = (f, largo) => new Date(f + 'T12:00').toLocaleDateString('es-AR', largo ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
const hoy = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const TIPOS = { tp: 'Trabajo práctico', evaluacion: 'Evaluación', intensificacion: 'Intensificación' };
const MARCAS = { presente: ['P', 'Presente'], tarde: ['T', 'Tarde'], ausente: ['A', 'Ausente'], justificada: ['J', 'Justificada'] };
const COND = { regular: 'Regular', intensifica: 'Intensifica', libre: 'Libre' };
const SITUACION = { activa: 'Cursando', pase: 'Pase', abandono: 'Abandonó', egresado: 'Egresó' };
const TURNOS = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' };

// ---------- Datos ----------
let db, asigId, claseId, actId, busca = '', filtro = '';
const ejemplo = () => JSON.parse(JSON.stringify(DATOS_EJEMPLO));
const completar = d => { if (d && typeof d === 'object') d.archivo ||= []; return d; }; // copias de antes de que hubiera archivos
const valida = d => d && typeof d === 'object' && Object.keys(DATOS_EJEMPLO).every(t => Array.isArray(d[t]) && d[t].every(f => f && typeof f.id === 'string')) && d.asignacion.some(vivo);
function cargar() {
  try { const d = completar(JSON.parse(localStorage.getItem(CLAVE))); db = valida(d) ? d : ejemplo(); } catch { db = ejemplo(); }
  elegirCurso(asigId || localStorage.getItem(CLAVE + '-curso'));
}
function elegirCurso(id) {
  asigId = db.asignacion.some(a => a.id === id && vivo(a)) ? id : db.asignacion.find(vivo).id;
  claseId = actId = null;
}
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(db)); return true; }
  catch { avisar('No se pudo guardar en este dispositivo. Descargá una copia desde Datos.'); return false; }
}
const toca = x => (x.updated_at = new Date().toISOString(), x);
const nuevo = (t, x) => (db[t].push(toca({ id: uuid(), ...x, deleted_at: null })), db[t].at(-1));
const de = (t, id) => db[t].find(x => x.id === id);
const asig = () => de('asignacion', asigId);
const ciclo = () => de('ciclo_lectivo', asig().ciclo_lectivo_id);
const escuela = () => de('institucion', de('curso', asig().curso_id).institucion_id);
const nombreCurso = a => { const c = de('curso', a.curso_id); return `${c.anio_curso} ${c.division}, ${de('materia', a.materia_id).nombre}`; };
const clases = () => db.clase.filter(c => vivo(c) && c.asignacion_id === asigId).sort((a, b) => b.fecha.localeCompare(a.fecha));
const acts = () => db.actividad.filter(a => vivo(a) && a.asignacion_id === asigId).sort((a, b) => b.fecha.localeCompare(a.fecha));
const periodos = () => db.periodo.filter(p => vivo(p) && p.ciclo_lectivo_id === ciclo().id).sort((a, b) => a.orden - b.orden);
const unidades = () => db.unidad.filter(u => vivo(u) && u.asignacion_id === asigId).sort((a, b) => a.orden - b.orden);
const contenidos = u => db.contenido.filter(c => vivo(c) && c.unidad_id === u).sort((a, b) => a.orden - b.orden);
const nombreUnidad = u => `Unidad ${unidades().indexOf(u) + 1}: ${u.titulo}`;
const fechaInicial = () => { const h = hoy(), c = ciclo(); return h < c.fecha_inicio ? c.fecha_inicio : h > c.fecha_fin ? c.fecha_fin : h; };
const todos = () => resumen(db, asigId);
const activos = () => todos().filter(x => x.situacion === 'activa');
const nom = a => `${a.apellido}, ${a.nombre}`;

let reloj;
function avisar(texto, deshacer) {
  clearTimeout(reloj);
  aviso.innerHTML = `<p>${esc(texto)}</p>${deshacer ? '<button type="button">Deshacer</button>' : ''}`;
  aviso.classList.add('ver');
  if (deshacer) $('button', aviso).onclick = () => { aviso.classList.remove('ver'); deshacer(); };
  reloj = setTimeout(() => aviso.classList.remove('ver'), deshacer ? 9000 : 3500);
}

// ---------- Ingreso ----------
const OJO = tachado => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>${tachado ? '<path d="M4 4l16 16"/>' : ''}</svg>`;
function ingreso() {
  document.title = 'Ingresar | Libreta docente';
  app.innerHTML = `<div class="ingreso"><header><h1>Libreta docente</h1><p>La asistencia, las notas y la situación de cada alumno, en un solo lugar.</p></header>
  <form id="f-ingreso" novalidate><h2>Ingresá a tu libreta</h2>
    <label>Correo<input id="correo" type="email" autocomplete="username" autocapitalize="none"></label>
    <label for="clave">Contraseña<span class="clave"><input id="clave" type="password" autocomplete="current-password"><button type="button" class="ojo" id="ojo" aria-label="Mostrar contraseña" aria-pressed="false">${OJO(false)}</button></span></label>
    <p class="error" id="e-ingreso" role="alert"></p>
    <button class="primario">Ingresar</button>
    <div class="prueba"><p>Versión de prueba, con alumnos inventados. No pongas tu correo ni tu contraseña.</p><button type="button" class="enlace" id="usar-prueba">Completar con el usuario de prueba</button></div>
    ${IPHONE && !INSTALADA ? '<div class="prueba"><p><strong>Para tenerla como app en tu iPhone:</strong> en Safari, tocá Compartir y después "Agregar a inicio". Hacelo antes de cargar datos, porque la app no trae lo que cargues acá.</p></div>' : ''}
  </form></div>`;
  $('#ojo').onclick = () => {
    const c = $('#clave'), ver = c.type === 'password';
    c.type = ver ? 'text' : 'password';
    $('#ojo').innerHTML = OJO(ver);
    $('#ojo').setAttribute('aria-pressed', ver);
    $('#ojo').setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña');
  };
  $('#usar-prueba').onclick = () => { $('#correo').value = PRUEBA.correo; $('#clave').value = PRUEBA.clave; $('#e-ingreso').textContent = ''; $('#f-ingreso .primario').focus(); };
  $('#f-ingreso').onsubmit = e => {
    e.preventDefault();
    const c = $('#correo').value.trim().toLowerCase(), k = $('#clave').value;
    const falta = !c ? ['Escribí tu correo.', '#correo'] : !k ? ['Escribí tu contraseña.', '#clave'] : c !== PRUEBA.correo || k !== PRUEBA.clave ? ['El correo o la contraseña no coinciden.', '#clave'] : null;
    if (falta) { $('#e-ingreso').textContent = falta[0]; $(falta[1]).focus(); return; }
    sessionStorage.setItem(CLAVE, '1');
    if (INSTALADA) localStorage.setItem(CLAVE + '-sesion', '1'); // instalada, no pide entrar cada vez
    history.replaceState(null, '', '#inicio');
    dibujar();
  };
}

// ---------- Pantallas ----------
const estado = x => x.situacion !== 'activa' ? `<span class="estado fuera">${SITUACION[x.situacion]}</span>` : `<span class="estado ${x.condicion}">${COND[x.condicion]}</span>`;
const vacio = (t, p, accion, boton) => `<div class="vacio"><h2>${t}</h2><p>${p}</p>${boton ? `<button class="primario" data-a="${accion}">${boton}</button>` : ''}</div>`;
const sinAlumnos = () => vacio('Todavía no hay alumnos', 'Agregá a los alumnos del curso para empezar a usar la libreta.', 'alumno', 'Agregar alumno');
const cuentaClase = id => { const n = { presente: 0, tarde: 0, ausente: 0, justificada: 0 }; for (const s of db.asistencia) if (vivo(s) && s.clase_id === id) n[s.estado]++; return n; };

const peso = b => b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${num(Math.round(b / 104857.6) / 10)} MB`;
const materiales = (campo, id) => {
  const as = db.archivo.filter(a => vivo(a) && a[campo] === id);
  return (as.length ? `<ul class="materiales">${as.map(a => `<li><button class="enlace" data-a="abrir-archivo" data-id="${esc(a.id)}">${esc(a.nombre_original)}</button><span class="suave chico">${a.tipo_mime === 'application/pdf' ? 'PDF' : 'Word'}, ${peso(a.tamano_bytes)}</span><button class="enlace chico" data-a="quitar-archivo" data-id="${esc(a.id)}" aria-label="Quitar ${esc(a.nombre_original)}">Quitar</button></li>`).join('')}</ul>` : '')
    + `<button class="enlace chico" data-a="adjuntar" data-campo="${campo}" data-id="${esc(id)}">Adjuntar PDF o Word</button>`;
};

const VISTAS = {
  inicio() {
    const r = activos(), c = de('curso', asig().curso_id);
    const cuenta = k => r.filter(x => x.condicion === k).length;
    const cerca = r.filter(x => x.condicion !== 'regular' || x.inasistencias >= x.limite * .7)
      .sort((a, b) => (b.condicion === 'libre') - (a.condicion === 'libre') || b.inasistencias - a.inasistencias);
    const motivo = x => x.condicion === 'libre' ? `${num(x.inasistencias)} faltas, el límite es ${num(x.limite)}`
      : x.condicion === 'intensifica' ? `Promedio ${num(x.promedio)}` + (x.inasistencias >= x.limite * .7 ? ` y ${num(x.inasistencias)} faltas` : '')
      : x.inasistencias >= x.limite ? `Llegó al límite de ${num(x.limite)} faltas` : `Cerca del límite: ${num(x.inasistencias)} de ${num(x.limite)} faltas`;
    return ['Inicio', `<div class="titulo portada"><div><h1>${esc(nombreCurso(asig()))}</h1><p class="suave">${esc(escuela().nombre)}${c.turno ? ', turno ' + TURNOS[c.turno].toLowerCase() : ''}. Ciclo ${ciclo().anio}</p></div>
      ${r.length ? '<div class="acciones"><button class="primario" data-ir="asistencia">Tomar asistencia</button><button data-ir="notas">Cargar notas</button></div>' : ''}</div>
      ${!r.length ? sinAlumnos() : `<div class="cifras"><div><b>${r.length}</b>${r.length === 1 ? 'alumno' : 'alumnos'}</div><div><b>${num(prom(r.map(x => x.promedio).filter(x => x != null)))}</b>promedio del curso</div><div><b>${cuenta('intensifica')}</b>${cuenta('intensifica') === 1 ? 'intensifica' : 'intensifican'}</div><div><b>${cuenta('libre')}</b>${cuenta('libre') === 1 ? 'libre' : 'libres'}</div></div>
      <div class="dos"><section><h2>Alumnos para seguir de cerca</h2>${cerca.length ? `<ul class="lista">${cerca.map(x => `<li><div><a href="#alumnos/${esc(x.id)}">${esc(nom(x.alumno))}</a><div class="suave chico">${motivo(x)}</div></div>${estado(x)}</li>`).join('')}</ul>` : '<p class="suave">Nadie está libre, por intensificar ni cerca del límite de faltas.</p>'}</section>
      <section><h2>Últimas clases</h2>${clases().length ? `<ul class="lista">${clases().slice(0, 5).map(k => { const n = cuentaClase(k.id); return `<li><div><a href="#asistencia/${esc(k.id)}">${esc(k.tema || 'Clase sin tema')}</a><div class="suave chico">${fecha(k.fecha)}</div></div><span class="chico">${plural(n.ausente + n.justificada, 'ausente', 'ausentes')}</span></li>`; }).join('')}</ul>` : '<p class="suave">Todavía no cargaste ninguna clase.</p>'}</section></div>`}`];
  },

  asistencia(id) {
    const ks = clases(), r = activos();
    if (id && ks.some(k => k.id === id)) claseId = id;
    if (!ks.some(k => k.id === claseId)) claseId = ks[0]?.id;
    const cab = `<div class="titulo"><h1>Asistencia</h1>${r.length && ks.length ? '<div class="acciones"><button class="primario" data-a="clase">Nueva clase</button></div>' : ''}</div>`;
    if (!r.length) return ['Asistencia', cab + sinAlumnos()];
    if (!ks.length) return ['Asistencia', cab + vacio('Todavía no hay clases', 'Creá la primera clase y marcá quién vino.', 'clase', 'Nueva clase')];
    const marca = new Map(db.asistencia.filter(s => vivo(s) && s.clase_id === claseId).map(s => [s.matricula_id, s.estado]));
    return ['Asistencia', `${cab}<div class="barra"><label>Clase<select id="sel-clase">${ks.map(k => `<option value="${esc(k.id)}" ${k.id === claseId ? 'selected' : ''}>${fecha(k.fecha)}: ${esc(k.tema || 'sin tema')}</option>`).join('')}</select></label><div class="acciones"><button data-a="editar-clase">Editar<span class="largo-pc"> clase</span></button></div></div>
      <div class="resumen"><p id="cuenta" aria-live="polite"></p><button data-a="todos-presentes" id="b-todos">Marcar el resto presente</button></div>
      ${r.map(x => `<fieldset class="fila" data-m="${esc(x.id)}"><legend hidden>${esc(nom(x.alumno))}</legend><div class="nombre">${esc(nom(x.alumno))}<span class="faltas"></span></div><div class="marcas" role="radiogroup" aria-label="${esc(nom(x.alumno))}">${Object.entries(MARCAS).map(([k, [c, l]]) => `<label class="${k}"><input type="radio" name="m-${esc(x.id)}" value="${k}" aria-label="${l}" ${marca.get(x.id) === k ? 'checked' : ''}><span aria-hidden="true"><i class="largo">${l}</i><i class="corto">${c}</i></span></label>`).join('')}</div></fieldset>`).join('')}
      <p class="suave chico" style="margin-top:14px">Presente (P). Tarde (T) suma media falta. Ausente (A) suma una. Justificada (J) no suma. Se guarda solo.</p>`, cuentas];
  },

  notas(id) {
    const as = acts(), r = activos();
    if (id && as.some(a => a.id === id)) actId = id;
    if (!as.some(a => a.id === actId)) actId = as[0]?.id;
    const cab = `<div class="titulo"><h1>Notas</h1>${r.length && as.length ? '<div class="acciones"><button class="primario" data-a="actividad">Nueva actividad</button></div>' : ''}</div>`;
    if (!r.length) return ['Notas', cab + sinAlumnos()];
    if (!as.length) return ['Notas', cab + vacio('Todavía no hay actividades', 'Creá un trabajo práctico o una evaluación para cargar las notas.', 'actividad', 'Nueva actividad')];
    const a = de('actividad', actId), min = escuela().nota_aprobacion;
    const nota = new Map(db.calificacion.filter(k => vivo(k) && k.actividad_id === actId).map(k => [k.matricula_id, k.nota]));
    return ['Notas', `${cab}<div class="barra"><label>Actividad<select id="sel-act">${as.map(x => `<option value="${esc(x.id)}" ${x.id === actId ? 'selected' : ''}>${esc(x.titulo)}</option>`).join('')}</select></label><div class="acciones"><button data-a="editar-actividad">Editar<span class="largo-pc"> actividad</span></button></div></div>
      <div class="resumen"><p>${TIPOS[a.tipo]}, ${fecha(a.fecha)}. ${esc(de('periodo', a.periodo_id).nombre)}</p><p id="cuenta-notas" aria-live="polite"></p></div>
      ${r.map(x => { const n = nota.get(x.id); return `<div class="fila"><label for="n-${esc(x.id)}" class="nombre">${esc(nom(x.alumno))}</label><div class="nota-caja"><span class="error" id="en-${esc(x.id)}"></span><input class="nota ${n != null && n < min ? 'baja' : ''}" id="n-${esc(x.id)}" data-nota="${esc(x.id)}" inputmode="decimal" autocomplete="off" maxlength="5" aria-describedby="en-${esc(x.id)}" value="${n == null ? '' : num(n)}"></div></div>`; }).join('')}
      <p class="suave chico" style="margin-top:14px">Notas de 0 a 10, con coma si hace falta. En rojo, las menores a ${num(min)}. Dejá vacío si no entregó. ${a.tipo === 'intensificacion' ? 'Si aprueba la intensificación, deja de figurar como Intensifica. No cambia el promedio. Se guarda solo.' : 'Se guarda solo.'}</p>
      <section><h2>Consigna y materiales</h2>${materiales('actividad_id', actId)}</section>`, cuentaNotas];
  },

  alumnos(id) {
    const r = todos(), x = r.find(y => y.id === id);
    if (x) return ficha(x);
    if (!r.length) return ['Alumnos', `<div class="titulo"><h1>Alumnos</h1></div>${sinAlumnos()}`];
    return ['Alumnos', `<div class="titulo"><h1>Alumnos</h1><div class="acciones"><button class="primario" data-a="alumno">Agregar alumno</button></div></div>
      <div class="barra"><label>Buscar<input id="busca" type="search" placeholder="Nombre, apellido o DNI" value="${esc(busca)}"></label><label>Situación<select id="filtro"><option value="">Todas</option>${Object.entries(COND).map(([k, l]) => `<option value="${k}" ${filtro === k ? 'selected' : ''}>${l}</option>`).join('')}<option value="fuera" ${filtro === 'fuera' ? 'selected' : ''}>Ya no cursa</option></select></label></div><div id="tabla"></div>`, tabla];
  },

  unidades() {
    const us = unidades();
    return ['Unidades', `<div class="titulo"><h1>Unidades</h1>${us.length ? '<div class="acciones"><button class="primario" data-a="unidad">Nueva unidad</button></div>' : ''}</div>
      ${!us.length ? vacio('Todavía no hay unidades', 'Creá la primera unidad para ordenar los temas y los materiales.', 'unidad', 'Nueva unidad') : us.map(u => {
        const cs = contenidos(u.id), as = acts().filter(a => a.unidad_id === u.id).reverse();
        return `<section class="unidad"><div class="cabeza"><div><h2>${esc(nombreUnidad(u))}</h2>${u.descripcion ? `<p class="suave">${esc(u.descripcion)}</p>` : ''}</div><button data-a="unidad" data-id="${esc(u.id)}" aria-label="Editar ${esc(u.titulo)}">Editar</button></div>
        ${cs.length ? `<ol class="temas">${cs.map(c => `<li><div class="cabeza"><div><strong>${esc(c.titulo)}</strong>${c.descripcion ? `<p class="suave chico">${esc(c.descripcion)}</p>` : ''}</div><button class="enlace chico" data-a="tema" data-unidad="${esc(u.id)}" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.titulo)}">Editar</button></div>${materiales('contenido_id', c.id)}</li>`).join('')}</ol>` : '<p class="suave" style="padding-block:10px">Todavía no tiene temas.</p>'}
        <button data-a="tema" data-unidad="${esc(u.id)}">Agregar tema</button>
        ${as.length ? `<p class="actividades"><span class="suave">Actividades:</span> ${as.map(a => `<a href="#notas/${esc(a.id)}">${esc(a.titulo)}</a>`).join('')}</p>` : ''}</section>`;
      }).join('')}`];
  },

  datos() {
    const e = escuela();
    return ['Datos', `<div class="titulo"><h1>Datos</h1></div>
      <div class="dos"><div><section style="margin-top:0"><h2>Reglas de la escuela</h2><form id="f-reglas" class="ficha" novalidate><p class="suave">Se usan para calcular quién queda libre o intensifica en ${esc(e.nombre)}.</p><div class="par"><label>Límite de faltas<input id="r-limite" inputmode="decimal" value="${num(e.max_inasistencias)}"></label><label>Nota para aprobar<input id="r-nota" inputmode="decimal" value="${num(e.nota_aprobacion)}"></label></div><p class="error" role="alert"></p><div class="acciones"><button class="primario">Guardar reglas</button></div></form></section>
      <section><h2>Cursos</h2><p class="suave" style="margin-bottom:12px">Podés llevar varios cursos y cambiar de uno a otro desde el menú.</p><button data-a="curso">Agregar curso</button></section>
      <section><h2>Aspecto</h2><label class="ficha" style="gap:0">Modo<select id="sel-tema">${Object.entries({ auto: 'Automático, como el dispositivo', claro: 'Claro', oscuro: 'Oscuro' }).map(([k, l]) => `<option value="${k}" ${k === (localStorage.getItem('libreta-tema') || 'auto') ? 'selected' : ''}>${l}</option>`).join('')}</select></label></section></div>
      <div><section style="margin-top:0"><h2>Planilla del curso</h2><p class="suave" style="margin-bottom:12px">Faltas, promedios y situación de cada alumno, para abrir con Excel.</p><button data-a="planilla">Descargar planilla</button></section>
      <section><h2>Copia de seguridad</h2><p class="suave" style="margin-bottom:12px">${APP ? 'Versión de prueba: usá alumnos inventados. ' : ''}Todo se guarda solo en ${AQUI}. Descargá una copia para no perderlo. Incluye los archivos adjuntos.</p><div class="acciones"><button data-a="copia">Descargar copia</button><button data-a="restaurar">Recuperar una copia</button></div><input type="file" id="archivo" accept=".json,application/json" hidden></section>
      <section><h2>${APP ? 'Empezar de nuevo' : 'Sesión'}</h2><div class="acciones">${APP ? '' : '<button data-a="salir">Cerrar sesión</button>'}<button class="peligro" data-a="ejemplo">Volver a los datos de ejemplo</button></div></section></div></div>`];
  }
};

function tabla() {
  const limpio = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const q = limpio(busca.trim()).replace(',', '').split(/\s+/);
  const r = todos().filter(x => (!filtro || (filtro === 'fuera' ? x.situacion !== 'activa' : x.situacion === 'activa' && x.condicion === filtro)) && q.every(p => limpio(`${x.alumno.apellido} ${x.alumno.nombre} ${x.alumno.dni}`).includes(p)));
  $('#tabla').innerHTML = r.length ? `<table class="tabla-alumnos"><thead><tr><th>Alumno</th><th class="num">Faltas</th><th class="num">Promedio</th><th>Situación</th></tr></thead><tbody>${r.map(x => `<tr><td><a href="#alumnos/${esc(x.id)}">${esc(nom(x.alumno))}</a></td><td class="num" data-l="Faltas">${num(x.inasistencias)}</td><td class="num" data-l="Promedio">${num(x.promedio)}</td><td>${estado(x)}</td></tr>`).join('')}</tbody></table>` : '<p class="suave" role="status">No hay alumnos que coincidan con la búsqueda.</p>';
}

function ficha(x) {
  const n = new Map(db.calificacion.filter(k => vivo(k) && k.matricula_id === x.id).map(k => [k.actividad_id, k.nota]));
  const ks = new Map(clases().map(k => [k.id, k]));
  const faltas = db.asistencia.filter(s => vivo(s) && s.matricula_id === x.id && s.estado !== 'presente' && ks.has(s.clase_id)).map(s => ({ s, k: ks.get(s.clase_id) })).sort((a, b) => b.k.fecha.localeCompare(a.k.fecha));
  return [nom(x.alumno), `<p><a href="#alumnos" style="color:var(--acento);display:inline-block;padding-block:8px">Volver a alumnos</a></p>
    <div class="titulo"><div><h1>${esc(nom(x.alumno))}</h1><p class="suave">DNI ${esc(x.alumno.dni)}${x.alumno.fecha_nacimiento ? '. Nació el ' + fecha(x.alumno.fecha_nacimiento) : ''}</p></div><div class="acciones"><button data-a="editar-alumno" data-id="${esc(x.id)}">Editar datos</button></div></div>
    <div class="cifras"><div><b>${num(x.inasistencias)}</b>faltas de ${num(x.limite)}</div><div><b>${num(x.promedio)}</b>promedio final</div>${periodos().slice(0, 2).map(p => `<div><b>${num(x.periodos[p.id])}</b>${esc(p.nombre)}</div>`).join('')}</div>
    <p style="margin-top:16px">Situación: ${estado(x)}${x.aprobo && x.situacion === 'activa' ? ' <span class="suave">Aprobó la intensificación.</span>' : ''}</p>
    <div class="dos"><section><h2>Notas</h2>${acts().length ? `<ul class="lista">${acts().map(a => `<li><div><a href="#notas/${esc(a.id)}">${esc(a.titulo)}</a><div class="suave chico">${fecha(a.fecha)}</div></div><b>${num(n.get(a.id))}</b></li>`).join('')}</ul>` : '<p class="suave">Todavía no hay actividades.</p>'}</section>
    <section><h2>Faltas y llegadas tarde</h2>${faltas.length ? `<ul class="lista">${faltas.map(({ s, k }) => `<li><a href="#asistencia/${esc(k.id)}">${fecha(k.fecha)}</a><span>${MARCAS[s.estado][1]}</span></li>`).join('')}</ul>` : '<p class="suave">No tiene faltas.</p>'}</section></div>`];
}

function cuentas() {
  const r = activos(), filas = [...document.querySelectorAll('.fila[data-m]')];
  const n = { presente: 0, tarde: 0, ausente: 0, justificada: 0 }; let sin = 0;
  for (const f of filas) {
    const v = $('input:checked', f)?.value, x = r.find(y => y.id === f.dataset.m);
    v ? n[v]++ : sin++;
    $('.faltas', f).textContent = `${plural(num(x.inasistencias), 'falta', 'faltas')} de ${num(x.limite)}`.replace(/^1 faltas/, '1 falta');
  }
  $('#cuenta').textContent = [plural(n.presente, 'presente', 'presentes'), plural(n.ausente, 'ausente', 'ausentes'), n.tarde && `${n.tarde} tarde`, n.justificada && plural(n.justificada, 'justificada', 'justificadas'), sin && `${sin} sin marcar`].filter(Boolean).join(', ');
  $('#b-todos').hidden = !sin;
}
function marcar(m, v) {
  const s = db.asistencia.find(s => s.clase_id === claseId && s.matricula_id === m);
  if (s) Object.assign(toca(s), { estado: v, valor_falta: VALOR_FALTA[v], deleted_at: null });
  else nuevo('asistencia', { clase_id: claseId, matricula_id: m, estado: v, valor_falta: VALOR_FALTA[v], participacion: null });
}
function cuentaNotas() {
  const ids = new Set(activos().map(x => x.id));
  const ns = db.calificacion.filter(k => vivo(k) && k.actividad_id === actId && k.nota != null && ids.has(k.matricula_id)).map(k => k.nota);
  $('#cuenta-notas').textContent = `${ns.length} de ${ids.size} cargadas` + (ns.length ? `, promedio ${num(prom(ns))}` : '');
}
function ponerNota(inp) {
  const n = leerNota(inp.value), m = inp.dataset.nota, err = $('#en-' + CSS.escape(m));
  if (n === undefined) { inp.setAttribute('aria-invalid', 'true'); err.textContent = 'De 0 a 10'; return; }
  inp.removeAttribute('aria-invalid'); err.textContent = '';
  inp.value = n == null ? '' : num(n);
  inp.classList.toggle('baja', n != null && n < escuela().nota_aprobacion);
  const k = db.calificacion.find(k => k.actividad_id === actId && k.matricula_id === m);
  if (k ? vivo(k) && k.nota === n : n == null) return;
  if (k) Object.assign(toca(k), { nota: n, deleted_at: null });
  else nuevo('calificacion', { actividad_id: actId, matricula_id: m, nota: n, fecha_entrega: null, observaciones: null });
  guardar(); cuentaNotas();
}

// ---------- Formularios ----------
const campo = (id, l, v = '', extra = '') => `<label>${l}<input id="${id}" value="${esc(v)}" ${extra}></label>`;
const opciones = (id, l, o, v) => `<label>${l}<select id="${id}">${Object.entries(o).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const v = id => $('#' + id, dlg).value.trim();
// alGuardar devuelve [mensaje, id del campo] si hay un error, o nada si salió bien.
function abrir(titulo, cuerpo, alGuardar, { boton = 'Guardar', borrar, rojo } = {}) {
  dlg.innerHTML = `<form novalidate><h2 id="dlg-titulo">${esc(titulo)}</h2>${cuerpo}<p class="error" role="alert"></p><div class="acciones">${borrar ? '<button type="button" class="peligro" data-borrar style="margin-right:auto">Borrar</button>' : ''}<button type="button" data-cerrar>Cancelar</button><button class="${rojo ? 'peligro' : 'primario'}">${boton}</button></div></form>`;
  $('[data-cerrar]', dlg).onclick = () => dlg.close();
  if (borrar) $('[data-borrar]', dlg).onclick = () => { dlg.close(); borrar(); };
  $('form', dlg).onsubmit = e => {
    e.preventDefault();
    dlg.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
    const mal = alGuardar();
    if (mal) { $('.error', dlg).textContent = mal[0]; const c = $('#' + mal[1], dlg); c?.setAttribute('aria-invalid', 'true'); c?.focus(); }
    else dlg.close();
  };
  dlg.showModal();
}
const fueraDeCiclo = f => { const c = ciclo(); return !f ? 'Elegí la fecha.' : f < c.fecha_inicio || f > c.fecha_fin ? `La fecha tiene que estar entre el ${fecha(c.fecha_inicio)} y el ${fecha(c.fecha_fin)}.` : ''; };
function borrarCon(t, x, texto) {
  toca(x).deleted_at = new Date().toISOString(); guardar(); dibujar();
  avisar(texto, () => { toca(x).deleted_at = null; if (t === 'clase') claseId = x.id; if (t === 'actividad') actId = x.id; guardar(); dibujar(); });
}

function formClase(c) {
  abrir(c ? 'Editar clase' : 'Nueva clase', campo('c-fecha', 'Fecha', c?.fecha || fechaInicial(), `type="date" min="${ciclo().fecha_inicio}" max="${ciclo().fecha_fin}"`) + campo('c-tema', 'Tema', c?.tema || '', 'maxlength="150" placeholder="Por ejemplo: Ecuaciones"'), () => {
    const f = v('c-fecha'), mal = fueraDeCiclo(f);
    if (mal) return [mal, 'c-fecha'];
    if (clases().some(k => k.fecha === f && k.id !== c?.id)) return ['Ya hay una clase cargada en esa fecha.', 'c-fecha'];
    if (c) Object.assign(toca(c), { fecha: f, tema: v('c-tema') || null });
    else claseId = nuevo('clase', { asignacion_id: asigId, fecha: f, tema: v('c-tema') || null, caracter: 'mixta' }).id;
    guardar(); ir('asistencia'); avisar(c ? 'Clase actualizada.' : 'Clase creada. Marcá la asistencia.');
  }, { borrar: c && (() => borrarCon('clase', c, 'Clase borrada.')) });
}
function formActividad(a) {
  const ps = periodos(), f0 = a?.fecha || fechaInicial();
  const delDia = f => (ps.find(p => f <= p.fecha_fin) || ps.at(-1)).id;
  abrir(a ? 'Editar actividad' : 'Nueva actividad', opciones('a-tipo', 'Tipo', TIPOS, a?.tipo) + campo('a-titulo', 'Título', a?.titulo || '', 'maxlength="150" placeholder="Por ejemplo: TP 4, Geometría"') + campo('a-fecha', 'Fecha', f0, `type="date" min="${ciclo().fecha_inicio}" max="${ciclo().fecha_fin}"`) + opciones('a-periodo', 'Período', Object.fromEntries(ps.map(p => [p.id, p.nombre])), a?.periodo_id || delDia(f0)) + (unidades().length ? opciones('a-unidad', 'Unidad (opcional)', { '': 'Sin unidad', ...Object.fromEntries(unidades().map(u => [u.id, nombreUnidad(u)])) }, a?.unidad_id || '') : ''), () => {
    const mal = fueraDeCiclo(v('a-fecha'));
    if (!v('a-titulo')) return ['Escribí un título.', 'a-titulo'];
    if (mal) return [mal, 'a-fecha'];
    const x = { tipo: v('a-tipo'), titulo: v('a-titulo'), fecha: v('a-fecha'), periodo_id: v('a-periodo'), unidad_id: $('#a-unidad', dlg) ? v('a-unidad') || null : a?.unidad_id || null };
    if (a) Object.assign(toca(a), x);
    else actId = nuevo('actividad', { asignacion_id: asigId, obligatoria: 1, observaciones: null, ...x }).id;
    guardar(); ir('notas'); avisar(a ? 'Actividad actualizada.' : 'Actividad creada. Cargá las notas.');
  }, { borrar: a && (() => borrarCon('actividad', a, 'Actividad borrada, con sus notas.')) });
  if (!a) $('#a-fecha').onchange = e => { if (e.target.value) $('#a-periodo').value = delDia(e.target.value); };
}
// Pone x en la posición elegida y vuelve a numerar a los demás.
function ubicar(lista, x, pos) {
  const l = lista.filter(y => y !== x); l.splice(pos - 1, 0, x);
  l.forEach((y, i) => { if (y.orden !== i + 1) toca(y).orden = i + 1; });
}
const posicion = (n, actual) => n > 1 ? opciones('o-pos', 'Posición', Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i + 1}`, `${i + 1}`])), `${actual}`) : '';
const pos = n => $('#o-pos', dlg) ? Number(v('o-pos')) : n;
function formOrdenado(t, x, lista, padre, textos) {
  const n = lista.length + (x ? 0 : 1), actual = x ? lista.indexOf(x) + 1 : n;
  abrir(x ? textos.editar : textos.nuevo, campo('o-titulo', 'Título', x?.titulo || '', `maxlength="150" placeholder="${textos.ejemplo}"`) + campo('o-desc', 'Descripción (opcional)', x?.descripcion || '', 'maxlength="300"') + posicion(n, actual), () => {
    if (!v('o-titulo')) return ['Escribí un título.', 'o-titulo'];
    const d = { titulo: v('o-titulo'), descripcion: v('o-desc') || null }, p = pos(n), y = x ? Object.assign(toca(x), d) : nuevo(t, { ...padre, orden: n, ...d });
    ubicar(x ? lista : [...lista, y], y, p);
    guardar(); dibujar(); avisar(textos.listo);
  }, { borrar: x && (() => borrarCon(t, x, textos.borrado)) });
}
const formUnidad = id => formOrdenado('unidad', id && de('unidad', id), unidades(), { asignacion_id: asigId }, { nuevo: 'Nueva unidad', editar: 'Editar unidad', ejemplo: 'Por ejemplo: Geometría', listo: 'Unidad guardada.', borrado: 'Unidad borrada, con sus temas.' });
const formTema = (u, id) => formOrdenado('contenido', id && de('contenido', id), contenidos(u), { unidad_id: u }, { nuevo: 'Agregar tema', editar: 'Editar tema', ejemplo: 'Por ejemplo: Ángulos', listo: 'Tema guardado.', borrado: 'Tema borrado.' });

function formAlumno(id) {
  const m = id && de('matricula', id), a = m && de('alumno', m.alumno_id);
  abrir(a ? 'Editar datos' : 'Agregar alumno', `<div class="par">${campo('l-nombre', 'Nombre', a?.nombre, 'maxlength="100"')}${campo('l-apellido', 'Apellido', a?.apellido, 'maxlength="100"')}</div>` + campo('l-dni', 'DNI, sin puntos', a?.dni, 'inputmode="numeric" maxlength="10"') + campo('l-nac', 'Fecha de nacimiento (opcional)', a?.fecha_nacimiento || '', `type="date" max="${hoy()}"`) + (a ? opciones('l-sit', 'Situación en el curso', SITUACION, m.situacion) : '<p class="suave chico">Mientras sea una prueba, usá datos inventados.</p>'), () => {
    const dni = v('l-dni').replace(/[.\s]/g, '');
    if (!v('l-nombre')) return ['Escribí el nombre.', 'l-nombre'];
    if (!v('l-apellido')) return ['Escribí el apellido.', 'l-apellido'];
    if (!/^\d{7,8}$/.test(dni)) return ['El DNI tiene que tener 7 u 8 números.', 'l-dni'];
    if (v('l-nac') > hoy()) return ['La fecha de nacimiento no puede ser futura.', 'l-nac'];
    const x = { nombre: v('l-nombre'), apellido: v('l-apellido'), dni, fecha_nacimiento: v('l-nac') || null };
    const otro = db.alumno.find(y => y.dni === dni && y.id !== a?.id);
    if (otro) return [`Ese DNI ya es de ${nom(otro)}.`, 'l-dni'];
    if (a) { Object.assign(toca(a), x); toca(m).situacion = v('l-sit'); }
    else nuevo('matricula', { alumno_id: nuevo('alumno', x).id, curso_id: asig().curso_id, ciclo_lectivo_id: asig().ciclo_lectivo_id, situacion: 'activa' });
    guardar(); dibujar(); avisar(a ? 'Datos actualizados.' : 'Alumno agregado.');
  });
}
function formCurso() {
  abrir('Agregar curso', campo('k-esc', 'Escuela', escuela().nombre, 'list="escuelas" maxlength="150"') + `<datalist id="escuelas">${db.institucion.filter(vivo).map(i => `<option value="${esc(i.nombre)}">`).join('')}</datalist><div class="par">${campo('k-anio', 'Año', '', 'maxlength="20" placeholder="3°"')}${campo('k-div', 'División', '', 'maxlength="10" placeholder="B"')}</div>` + campo('k-mat', 'Materia', '', 'maxlength="100" placeholder="Matemática"') + opciones('k-turno', 'Turno', TURNOS), () => {
    for (const [i, t] of [['k-esc', 'Escribí el nombre de la escuela.'], ['k-anio', 'Escribí el año.'], ['k-div', 'Escribí la división.'], ['k-mat', 'Escribí la materia.']]) if (!v(i)) return [t, i];
    const igual = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;
    let anio = v('k-anio'); if (/^\d+$/.test(anio)) anio += '°';
    let i = db.institucion.find(x => vivo(x) && igual(x.nombre, v('k-esc')));
    let c = i && db.curso.find(x => x.institucion_id === i.id && igual(x.anio_curso, anio) && igual(x.division, v('k-div')));
    let m = i && db.materia.find(x => x.institucion_id === i.id && igual(x.nombre, v('k-mat')));
    let l = i && db.ciclo_lectivo.filter(x => x.institucion_id === i.id).sort((a, b) => b.anio - a.anio)[0];
    if (c && m && l && db.asignacion.some(x => vivo(x) && x.curso_id === c.id && x.materia_id === m.id && x.ciclo_lectivo_id === l.id)) return ['Ya tenés ese curso con esa materia.', 'k-mat'];
    i ||= nuevo('institucion', { cue: '', nombre: v('k-esc'), tipo: 'publica', nivel: 'secundario', calle: null, numero: null, localidad: null, max_inasistencias: 28, nota_aprobacion: 6 });
    c ||= nuevo('curso', { institucion_id: i.id, anio_curso: anio, division: v('k-div'), turno: v('k-turno') });
    m ||= nuevo('materia', { institucion_id: i.id, nombre: v('k-mat') });
    if (!l) {
      const y = new Date().getFullYear();
      l = nuevo('ciclo_lectivo', { institucion_id: i.id, anio: y, fecha_inicio: `${y}-03-01`, fecha_fin: `${y}-12-20` });
      nuevo('periodo', { ciclo_lectivo_id: l.id, nombre: '1.er cuatrimestre', orden: 1, fecha_inicio: `${y}-03-01`, fecha_fin: `${y}-07-17` });
      nuevo('periodo', { ciclo_lectivo_id: l.id, nombre: '2.º cuatrimestre', orden: 2, fecha_inicio: `${y}-07-18`, fecha_fin: `${y}-12-20` });
    }
    const a = nuevo('asignacion', { docente_id: db.docente[0].id, materia_id: m.id, curso_id: c.id, ciclo_lectivo_id: l.id, max_inasistencias: null });
    guardar(); cambiarCurso(a.id); ir('inicio'); avisar('Curso agregado.');
  });
}

// ---------- Archivos ----------
let entregando = false;
// En la app, el archivo pasa por partes a Android, que lo guarda o lo abre.
async function entregar(blob, nombre, accion) {
  if (entregando) return;
  entregando = true;
  try {
    APP.empezar();
    for (let i = 0; i < blob.size; i += 393216) { const t = await Archivos.aTexto(blob.slice(i, i + 393216)); APP.parte(t.slice(t.indexOf(',') + 1)); }
    APP.terminar(accion, nombre);
  } catch { avisar('No se pudo preparar el archivo.'); } finally { entregando = false; }
}
// En iPhone, guardar y abrir archivos anda mejor desde el menú Compartir.
async function compartir(blob, nombre) {
  const f = new File([blob], nombre, { type: blob.type.split(';')[0] });
  if (!IPHONE || !navigator.canShare?.({ files: [f] })) return false;
  try { await navigator.share({ files: [f] }); }
  catch (e) { if (e.name !== 'AbortError') avisar('No se pudo abrir el menú para compartir. Tocá de nuevo.'); }
  return true;
}
async function bajar(nombre, texto, tipo) {
  if (APP) return entregar(new Blob([texto], { type: tipo }), nombre, 'guardar');
  if (await compartir(new Blob([texto], { type: tipo }), nombre)) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
  a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function planilla() {
  const ps = periodos();
  // El apóstrofo evita que Excel ejecute como fórmula un texto que empiece con = + - @
  const celda = x => { let t = String(x ?? ''); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const n = x => x == null ? '' : num(x);
  const filas = [['Apellido', 'Nombre', 'DNI', 'Faltas', ...ps.map(p => p.nombre), 'Promedio final', 'Situación'],
    ...todos().map(x => [x.alumno.apellido, x.alumno.nombre, x.alumno.dni, n(x.inasistencias), ...ps.map(p => n(x.periodos[p.id])), n(x.promedio), x.situacion === 'activa' ? COND[x.condicion] : SITUACION[x.situacion]])];
  return '\ufeff' + filas.map(f => f.map(celda).join(';')).join('\r\n');
}
let destino;
const adjunto = Object.assign(document.createElement('input'), { type: 'file', id: 'adjunto', accept: '.pdf,.doc,.docx', hidden: true });
document.body.append(adjunto);
adjunto.onchange = async () => {
  const f = adjunto.files[0], d = destino; adjunto.value = '';
  if (!f) return;
  try {
    const tipo = await Archivos.revisar(f);
    if (Array.isArray(tipo)) return avisar(tipo[0]);
    const id = uuid();
    await Archivos.guardar(id, new Blob([f], { type: tipo }));
    nuevo('archivo', { id, contenido_id: null, actividad_id: null, [d.campo]: d.id, nombre_original: f.name, tipo_mime: tipo, ruta: `local/${id}`, tamano_bytes: f.size });
    if (guardar()) avisar('Archivo adjuntado.');
    dibujar();
  } catch { avisar('No se pudo guardar el archivo. Puede que no haya más lugar en este dispositivo.'); }
};
async function abrirArchivo(id) {
  const a = de('archivo', id), b = await Archivos.leer(id).catch(() => null);
  if (!b) return avisar('El archivo no está en este dispositivo.');
  if (APP) return entregar(b, a.nombre_original, 'ver');
  if (await compartir(b, a.nombre_original)) return;
  const l = document.createElement('a');
  l.href = URL.createObjectURL(b);
  if (a.tipo_mime === 'application/pdf') { l.target = '_blank'; l.rel = 'noopener'; } else l.download = a.nombre_original;
  l.click();
  setTimeout(() => URL.revokeObjectURL(l.href), 60000);
}
async function copia() {
  const adj = {};
  try { for (const a of db.archivo.filter(vivo)) { const b = await Archivos.leer(a.id); if (b) adj[a.id] = await Archivos.aTexto(b); } }
  catch { return avisar('No se pudieron leer los archivos adjuntos. La copia no se descargó.'); }
  bajar(`copia-libreta-${hoy()}.json`, JSON.stringify({ ...db, adjuntos: adj }), 'application/json');
}
function recuperar(texto) {
  let d; try { d = completar(JSON.parse(texto)); } catch { /* se avisa abajo */ }
  let sirve = valida(d);
  if (sirve) { const antes = db; try { db = d; d.asignacion.filter(vivo).forEach(a => { resumen(d, a.id); nombreCurso(a); }); } catch { sirve = false; } db = antes; }
  const adj = [];
  if (sirve) try {
    for (const a of d.archivo) if (d.adjuntos?.[a.id]) { if (!Archivos.mimes.includes(a.tipo_mime)) throw 0; adj.push([a.id, Archivos.aBlob(d.adjuntos[a.id], a.tipo_mime)]); }
    delete d.adjuntos;
  } catch { sirve = false; }
  if (!sirve) return avisar('Ese archivo no es una copia de la libreta.');
  abrir('Recuperar una copia', '<p>Los datos que tenés ahora en ' + AQUI + ' se van a reemplazar por los de la copia.</p>', () => {
    db = d; asigId = null; elegirCurso(); guardar(); ir('inicio');
    Archivos.vaciar().then(() => Promise.all(adj.map(x => Archivos.guardar(...x)))).then(() => avisar('Copia recuperada.'), () => avisar('Se recuperaron los datos, pero no los archivos adjuntos.'));
  }, { boton: 'Reemplazar', rojo: true });
}

// ---------- Navegación ----------
function cambiarCurso(id) { elegirCurso(id); busca = filtro = ''; try { localStorage.setItem(CLAVE + '-curso', asigId); } catch { /* no es grave */ } }
function ir(ruta) { if (location.hash === '#' + ruta) dibujar(); else location.hash = ruta; }
function dibujar() {
  if (!APP && !sessionStorage.getItem(CLAVE) && !(INSTALADA && localStorage.getItem(CLAVE + '-sesion'))) return ingreso(); // en la app protege el bloqueo del celular
  let [vista, id] = location.hash.slice(1).split('/');
  if (!Object.hasOwn(VISTAS, vista)) vista = 'inicio';
  const [titulo, html, despues] = VISTAS[vista](id);
  document.title = `${titulo} | Libreta docente`;
  app.innerHTML = `<div class="marco"><div class="lado"><div class="marca">Libreta docente</div><label><span>Curso</span><select id="sel-curso">${db.asignacion.filter(vivo).map(a => `<option value="${esc(a.id)}" ${a.id === asigId ? 'selected' : ''}>${esc(nombreCurso(a))}</option>`).join('')}</select></label><nav aria-label="Secciones">${Object.keys(VISTAS).filter(k => k !== 'datos').map(k => `<a href="#${k}" ${k === vista ? 'aria-current="page"' : ''}>${k[0].toUpperCase() + k.slice(1)}</a>`).join('')}</nav><a class="datos" href="#datos" ${vista === 'datos' ? 'aria-current="page"' : ''}>Datos</a></div><main id="contenido" tabindex="-1">${html}</main></div>`;
  despues?.();
}

const ACCIONES = {
  clase: () => formClase(), 'editar-clase': () => formClase(de('clase', claseId)),
  actividad: () => formActividad(), 'editar-actividad': () => formActividad(de('actividad', actId)),
  alumno: () => formAlumno(), 'editar-alumno': b => formAlumno(b.dataset.id), curso: formCurso,
  unidad: b => formUnidad(b.dataset.id), tema: b => formTema(b.dataset.unidad, b.dataset.id),
  adjuntar(b) { destino = { campo: b.dataset.campo, id: b.dataset.id }; adjunto.click(); },
  'abrir-archivo': b => abrirArchivo(b.dataset.id),
  'quitar-archivo': b => borrarCon('archivo', de('archivo', b.dataset.id), 'Archivo quitado.'),
  'todos-presentes'() {
    document.querySelectorAll('.fila[data-m]').forEach(f => { if (!$('input:checked', f)) { marcar(f.dataset.m, 'presente'); $('input[value=presente]', f).checked = true; } });
    guardar(); cuentas(); $('#sel-clase').focus();
  },
  planilla: () => bajar('planilla.csv', planilla(), 'text/csv;charset=utf-8'),
  copia,
  restaurar: () => $('#archivo').click(),
  ejemplo: () => abrir('Volver a los datos de ejemplo', '<p>Se va a borrar todo lo que cargaste en ' + AQUI + '. No se puede deshacer.</p>', () => { db = ejemplo(); asigId = null; elegirCurso(); guardar(); Archivos.vaciar().catch(() => {}); ir('inicio'); avisar('Listo, volviste a los datos de ejemplo.'); }, { boton: 'Borrar lo cargado', rojo: true }),
  salir() { sessionStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE + '-sesion'); aviso.classList.remove('ver'); dibujar(); }
};
app.addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-ir]');
  if (b) b.dataset.ir ? ir(b.dataset.ir) : ACCIONES[b.dataset.a](b);
});
app.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('.marcas input')) { marcar(t.closest('.fila').dataset.m, t.value); guardar(); cuentas(); }
  else if (t.dataset.nota) ponerNota(t);
  else if (t.id === 'sel-curso') { cambiarCurso(t.value); ir(location.hash.slice(1).split('/')[0] || 'inicio'); }
  else if (t.id === 'sel-clase') { claseId = t.value; history.replaceState(null, '', '#asistencia'); dibujar(); $('#sel-clase')?.focus(); }
  else if (t.id === 'sel-act') { actId = t.value; history.replaceState(null, '', '#notas'); dibujar(); $('#sel-act')?.focus(); }
  else if (t.id === 'sel-tema') { try { localStorage.setItem('libreta-tema', t.value); } catch { avisar('No se pudo guardar el modo elegido.'); } ponerTema(); }
  else if (t.id === 'filtro') { filtro = t.value; tabla(); }
  else if (t.id === 'archivo' && t.files[0]) { t.files[0].text().then(recuperar, () => avisar('No se pudo leer el archivo.')); t.value = ''; }
});
app.addEventListener('input', e => { if (e.target.id === 'busca') { busca = e.target.value; tabla(); } });
app.addEventListener('keydown', e => {
  if (!e.target.dataset?.nota || !['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const ns = [...document.querySelectorAll('[data-nota]')];
  const sig = ns[ns.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1)];
  if (sig) { sig.focus(); sig.select(); } else e.target.blur();
});
app.addEventListener('submit', e => {
  if (e.target.id !== 'f-reglas') return;
  e.preventDefault();
  const l = Number($('#r-limite').value.trim().replace(',', '.') || NaN), n = leerNota($('#r-nota').value), err = $('.error', e.target);
  if (!(l >= 0 && l <= 365)) { err.textContent = 'El límite de faltas tiene que ser un número entre 0 y 365.'; return $('#r-limite').focus(); }
  if (n == null) { err.textContent = 'La nota tiene que estar entre 0 y 10.'; return $('#r-nota').focus(); }
  err.textContent = '';
  Object.assign(toca(escuela()), { max_inasistencias: l, nota_aprobacion: n });
  if (guardar()) avisar('Reglas guardadas.');
});
addEventListener('hashchange', () => { if (dlg.open) dlg.close(); dibujar(); scrollTo(0, 0); $('#contenido')?.focus({ preventScroll: true }); });
addEventListener('storage', e => { if (e.key === 'libreta-tema') ponerTema(); if (e.key === CLAVE) { cargar(); if (!dlg.open) dibujar(); } });

if (APP) {
  window.avisoApp = t => avisar(t);
  // Botón "atrás" del celular: devuelve false cuando hay que salir de la app.
  window.atras = () => {
    const [vista, id] = location.hash.slice(1).split('/');
    if (dlg.open) dlg.close(); else if (id) history.back(); else if (vista && vista !== 'inicio') ir('inicio'); else return false;
    return true;
  };
}
cargar();
dibujar();
if (INSTALADA) navigator.storage?.persist?.().catch(() => {});
}
