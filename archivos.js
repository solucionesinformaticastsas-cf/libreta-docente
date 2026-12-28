// Archivos adjuntos (PDF y Word). Se guardan en este navegador, en IndexedDB.
(function (g) {
  const TIPOS = {
    pdf: ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
    doc: ['application/msword', [0xd0, 0xcf, 0x11, 0xe0]],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', [0x50, 0x4b, 0x03, 0x04]]
  };
  const MAXIMO = 10 * 1024 * 1024;
  let abierta, nombre = 'libreta-docente-archivos';
  const base = () => abierta ||= new Promise((si, no) => {
    const p = indexedDB.open(nombre, 1);
    p.onupgradeneeded = () => p.result.createObjectStore('archivos');
    p.onsuccess = () => si(p.result);
    p.onerror = () => { abierta = null; no(p.error); };
  });
  const usar = async (modo, f) => {
    const t = (await base()).transaction('archivos', modo), p = f(t.objectStore('archivos'));
    return new Promise((si, no) => { t.oncomplete = () => si(p.result); t.onerror = t.onabort = () => no(t.error); });
  };
  // Devuelve [mensaje] si no sirve, o el tipo si está bien. Mira el contenido, no solo el nombre.
  async function revisar(file) {
    const tipo = TIPOS[file.name.split('.').pop().toLowerCase()];
    if (!tipo) return ['Solo se pueden adjuntar archivos PDF o Word.'];
    if (file.size > MAXIMO) return ['El archivo pesa más de 10 MB.'];
    const b = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!tipo[1].every((x, i) => b[i] === x)) return ['El archivo está dañado o no es un PDF o Word.'];
    return tipo[0];
  }
  const aTexto = blob => new Promise((si, no) => { const l = new FileReader(); l.onload = () => si(l.result); l.onerror = () => no(l.error); l.readAsDataURL(blob); });
  function aBlob(texto, mime) {
    const s = atob(texto.slice(texto.indexOf(',') + 1)), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new Blob([b], { type: mime });
  }
  g.Archivos = {
    revisar, aTexto, aBlob, mimes: Object.values(TIPOS).map(t => t[0]),
    // Cada cuenta tiene su propio lugar en el dispositivo.
    async deCuenta(uid) { (await abierta?.catch(() => null))?.close(); abierta = null; nombre = 'libreta-docente-archivos' + (uid ? '-' + uid : ''); },
    async borrarTodo() { (await abierta?.catch(() => null))?.close(); abierta = null; indexedDB.deleteDatabase(nombre); },
    guardar: (id, blob) => usar('readwrite', s => s.put(blob, id)),
    leer: id => usar('readonly', s => s.get(id)),
    vaciar: () => usar('readwrite', s => s.clear())
  };
})(window);
