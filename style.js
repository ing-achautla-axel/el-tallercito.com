/* El Tallercito, sitio público.
   El catálogo se lee de la vista pública "catalogo_publico" (sin costos ni precios).
   Teléfono, dirección, horario y Facebook se leen de la función "contacto_publico", que se edita desde Ajustes en la app.
   Los datos del formulario NO se guardan: solo viajan en el mensaje de WhatsApp que envía el cliente.
   Para cambiar la conexión, define window.TALLERCITO_SITE antes de este script. */
{
const CFG = Object.assign({
  supabaseUrl: 'https://xizbovcpjhfopaoratec.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhpemJvdmNwamhmb3Bhb3JhdGVjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxNjM0NTYsImV4cCI6MjEwNzczOTQ1Nn0.8FjnA2CR9GxlGeOUJaG35fkMosF2kDzTTHDowsTLkP4',
  whatsapp: '9331584562',
  respaldo: 'catalogo.json',   // copia del catálogo para cuando la base no responde
  mapaEmbebido: true
}, window.TALLERCITO_SITE || {});

const LIM = { lineas: 15, cantidad: 10, esperaMs: 45000, porPagina: 12 };
const TIPO = { S: 'Servicio', R: 'Refacción', A: 'Accesorio' };
const SVC = {
  'ET-001': 'Para cuando la máquina falla o dejó de coser. Se revisa y se repara.',
  'ET-002': 'Calibración para que la máquina vuelva a coser parejo.',
  'ET-003': 'Limpieza, lubricación y revisión completa de la máquina.',
  'ET-004': 'Renovamos el acabado y la pintura de tu máquina para que luzca como nueva.'
};
const RESPALDO = [
  { codigo: 'ET-001', tipo: 'S', desc: 'Reparación', foto: '' },
  { codigo: 'ET-002', tipo: 'S', desc: 'Ajuste General', foto: '' },
  { codigo: 'ET-003', tipo: 'S', desc: 'Mantenimiento General', foto: '' },
  { codigo: 'ET-004', tipo: 'S', desc: 'Pintura General', foto: '' }
];
/* Marcas: [nombre, archivo, etiqueta]. Las de distribuidor oficial ocupan doble celda */
const MARCAS = [['REACH', 'reach', 'Distribuidor oficial'], ['Dinnek', 'dinnek', 'Distribuidor oficial'], ['Brother', 'brother', 'Venta y reparación'], ['Singer', 'singer', 'Venta y reparación']];
const REPARA = [['Janome', 'janome'], ['Juki', 'juki'], ['Pfaff', 'pfaff'], ['Bernina', 'bernina'], ['Zoje', 'zoje'], ['Yamata', 'yamata'], ['Liberty', 'liberty'], ['Hoseki', 'hoseki'], ['Toyama', 'toyama'], ['Tokina', 'tokina'], ['Yamato', 'yamato']];

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dig = v => String(v || '').replace(/\D/g, '');
const ses = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
};
const S = { items: [], estado: 'cargando', filtro: 'todo', q: '', ver: 16, cart: ses.get('ts_cart') || {}, wa: dig(CFG.whatsapp) };
const waNum = () => S.wa.length === 10 ? '52' + S.wa : S.wa;
const waLink = t => 'https://wa.me/' + waNum() + '?text=' + encodeURIComponent(t);

/* Modo claro y oscuro: se recuerda en este navegador */
const root = document.documentElement;
const modoActual = () => root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
function pintaModo() { const d = modoActual() === 'dark'; $('#modo').textContent = d ? 'Ver en modo claro' : 'Ver en modo oscuro'; $('meta[name=theme-color]').setAttribute('content', d ? '#0a1229' : '#1f46b3'); }
root.setAttribute('data-theme', modoActual()); pintaModo();
$('#modo').addEventListener('click', () => {
  const d = modoActual() !== 'dark';
  root.setAttribute('data-theme', d ? 'dark' : 'light');
  try { const l = JSON.parse(localStorage.getItem('ts_look') || '{}'); l.modo = d ? 'oscuro' : 'claro'; localStorage.setItem('ts_look', JSON.stringify(l)); } catch (e) { }
  pintaModo();
});

/* Abierto o cerrado, con la hora de Comalcalco. Solo si el horario es el de siempre (lunes a viernes, 8 a 18) */
let horarioPropio = false;
function estado() {
  const el = $('#estado'); if (horarioPropio) return;
  let p; try { p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value])); } catch (e) { return; }
  const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), m = (Number(p.hour) % 24) * 60 + Number(p.minute);
  const habil = dia >= 1 && dia <= 5, abierto = habil && m >= 480 && m < 1080;
  let t;
  if (abierto) t = m >= 1020 ? 'Abierto. Cerramos a las 6:00 pm, en menos de una hora' : 'Abierto. Cerramos a las 6:00 pm';
  else if (habil && m < 480) t = 'Cerrado. Abrimos hoy a las 8:00 am';
  else if (dia >= 0 && dia <= 4) t = 'Cerrado. Abrimos mañana a las 8:00 am';
  else t = 'Cerrado. Abrimos el lunes a las 8:00 am';
  el.textContent = t; el.classList.toggle('abierto', abierto); el.classList.toggle('cerrado', !abierto);
}
estado(); setInterval(estado, 60000);

/* Marcas */
const DIM = {"bernina": [360, 89], "brother": [360, 112], "dinnek": [264, 160], "hoseki": [360, 128], "janome": [360, 160], "juki": [360, 100], "liberty": [360, 101], "pfaff": [360, 128], "reach": [360, 121], "singer": [360, 111], "tokina": [360, 112], "toyama": [360, 103], "yamata": [360, 95], "yamato": [360, 103], "zoje": [347, 160]};
const celda = ([n, f, e], ofi) => '<div class="m-celda' + (ofi ? ' ofi' : '') + '"><img src="brands-web/' + f + '.webp" width="' + DIM[f][0] + '" height="' + DIM[f][1] + '" alt="' + esc(n) + '" loading="lazy" decoding="async"></div>';
const grupo = (t, lista, ofi, extra) => '<div class="m-grupo"><h3>' + t + '</h3><div class="m-fila' + (ofi ? ' ofi' : '') + '">' + lista.map(m => celda([m[0], m[1], ''], ofi)).join('') + (extra || '') + '</div></div>';
$('#m-tabla').innerHTML = grupo('Distribuidor oficial', MARCAS.slice(0, 2), true) + grupo('Venta y reparación', MARCAS.slice(2), false) + grupo('Reparación', REPARA, false, '<div class="m-celda mas">Y más marcas, caseras e industriales</div>');

/* Enlaces de WhatsApp con mensaje listo */
function pintaWa() { document.querySelectorAll('[data-wa]').forEach(a => { a.href = waLink(a.dataset.wa); }); }

/* Servicios */
function pintaSvc() {
  const svcs = S.items.filter(i => i.tipo === 'S'), lista = svcs.length ? svcs : RESPALDO;
  $('#svc').innerHTML = lista.map(s => { const en = !!S.cart[s.codigo]; return '<li><code>' + esc(s.codigo) + '</code><h3>' + esc(s.desc) + '</h3><p>' + esc(SVC[s.codigo] || 'Escríbenos y te explicamos el alcance del servicio.') + '</p><button type="button" data-add="' + esc(s.codigo) + '" aria-pressed="' + en + '">' + (en ? 'Agregado a tu nota' : 'Agregar a la nota') + '</button></li>'; }).join('');
}

/* Catálogo */
const FILTROS = [['todo', 'Todo'], ['R', 'Refacciones'], ['A', 'Accesorios'], ['S', 'Servicios']];
function pintaFiltros() {
  const cuenta = k => k === 'todo' ? S.items.length : S.items.filter(i => i.tipo === k).length;
  $('#filtros').innerHTML = FILTROS.map(([k, n]) => '<button role="tab" type="button" data-f="' + k + '" aria-selected="' + (S.filtro === k) + '">' + n + '<small>' + cuenta(k) + '</small></button>').join('');
}
const visibles = () => { const q = norm(S.q); return S.items.filter(i => (S.filtro === 'todo' || i.tipo === S.filtro) && (!q || norm(i.desc + ' ' + i.codigo).includes(q))); };
const CATS = [['S', 'Servicio técnico', 'Reparación, ajuste, mantenimiento y pintura.', 'img/mostrador.webp'], ['R', 'Refacciones originales', 'Bobinas, placas, bandas, motores y más.'], ['A', 'Accesorios e hilos', 'Agujas, hilos, herramientas y máquinas.']];
function pintaCats() {
  const foto = t => { const i = S.items.find(x => x.tipo === t && /^data:image\/|^https:\/\//.test(x.foto)); return i ? i.foto : ''; };
  $('#cats').innerHTML = CATS.map(([t, n, d, img]) => { const f = img || foto(t), c = S.items.filter(i => i.tipo === t).length;
    return '<button class="cat-entrada' + (S.filtro === t ? ' activa' : '') + '" type="button" data-cat="' + t + '">' + (f ? '<span class="ce-foto' + (img ? ' llena' : '') + '"><img src="' + esc(f) + '" width="400" height="225" alt="" loading="lazy" decoding="async"></span>' : '<span class="ce-foto"></span>') + '<span class="ce-t">' + n + (c ? ' <small>' + c + '</small>' : '') + '</span><span class="ce-d">' + d + '</span></button>'; }).join('');
}
$('#cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; S.filtro = b.dataset.cat; S.ver = 16; pintaFiltros(); pintaCatalogo(); avisa('filtro'); $('#filtros').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
function pintaCatalogo() {
  pintaCats();
  const est = { cargando: 'Cargando catálogo', ok: '', respaldo: 'Mostrando la última copia guardada del catálogo. Si no encuentras algo, pregúntanos por WhatsApp.', error: 'No se pudo cargar el catálogo. Puedes cotizar los servicios o escribirnos por WhatsApp.' };
  $('#cat-estado').textContent = est[S.estado]; $('#cat-estado').hidden = !est[S.estado];
  const v = visibles();
  if (!v.length) { $('#arts').innerHTML = '<li class="cat-vacio">Sin resultados' + (S.q ? ' para “' + esc(S.q) + '”' : '') + '. Escríbenos por WhatsApp y lo buscamos por ti.</li>'; return; }
  $('#arts').innerHTML = v.slice(0, S.ver).map(i => {
    const en = !!S.cart[i.codigo];
    const foto = /^data:image\/|^https:\/\//.test(i.foto) ? '<div class="art-foto"><img src="' + esc(i.foto) + '" width="76" height="76" alt="" loading="lazy" decoding="async"></div>' : '<div class="art-foto sin">' + esc(i.codigo) + '</div>';
    return '<li class="art">' + foto + '<div><span class="art-n">' + esc(i.desc) + '</span><span class="art-m">' + TIPO[i.tipo] + ', ' + esc(i.codigo) + '</span></div><button type="button" data-add="' + esc(i.codigo) + '" aria-pressed="' + en + '" aria-label="' + (en ? 'Quitar ' : 'Agregar ') + esc(i.desc) + (en ? ' de la nota' : ' a la nota') + '">' + (en ? 'Sí' : '+') + '</button></li>';
  }).join('') + (v.length > S.ver ? '<li><button class="cat-mas" type="button" id="ver-mas">Mostrar ' + (v.length - S.ver) + ' más</button></li>' : '');
}
const avisa = (n, d) => document.dispatchEvent(new CustomEvent('tallercito:' + n, { detail: d }));
$('#filtros').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; S.filtro = b.dataset.f; S.ver = 16; pintaFiltros(); pintaCatalogo(); avisa('filtro'); });
$('#q').addEventListener('input', e => { S.q = e.target.value.trim(); S.ver = 16; pintaCatalogo(); avisa('filtro'); });
$('#arts').addEventListener('click', e => {
  if (e.target.id !== 'ver-mas') return;
  const antes = S.ver; S.ver += 16; pintaCatalogo();
  const nuevos = [...$('#arts').children].slice(antes).filter(li => li.classList.contains('art'));
  nuevos.forEach(li => li.classList.add('nuevo'));
  const b = nuevos[0] && nuevos[0].querySelector('button'); if (b) b.focus();
});

/* Nota de cotización */
const nLineas = () => Object.keys(S.cart).length;
const guardar = () => ses.set('ts_cart', S.cart);
const busca = c => S.items.find(i => i.codigo === c) || RESPALDO.find(i => i.codigo === c) || { codigo: c, desc: c };
function alterna(cod) {
  const err = $('#f-error');
  if (S.cart[cod]) delete S.cart[cod];
  else { if (nLineas() >= LIM.lineas) { err.textContent = 'La nota admite ' + LIM.lineas + ' artículos. Envíala y arma otra si necesitas más.'; return; } S.cart[cod] = 1; }
  err.textContent = ''; guardar(); todo(); avisa('nota', { cod, agregado: !!S.cart[cod], total: nLineas() });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b) alterna(b.dataset.add); });
function pintaNota() {
  const n = nLineas();
  $('#barra-nota').hidden = n === 0; $('#barra-n').textContent = n;
  $('#nota-filas').innerHTML = n ? Object.keys(S.cart).map(c => { const q = S.cart[c]; return '<tr><td><span class="cant"><button type="button" data-q="' + esc(c) + '" data-d="-1" aria-label="Uno menos"' + (q <= 1 ? ' disabled' : '') + '>−</button><span>' + q + '</span><button type="button" data-q="' + esc(c) + '" data-d="1" aria-label="Uno más"' + (q >= LIM.cantidad ? ' disabled' : '') + '>+</button></span></td><td>' + esc(busca(c).desc) + '<code>' + esc(c) + '</code></td><td><button class="quitar" type="button" data-add="' + esc(c) + '" aria-label="Quitar de la nota">×</button></td></tr>'; }).join('') : '<tr class="nota-vacia"><td colspan="3">Todavía no agregas nada. Usa el botón + de cada artículo.</td></tr>';
}
$('#nota-filas').addEventListener('click', e => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const c = b.dataset.q; S.cart[c] = Math.max(1, Math.min(LIM.cantidad, (S.cart[c] || 1) + Number(b.dataset.d)));
  guardar(); todo();
});
function todo() { pintaSvc(); pintaCatalogo(); pintaNota(); reiniciaEnvio(); }
const abrirNota = () => { $('#nota').classList.add('abierta'); $('#nota-x').focus(); };
const cerrarNota = () => { $('#nota').classList.remove('abierta'); $('#barra-nota').focus(); };
$('#barra-nota').addEventListener('click', abrirNota);
$('#nota-x').addEventListener('click', cerrarNota);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#nota').classList.contains('abierta')) cerrarNota(); });

/* Mensaje de WhatsApp: se arma en el navegador y lo envía el cliente */
function reiniciaEnvio() { $('#enviar').hidden = true; $('#form [type=submit]').hidden = false; }
$('#form').addEventListener('input', reiniciaEnvio);
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  const nom = $('#f-nombre').value.trim(), tel = dig($('#f-tel').value), maq = $('#f-nota').value.trim(), err = $('#f-error');
  if (!nLineas()) { err.textContent = 'Agrega al menos un servicio o artículo a la nota.'; return; }
  if (nom.length < 2) { err.textContent = 'Escribe tu nombre.'; $('#f-nombre').focus(); return; }
  if (tel.length < 10) { err.textContent = 'Escribe tu WhatsApp a 10 dígitos.'; $('#f-tel').focus(); return; }
  const falta = LIM.esperaMs - (Date.now() - (ses.get('ts_ultimo') || 0));
  if (falta > 0) { err.textContent = 'Espera ' + Math.ceil(falta / 1000) + ' segundos para preparar otro mensaje.'; return; }
  err.textContent = '';
  const lineas = Object.keys(S.cart).map(c => '- ' + S.cart[c] + ' x ' + busca(c).desc + ' (' + c + ')');
  const txt = 'Hola, soy ' + nom + '. Quiero cotizar:\n' + lineas.join('\n') + (maq ? '\n\nMi máquina: ' + maq : '') + '\n\nMi WhatsApp: ' + tel.slice(-10);
  ses.set('ts_ultimo', Date.now());
  const a = $('#enviar'); a.href = waLink(txt); a.hidden = false; $('#form [type=submit]').hidden = true; a.focus();
});
$('#enviar').addEventListener('click', () => { setTimeout(() => { S.cart = {}; guardar(); $('#form').reset(); todo(); $('#nota').classList.remove('abierta'); }, 400); });

/* Datos de contacto editables desde la app */
function aplicaContacto(i) {
  if (!i) return;
  const tel = dig(i.telefono); if (tel.length >= 10) S.wa = tel.slice(-10);
  const q = (c, fn) => document.querySelectorAll('[data-c="' + c + '"]').forEach(fn);
  q('tel', e => { e.textContent = S.wa.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3'); });
  const hor = String(i.horario || '').trim(), dir = String(i.direccion || '').trim(), fb = String(i.facebook || '').trim();
  if (hor && !/^lunes a viernes,? de 8:00 am a 6:00 pm$/i.test(hor)) { horarioPropio = true; $('#estado').textContent = hor; $('#estado').classList.remove('abierto'); q('horario', e => { e.textContent = hor; }); }
  if (dir) { q('dir', e => { e.textContent = dir; }); $('#l-dir').href = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent('EL TALLERCITO, ' + dir); }
  if (/^https:\/\/(www\.|m\.)?facebook\.com\/[\w.\-]+\/?$/i.test(fb)) { q('fb', e => { e.href = fb; }); q('msg', e => { e.href = 'https://m.me/' + fb.replace(/\/$/, '').split('/').pop(); }); }
  pintaWa(); mapa(dir);
}
function mapa(dir) {
  if (!CFG.mapaEmbebido || /claude|anthropic/.test(location.hostname)) return;
  const d = dir || $('[data-c="dir"]').textContent;
  $('#mapa').innerHTML = '<iframe title="Mapa de El Tallercito" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=' + encodeURIComponent('EL TALLERCITO, ' + d) + '&output=embed"></iframe>';
}

/* Carga */
const H = { apikey: CFG.anonKey, Authorization: 'Bearer ' + CFG.anonKey };
const base = CFG.supabaseUrl.replace(/\/+$/, '');
const ORDEN = { R: 0, A: 1, S: 2 };
const conv = rows => (rows || []).filter(r => TIPO[r.tipo]).sort((a, b) => ORDEN[a.tipo] - ORDEN[b.tipo] || String(a.codigo).localeCompare(b.codigo)).map(r => ({ codigo: r.codigo, tipo: r.tipo, desc: r.descripcion, foto: r.foto || '' }));
async function carga() {
  try {
    const r = await fetch(base + '/rest/v1/catalogo_publico?select=codigo,tipo,descripcion,foto&order=codigo.asc&limit=1000', { headers: H });
    if (!r.ok) throw 0;
    S.items = conv(await r.json()); S.estado = 'ok';
  } catch (e) {
    try { const r = await fetch(CFG.respaldo); if (!r.ok) throw 0; S.items = conv(await r.json()); S.estado = 'respaldo'; }
    catch (e2) { S.items = RESPALDO.slice(); S.estado = 'error'; }
  }
  Object.keys(S.cart).forEach(c => { if (!S.items.some(i => i.codigo === c)) delete S.cart[c]; });
  pintaFiltros(); todo();
}
async function contacto() {
  try {
    const r = await fetch(base + '/rest/v1/rpc/contacto_publico', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: '{}' });
    if (r.ok) aplicaContacto(await r.json());
    else mapa();
  } catch (e) { mapa(); }
}

/* Avisos del taller (se publican desde la app, apartado Mi Taller) */
async function avisos() {
  try {
    const r = await fetch(base + '/rest/v1/rpc/avisos_publicos', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, H), body: JSON.stringify({ p_lugar: 'sitio' }) });
    if (!r.ok) return;
    const l = await r.json(), box = $('#aviso-sitio');
    if (!Array.isArray(l) || !l.length || !box) return;
    const a = l[0], ok = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]{3,400}$/.test(u);
    box.innerHTML = '<div class="aviso-in"><b>' + esc(a.titulo) + '</b>' + (a.cuerpo ? '<span>' + esc(a.cuerpo) + '</span>' : '') + (ok(a.enlace) ? '<a href="' + esc(a.enlace) + '" target="_blank" rel="noopener">Ver más</a>' : '') + '</div>';
    box.hidden = false;
  } catch (e) { }
}

pintaWa(); pintaFiltros(); todo(); carga(); contacto(); avisos();
}
