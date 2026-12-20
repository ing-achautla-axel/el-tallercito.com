/* Mi Taller, portal del cliente de El Tallercito.
   Seguridad: el navegador solo guarda el token de sesión (no el PIN). Cada función de la base revisa ese token
   y devuelve únicamente los datos de ese cliente; nunca costos ni notas internas.
   Las cotizaciones no se guardan: se arman aquí y se envían por WhatsApp. */
(function () {
  'use strict';
  const C = window.MI_TALLER || {};
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const dig = s => String(s || '').replace(/\D/g, '');
  const money = n => '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const okUrl = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]{3,400}$/i.test(u);
  const fISO = s => { const p = String(s || '').slice(0, 10).split('-').map(Number); return p[0] ? new Date(p[0], (p[1] || 1) - 1, p[2] || 1) : null; };
  const fecha = (s, o) => { const d = fISO(s); return d ? d.toLocaleDateString('es-MX', o || { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
  const hoyD = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dias = s => { const d = fISO(s); return d ? Math.round((d - hoyD()) / 864e5) : null; };
  const telF = s => { const d = dig(s).slice(-10); return d.length === 10 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : s; };
  const WA = dig(C.whatsapp).slice(-10);
  const wa = t => 'https://wa.me/52' + WA + '?text=' + encodeURIComponent(t);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  const LOGOS = new Set(['bernina', 'brother', 'dinnek', 'hoseki', 'janome', 'juki', 'liberty', 'pfaff', 'reach', 'singer', 'tokina', 'toyama', 'yamata', 'yamato', 'zoje']);
  const ALIAS = { hoseky: 'hoseki' };
  const ESTADO = { proceso: 'En el taller', lista: 'Lista para entregar', entregada: 'Entregada', garantia_vigente: 'Garantía vigente', garantia_vencida: 'Garantía terminada' };
  const TIPO = { S: 'Servicio', R: 'Refacción', A: 'Accesorio' };
  const AVISO = { cierre: 'Horario', producto: 'Nuevo', promocion: 'Promoción', recordatorio: 'Recordatorio' };
  const PLAT = { youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', otro: 'Enlace' };

  const S = { ses: store.get('mt_sesion'), d: null, cat: null, vid: null, cot: store.get('mt_cot') || {}, filtro: 'todo', q: '', abierta: {}, vista: 'inicio', soloMias: false };

  /* ── Base de datos ── */
  async function api(fn, args) {
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 20000);
    try {
      const r = await fetch(C.url + '/rest/v1/rpc/' + fn, {
        method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal,
        headers: { apikey: C.anonKey, Authorization: 'Bearer ' + C.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {})
      });
      if (!r.ok) throw new Error('red');
      const j = await r.json();
      if (j && j.sesion === false) { salir(true); throw new Error('sesion'); }
      return j;
    } finally { clearTimeout(tm); }
  }
  const conSesion = (fn, extra) => api(fn, Object.assign({ p_sesion: S.ses && S.ses.sesion }, extra || {}));

  /* ── Entrada ── */
  function mostrarEntrada() {
    $('#app').hidden = true; $('#entrada').hidden = false;
    $('#f-pedir').href = wa('Hola, quiero mi PIN para entrar a Mi Taller.');
    setTimeout(() => $('#f-tel').focus(), 50);
  }
  $('#f-pin').addEventListener('input', e => { e.target.value = dig(e.target.value).slice(0, 6); });
  $('#f-entrar').addEventListener('submit', async e => {
    e.preventDefault();
    const tel = dig($('#f-tel').value).slice(-10), pin = dig($('#f-pin').value), err = $('#f-error'), b = $('#f-boton');
    err.textContent = '';
    if (tel.length !== 10) { err.textContent = 'Escribe tu número de 10 dígitos.'; $('#f-tel').focus(); return; }
    if (pin.length !== 6) { err.textContent = 'El PIN tiene 6 dígitos.'; $('#f-pin').focus(); return; }
    b.disabled = true; b.textContent = 'Entrando…';
    try {
      const r = await api('portal_login', { p_tel: tel, p_pin: pin });
      if (r && r.ok && r.sesion) {
        S.ses = { sesion: r.sesion, nombre: r.nombre || '' }; store.set('mt_sesion', S.ses);
        $('#f-pin').value = ''; arrancar();
      } else if (r && r.bloqueado) err.textContent = 'Demasiados intentos. Espera ' + (r.minutos || 15) + ' minutos o pide ayuda al taller.';
      else err.textContent = 'El número o el PIN no coinciden.';
    } catch (x) { err.textContent = 'No pudimos conectar. Revisa tu internet e intenta de nuevo.'; }
    b.disabled = false; b.textContent = 'Entrar';
  });
  function salir(vencida) {
    const s = S.ses && S.ses.sesion;
    S.ses = null; S.d = S.cat = S.vid = null; store.set('mt_sesion', null); store.set('mt_cot', null); S.cot = {};
    if (s && !vencida) api('portal_salir', { p_sesion: s }).catch(() => { });
    mostrarEntrada();
    if (vencida) $('#f-error').textContent = 'Tu sesión terminó. Entra de nuevo.';
  }

  /* ── Datos derivados ── */
  const nombreCorto = () => (S.d && String(S.d.cliente.nombre || '').trim().split(/\s+/)[0]) || (S.ses && S.ses.nombre) || '';
  const pagado = n => +n.pagado || 0;
  const resta = n => Math.max(0, (+n.total || 0) - pagado(n));
  const maqNom = m => ((m.marca || '') + ' ' + (m.modelo || '')).trim() || 'Máquina';
  const slug = m => { const s = norm(m).replace(/[^a-z0-9]/g, ''); return ALIAS[s] || s; };
  function maquinas() {
    const map = new Map(), add = (m, n) => {
      const k = norm(m.marca) + '|' + norm(m.modelo); if (k === '|') return;
      if (!map.has(k)) map.set(k, { marca: m.marca || '', modelo: m.modelo || '', notas: [] });
      if (n && !map.get(k).notas.includes(n)) map.get(k).notas.push(n);
    };
    (S.d.maquinas || []).forEach(m => add(m));
    (S.d.notas || []).forEach(n => (n.maquinas || []).forEach(m => add(m, n)));
    const meses = +S.d.mantenimiento_meses || 12;
    return Array.from(map.values()).map(x => {
      const ent = x.notas.filter(n => n.entregado_en).map(n => n.entregado_en).sort().pop() || '';
      const ult = ent || x.notas.map(n => n.fecha).sort().pop() || '';
      const gar = x.notas.filter(n => n.estado === 'garantia_vigente').map(n => n.garantia_vence).sort().pop() || '';
      const enTaller = x.notas.find(n => n.estado === 'proceso' || n.estado === 'lista');
      let prox = ''; if (ent) { const d = fISO(ent); d.setMonth(d.getMonth() + meses); prox = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
      return Object.assign(x, { ultimo: ult, garantia: gar, enTaller, proximo: prox });
    });
  }
  const marcasMias = () => new Set(maquinas().map(m => norm(m.marca)).filter(Boolean));
  const esMio = compat => {
    if (!compat || !compat.length) return false;
    const ms = maquinas();
    return compat.some(c => { const k = norm(c); return ms.some(m => k === norm(m.marca) || k === norm(maqNom(m)) || norm(maqNom(m)).startsWith(k + ' ')); });
  };

  /* ── Vistas ── */
  const titulo = (h, p) => '<header class="mt-titulo"><h1>' + esc(h) + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</header>';
  const vacio = (t, p) => '<div class="mt-vacio"><strong>' + esc(t) + '</strong>' + esc(p || '') + '</div>';
  const estTag = e => '<span class="mt-tag mt-est-' + esc(e) + '">' + esc(ESTADO[e] || e) + '</span>';

  function vInicio() {
    const ns = S.d.notas || [], taller = ns.filter(n => n.estado === 'proceso' || n.estado === 'lista'), porPagar = ns.reduce((a, n) => a + resta(n), 0);
    const gar = ns.filter(n => n.estado === 'garantia_vigente');
    let h = '<section class="mt-hola"><h1>Hola, ' + esc(nombreCorto()) + '</h1><p>' +
      (taller.length ? (taller.some(n => n.estado === 'lista') ? 'Tienes una máquina lista para recoger.' : 'Tu máquina está en el taller. Aquí ves cómo va.') : 'Aquí tienes tus máquinas, tus notas y las novedades del taller.') + '</p></section>' +
      '<div class="mt-cifras"><div><b>' + taller.length + '</b><span>En el taller</span></div><div><b>' + money(porPagar) + '</b><span>Por pagar</span></div><div><b>' + gar.length + '</b><span>Garantías vigentes</span></div></div>';
    const av = S.d.avisos || [];
    h += '<h2 class="mt-sec">Avisos del taller</h2>' + (av.length ? av.map(a => '<article class="mt-aviso' + (a.leido ? '' : ' nuevo') + '"><div><span class="mt-tag">' + esc(AVISO[a.tipo] || 'Aviso') + '</span>' + (a.leido ? '' : '<span class="mt-tag">Nuevo</span>') + '</div><h3>' + esc(a.titulo) + '</h3>' +
      (a.cuerpo ? '<p>' + esc(a.cuerpo) + '</p>' : '') + (okUrl(a.imagen) ? '<img src="' + esc(a.imagen) + '" alt="" loading="lazy">' : '') +
      (okUrl(a.enlace) ? '<p><a class="mt-link" href="' + esc(a.enlace) + '" target="_blank" rel="noopener noreferrer">Ver más</a></p>' : '') + (a.hasta ? '<p class="mt-nota">Hasta el ' + esc(fecha(a.hasta)) + '</p>' : '') + '</article>').join('')
      : vacio('Sin avisos por ahora', 'Cuando haya productos nuevos, promociones o cambios de horario, aparecerán aquí.'));
    const ms = maquinas().filter(m => m.proximo).sort((a, b) => a.proximo.localeCompare(b.proximo));
    if (ms.length) {
      const m = ms[0], d = dias(m.proximo);
      h += '<h2 class="mt-sec">Próximo mantenimiento</h2><p>' + esc(maqNom(m)) + ': ' + (d < 0 ? '<b class="mt-pronto">ya le toca</b> (desde el ' + esc(fecha(m.proximo)) + ').' : 'alrededor del <b>' + esc(fecha(m.proximo)) + '</b>.') + '</p>' +
        '<a class="btn mt-wa" href="' + esc(wa('Hola, soy ' + nombreCorto() + '. Quiero agendar el mantenimiento de mi ' + maqNom(m) + '. ¿Qué día tienen espacio?')) + '" target="_blank" rel="noopener"><svg class="i"><use href="#i-wa"/></svg>Agendar por WhatsApp</a>';
    }
    h += tienda();
    return h;
  }
  function tienda() {
    const n = S.d.negocio || {}, t = dig(n.telefono).slice(-10) || WA;
    return '<h2 class="mt-sec">El Tallercito</h2><dl class="mt-tienda">' +
      '<div><dt>WhatsApp y teléfono</dt><dd><a href="https://wa.me/52' + esc(t) + '" target="_blank" rel="noopener">' + esc(telF(t)) + '</a></dd></div>' +
      '<div><dt>Horario</dt><dd>' + esc(n.horario || 'Lunes a viernes, 8:00 am a 6:00 pm') + '</dd></div>' +
      (n.direccion ? '<div><dt>Dirección</dt><dd><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(n.direccion) + '" target="_blank" rel="noopener">' + esc(n.direccion) + '</a></dd></div>' : '') +
      (okUrl(n.facebook) ? '<div><dt>Facebook</dt><dd><a href="' + esc(n.facebook) + '" target="_blank" rel="noopener">' + esc(n.facebook.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a></dd></div>' : '') + '</dl>';
  }

  function vMaquinas() {
    const ms = maquinas();
    let h = titulo('Mis máquinas', 'Cada máquina con su historial de servicio, su garantía y su próximo mantenimiento.');
    if (!ms.length) return h + vacio('Todavía no hay máquinas registradas', 'Cuando dejes tu máquina en el taller aparecerá aquí.');
    return h + '<div class="mt-maqs">' + ms.map((m, i) => {
      const sl = slug(m.marca), d = m.proximo ? dias(m.proximo) : null, gd = m.garantia ? dias(m.garantia) : null;
      return '<article class="mt-maq"><div class="mt-maq-cab">' + (LOGOS.has(sl) ? '<img class="mt-maq-logo" src="../brands-web/' + esc(sl) + '.webp" alt="' + esc(m.marca) + '" loading="lazy">' : '<span class="mt-maq-logo sin" aria-hidden="true">' + esc((m.marca || '?').slice(0, 2).toUpperCase()) + '</span>') +
        '<div><h3>' + esc(maqNom(m)) + '</h3><small>' + m.notas.length + (m.notas.length === 1 ? ' servicio' : ' servicios') + '</small></div></div><dl>' +
        (m.enTaller ? '<div><dt>Ahora</dt><dd>' + estTag(m.enTaller.estado) + '</dd></div>' : '') +
        '<div><dt>Último servicio</dt><dd>' + (m.ultimo ? esc(fecha(m.ultimo)) : 'Sin servicios') + '</dd></div>' +
        '<div><dt>Garantía</dt><dd>' + (m.garantia ? 'Vigente hasta el ' + esc(fecha(m.garantia, { day: 'numeric', month: 'short' })) + (gd != null ? ' (' + gd + ' día' + (gd === 1 ? '' : 's') + ')' : '') : 'Sin garantía vigente') + '</dd></div>' +
        '<div><dt>Mantenimiento</dt><dd' + (d != null && d < 30 ? ' class="mt-pronto"' : '') + '>' + (m.proximo ? (d < 0 ? 'Ya le toca' : esc(fecha(m.proximo, { month: 'long', year: 'numeric' }))) : 'Después de su primer servicio') + '</dd></div></dl>' +
        '<div class="mt-maq-acc"><a class="btn mt-wa" href="' + esc(wa('Hola, soy ' + nombreCorto() + '. Quiero agendar ' + (m.proximo ? 'el mantenimiento' : 'una revisión') + ' de mi ' + maqNom(m) + '.')) + '" target="_blank" rel="noopener"><svg class="i"><use href="#i-wa"/></svg>Agendar</a>' +
        (m.notas.length ? '<button class="btn mt-sec-btn" data-ir="notas" data-maq="' + i + '">Ver notas</button>' : '') + '<button class="btn mt-sec-btn" data-ir="catalogo" data-mias="1">Piezas para ella</button></div></article>';
    }).join('') + '</div>';
  }

  function vNotas() {
    const ns = (S.d.notas || []).slice(), deuda = ns.reduce((a, n) => a + resta(n), 0);
    let h = titulo('Mis notas', deuda > 0 ? 'Saldo por pagar: <b class="mt-num">' + money(deuda) + '</b>' : 'Todas tus notas están pagadas.');
    if (!ns.length) return h + vacio('Todavía no hay notas', 'Cada servicio o compra en el taller queda guardado aquí.');
    return h + '<div class="mt-notas">' + ns.map(n => {
      const ab = !!S.abierta[n.folio], r = resta(n);
      const items = (n.maquinas || []).map(m => '<div class="mt-renglon"><span class="m">' + esc(maqNom(m)) + '</span></div>' + (m.items || []).map(renglon).join('')).join('') +
        ((n.sueltos || []).length ? '<div class="mt-renglon"><span class="m">Productos</span></div>' + n.sueltos.map(renglon).join('') : '');
      return '<div class="mt-nota-f"><button type="button" data-folio="' + esc(n.folio) + '" aria-expanded="' + ab + '"><span><span class="fol">' + esc(n.folio) + '</span><br><span class="sub">' + esc(fecha(n.fecha)) + '</span></span>' +
        '<span class="der"><span class="mt-num">' + money(n.total) + '</span><br>' + (r > 0 ? '<span class="sub">Resta ' + money(r) + '</span>' : '<span class="sub">Pagada</span>') + '</span>' +
        '<span>' + estTag(n.estado) + (n.estado === 'proceso' && n.entrega_fecha ? '<span class="sub">Entrega estimada: ' + esc(fecha(n.entrega_fecha, { weekday: 'long', day: 'numeric', month: 'long' })) + '</span>' : '') +
        (n.estado === 'garantia_vigente' ? '<span class="sub">Hasta el ' + esc(fecha(n.garantia_vence)) + '</span>' : '') + '</span></button>' +
        (ab ? '<div class="mt-nota-det">' + items + '<div class="mt-renglon tot"><span>Total</span><span class="mt-num">' + money(n.total) + '</span></div>' +
          '<div class="mt-renglon"><span>Abonos</span><span class="mt-num">' + money(pagado(n)) + '</span></div><div class="mt-renglon"><span>' + (r > 0 ? 'Resta' : 'Pagada') + '</span><span class="mt-num">' + (r > 0 ? money(r) : 'Sí') + '</span></div>' +
          (n.qr && /^[A-Za-z0-9_-]{24,64}$/.test(n.qr) && okUrl(C.seguimiento) ? '<p><a class="mt-link" href="' + esc(C.seguimiento + encodeURIComponent(n.qr)) + '" target="_blank" rel="noopener">Ver seguimiento, fotos y garantía</a></p>' : '') + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  const renglon = i => '<div class="mt-renglon"><span>' + ((+i.cant || 1) > 1 ? esc(i.cant) + ' × ' : '') + esc(i.desc) + '</span><span class="mt-num">' + money((+i.cant || 1) * (+i.precio || 0)) + '</span></div>';

  function vCatalogo() {
    let h = titulo('Catálogo para cotizar', 'Precios de referencia para clientes. Arma tu cotización y envíala por WhatsApp; te confirmamos precio, existencia y tiempo. Te recomendamos traer tu máquina para revisarla.');
    if (!S.cat) { cargarCatalogo(); return h + '<p class="mt-nota">Cargando catálogo…</p>'; }
    const F = [['todo', 'Todo'], ['mias', 'Para mis máquinas'], ['S', 'Servicios'], ['R', 'Refacciones'], ['A', 'Accesorios'], ['fav', 'Guardados']];
    h += '<div class="mt-filtros" role="group" aria-label="Filtrar catálogo">' + F.map(f => '<button type="button" data-filtro="' + f[0] + '" aria-pressed="' + (S.filtro === f[0]) + '">' + f[1] + '</button>').join('') + '</div>' +
      '<label><span class="vh">Buscar en el catálogo</span><input class="mt-buscar" id="q" type="search" placeholder="Buscar por nombre o código" value="' + esc(S.q) + '" autocomplete="off"></label>';
    const q = norm(S.q);
    let l = S.cat.filter(x => (S.filtro === 'todo' || (S.filtro === 'fav' ? x.fav : S.filtro === 'mias' ? (esMio(x.compatibles) || x.tipo === 'S') : x.tipo === S.filtro)) && (!q || norm(x.descripcion + ' ' + x.codigo + ' ' + (x.compatibles || []).join(' ')).includes(q)));
    l.sort((a, b) => (esMio(b.compatibles) - esMio(a.compatibles)) || String(a.descripcion).localeCompare(String(b.descripcion)));
    if (!l.length) return h + vacio(S.filtro === 'fav' ? 'Aún no guardas nada' : 'Sin resultados', S.filtro === 'fav' ? 'Toca «Guardar» en un artículo para tenerlo a la mano.' : S.filtro === 'mias' ? 'Aún no hay piezas marcadas para tus máquinas. Pregúntanos por WhatsApp.' : 'Prueba con otra palabra.');
    return h + '<ul class="mt-arts">' + l.map(x => {
      const en = S.cot[x.codigo];
      return '<li class="mt-art"><div><span class="cod">' + esc(TIPO[x.tipo] || '') + ' ' + esc(x.codigo) + '</span><h3>' + esc(x.descripcion) + '</h3>' +
        ((x.compatibles || []).length ? '<span class="compat">' + (esMio(x.compatibles) ? 'Compatible con tu máquina. Para ' : 'Para ') + esc(x.compatibles.join(', ')) + '</span>' : '') + '</div>' +
        '<div class="der"><span class="precio mt-num">' + (+x.precio > 0 ? money(x.precio) : 'Cotizar') + '</span><div class="acc">' +
        '<button type="button" data-fav="' + esc(x.codigo) + '" class="' + (x.fav ? 'on' : '') + '" aria-pressed="' + !!x.fav + '">' + (x.fav ? 'Guardado' : 'Guardar') + '</button>' +
        '<button type="button" data-add="' + esc(x.codigo) + '" class="' + (en ? 'on' : '') + '">' + (en ? 'En cotización (' + en + ')' : 'Agregar') + '</button></div></div></li>';
    }).join('') + '</ul><p class="mt-ref">Precios de referencia; pueden cambiar. El precio final se confirma en el taller.</p>';
  }
  async function cargarCatalogo() {
    try { const r = await conSesion('portal_catalogo'); S.cat = (r && r.items) || []; } catch (e) { S.cat = S.cat || []; }
    if (S.vista === 'catalogo') pintar();
    pintarCot();
  }

  function pintarCot() {
    const cods = Object.keys(S.cot).filter(k => S.cot[k] > 0), box = $('#cot'), barra = $('#cot-barra');
    const n = cods.reduce((a, k) => a + S.cot[k], 0);
    barra.hidden = !n || !box.hidden; $('#cot-n').textContent = n;
    if (!n) { box.hidden = true; return; }
    if (box.hidden) return;
    const art = k => (S.cat || []).find(x => x.codigo === k) || { codigo: k, descripcion: k, precio: 0 };
    const tot = cods.reduce((a, k) => a + S.cot[k] * (+art(k).precio || 0), 0);
    box.innerHTML = '<h2 id="cot-t">Tu cotización</h2><table><tbody>' + cods.map(k => {
      const x = art(k);
      return '<tr><td><label><span class="vh">Cantidad de ' + esc(x.descripcion) + '</span><select data-cant="' + esc(k) + '">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => '<option' + (v === S.cot[k] ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label></td>' +
        '<td>' + esc(x.descripcion) + '<br><small class="mt-nota">' + esc(k) + '</small></td><td class="mt-num" style="text-align:right">' + (+x.precio > 0 ? money(S.cot[k] * x.precio) : '—') + '<br><button class="x" type="button" data-quitar="' + esc(k) + '">Quitar</button></td></tr>';
    }).join('') + '</tbody></table><div class="mt-renglon tot"><span>Total de referencia</span><span class="mt-num">' + money(tot) + '</span></div>' +
      '<p class="mt-nota">Se confirma en el taller. No se guarda: se envía como mensaje.</p>' +
      '<div class="mt-filas"><a class="btn mt-wa mt-ancho" href="' + esc(wa(mensajeCot(cods, art, tot))) + '" target="_blank" rel="noopener"><svg class="i"><use href="#i-wa"/></svg>Enviar por WhatsApp</a>' +
      '<button class="mt-link" type="button" id="cot-cerrar">Seguir viendo</button><button class="mt-link" type="button" id="cot-vaciar">Vaciar</button></div>';
  }
  function mensajeCot(cods, art, tot) {
    const ms = maquinas().map(maqNom);
    return 'Hola, soy ' + (S.d ? S.d.cliente.nombre : '') + '. Desde Mi Taller quiero cotizar:\n\n' +
      cods.map(k => S.cot[k] + ' × ' + art(k).descripcion + ' (' + k + ')').join('\n') +
      '\n\nTotal de referencia: ' + money(tot) + (ms.length ? '\nMis máquinas: ' + ms.join(', ') : '') +
      '\n\nRef: COT T' + (S.d ? dig(S.d.cliente.telefono) : '') + ' ' + cods.map(k => k + 'x' + S.cot[k]).join(' ');
  }
  const guardarCot = () => { store.set('mt_cot', S.cot); pintarCot(); };

  function vAprende() {
    let h = titulo('Aprende', 'Videos y consejos del taller para usar y cuidar tu máquina.');
    if (!S.vid) { cargarVideos(); return h + '<p class="mt-nota">Cargando…</p>'; }
    const mias = marcasMias();
    let l = S.vid.slice();
    if (S.soloMias) l = l.filter(v => !(v.marcas || []).length || v.marcas.some(m => mias.has(norm(m))));
    h += (mias.size ? '<div class="mt-filtros"><button type="button" data-solo="0" aria-pressed="' + !S.soloMias + '">Todos</button><button type="button" data-solo="1" aria-pressed="' + S.soloMias + '">Para mis máquinas</button></div>' : '');
    if (!l.length) return h + vacio('Pronto habrá videos aquí', 'El taller está preparando contenidos para ti.');
    return h + '<div class="mt-videos">' + l.map(v => '<button type="button" class="mt-vid" data-vid="' + esc(v.id) + '"><div class="por">' + (portadaDe(v) ? '<img src="' + esc(portadaDe(v)) + '" alt="" loading="lazy">' : '') + '<span>' + esc(PLAT[v.plataforma] || 'Enlace') + '</span></div>' +
      '<h3>' + esc(v.titulo) + '</h3>' + (v.descripcion ? '<p>' + esc(v.descripcion) + '</p>' : '') + '</button>').join('') + '</div>';
  }
  const portadaDe = v => okUrl(v.portada) ? v.portada : (/^[A-Za-z0-9_-]{6,20}$/.test(idYT(v.url)) ? 'https://i.ytimg.com/vi/' + idYT(v.url) + '/hqdefault.jpg' : '');
  async function cargarVideos() {
    try { const r = await conSesion('portal_contenidos'); S.vid = (r && r.items) || []; } catch (e) { S.vid = S.vid || []; }
    if (S.vista === 'aprende') pintar();
  }
  function idYT(u) { try { const x = new URL(u); if (/(^|\.)youtu\.be$/.test(x.hostname)) return x.pathname.slice(1).split('/')[0]; if (!/(^|\.)youtube\.com$/.test(x.hostname)) return ''; if (x.searchParams.get('v')) return x.searchParams.get('v'); const m = x.pathname.match(/\/(shorts|embed|live)\/([A-Za-z0-9_-]{6,20})/); return m ? m[2] : ''; } catch (e) { return ''; } }
  function abrirVideo(v) {
    const id = idYT(v.url);
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
      $('#video-in').innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(id) + '?autoplay=1&rel=0" title="' + esc(v.titulo) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      $('#video').showModal();
    } else if (okUrl(v.url)) window.open(v.url, '_blank', 'noopener');
  }
  $('#video-x').addEventListener('click', () => $('#video').close());
  $('#video').addEventListener('close', () => { $('#video-in').innerHTML = ''; });

  function vPerfil() {
    const c = S.d.cliente;
    const oscuro = (document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    return titulo('Mi perfil') + '<dl class="mt-datos"><div><dt>Nombre</dt><dd>' + esc(c.nombre) + '</dd></div><div><dt>Número</dt><dd class="mt-num">' + esc(telF(c.telefono)) + '</dd></div>' +
      (c.desde ? '<div><dt>Cliente desde</dt><dd>' + esc(c.desde) + '</dd></div>' : '') + '</dl>' +
      '<p class="mt-nota" style="margin-top:10px">¿Algún dato está mal? <a href="' + esc(wa('Hola, soy ' + c.nombre + '. Quiero corregir mis datos de Mi Taller.')) + '" target="_blank" rel="noopener">Avísanos por WhatsApp</a>.</p>' +
      '<h2 class="mt-sec">Sugerencias</h2><form id="f-sug" class="mt-campo" novalidate><label class="mt-campo">¿Qué podemos mejorar o qué te gustaría encontrar aquí?<textarea id="sug" maxlength="500" required></textarea></label>' +
      '<p class="mt-error" id="sug-msg" role="status"></p><button class="btn" type="submit">Enviar sugerencia</button></form>' +
      '<h2 class="mt-sec">Esta app</h2><div class="mt-filas"><button class="btn mt-sec-btn" type="button" id="b-modo">' + (oscuro ? 'Modo claro' : 'Modo oscuro') + '</button>' +
      (instalar ? '<button class="btn mt-sec-btn" type="button" id="b-instalar">Instalar en este teléfono</button>' : '') +
      '<button class="btn mt-sec-btn" type="button" id="b-salir">Cerrar sesión</button></div>' +
      '<p class="mt-nota" style="margin-top:14px">Tu PIN es personal. Si crees que alguien más lo conoce, pide uno nuevo al taller.</p>' +
      '<h2 class="mt-sec">Privacidad</h2><p class="mt-nota">Puedes pedir ver, corregir o borrar tus datos, o dejar de recibir avisos, por WhatsApp. ' +
      '<a href="' + esc(wa('Hola, soy ' + c.nombre + '. Quiero hacer una solicitud sobre mis datos personales.')) + '" target="_blank" rel="noopener">Hacer una solicitud</a></p>' +
      '<div class="mt-filas"><a class="mt-link" href="../aviso-de-privacidad.html">Aviso de privacidad</a><a class="mt-link" href="../terminos.html">Términos y condiciones</a></div>';
  }

  /* ── Navegación ── */
  const VISTAS = { inicio: vInicio, maquinas: vMaquinas, notas: vNotas, catalogo: vCatalogo, aprende: vAprende, perfil: vPerfil };
  function pintar() {
    if (!S.d) return;
    const v = VISTAS[S.vista] ? S.vista : 'inicio';
    $('#vista').innerHTML = VISTAS[v]();
    document.querySelectorAll('.mt-nav a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#cab-yo').textContent = nombreCorto() || 'Perfil';
    pintarCot();
  }
  function ir(v, sinScroll) {
    S.vista = VISTAS[v] ? v : 'inicio';
    $('#cot').hidden = true;
    if (location.hash.slice(1) !== S.vista) history.replaceState(null, '', '#' + S.vista);
    pintar(); if (!sinScroll) { window.scrollTo(0, 0); $('#vista').focus({ preventScroll: true }); }
    if (S.vista === 'inicio') marcarLeidos();
  }
  function marcarLeidos() {
    (S.d.avisos || []).filter(a => !a.leido).forEach(a => { conSesion('portal_aviso_leido', { p_aviso: a.id }).then(() => { a.leido = true; }).catch(() => { }); });
  }
  window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (S.d && h !== S.vista) ir(h); });

  document.addEventListener('click', e => {
    const t = e.target;
    const navA = t.closest('.mt-nav a'); if (navA) { e.preventDefault(); history.pushState(null, '', '#' + navA.dataset.v); ir(navA.dataset.v); return; }
    const irB = t.closest('[data-ir]'); if (irB) { if (irB.dataset.mias) { S.filtro = 'mias'; } history.pushState(null, '', '#' + irB.dataset.ir); ir(irB.dataset.ir); return; }
    const fol = t.closest('[data-folio]'); if (fol) { S.abierta[fol.dataset.folio] = !S.abierta[fol.dataset.folio]; pintar(); return; }
    const fi = t.closest('[data-filtro]'); if (fi) { S.filtro = fi.dataset.filtro; pintar(); return; }
    const so = t.closest('[data-solo]'); if (so) { S.soloMias = so.dataset.solo === '1'; pintar(); return; }
    const ad = t.closest('[data-add]'); if (ad) { const k = ad.dataset.add; S.cot[k] = Math.min(10, (S.cot[k] || 0) + 1); guardarCot(); if (S.vista === 'catalogo') pintar(); return; }
    const fv = t.closest('[data-fav]'); if (fv) {
      const x = (S.cat || []).find(y => y.codigo === fv.dataset.fav); if (!x) return;
      const nuevo = !x.fav; x.fav = nuevo; pintar();
      conSesion('portal_favorito', { p_codigo: x.codigo, p_si: nuevo }).then(r => { if (!r || !r.ok) { x.fav = !nuevo; pintar(); } }).catch(() => { x.fav = !nuevo; pintar(); });
      return;
    }
    const vd = t.closest('[data-vid]'); if (vd) { const v = (S.vid || []).find(y => String(y.id) === vd.dataset.vid); if (v) abrirVideo(v); return; }
    const qt = t.closest('[data-quitar]'); if (qt) { delete S.cot[qt.dataset.quitar]; guardarCot(); if (S.vista === 'catalogo') pintar(); return; }
    if (t.closest('#cot-barra')) { $('#cot').hidden = false; pintarCot(); const s = $('#cot select'); if (s) s.focus(); return; }
    if (t.closest('#cot-cerrar')) { $('#cot').hidden = true; pintarCot(); return; }
    if (t.closest('#cot-vaciar')) { S.cot = {}; $('#cot').hidden = true; guardarCot(); if (S.vista === 'catalogo') pintar(); return; }
    if (t.closest('#b-salir')) { salir(false); return; }
    if (t.closest('#b-modo')) {
      const r = document.documentElement, d = (r.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) !== 'dark';
      r.setAttribute('data-theme', d ? 'dark' : 'light');
      try { const l = JSON.parse(localStorage.getItem('ts_look') || '{}'); l.modo = d ? 'oscuro' : 'claro'; localStorage.setItem('ts_look', JSON.stringify(l)); } catch (x) { }
      $('meta[name=theme-color]').setAttribute('content', d ? '#0a1229' : '#1f46b3'); pintar(); return;
    }
    if (t.closest('#b-instalar') && instalar) { instalar.prompt(); instalar.userChoice.finally(() => { instalar = null; pintar(); }); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; const p = e.target.selectionStart; pintar(); const q = $('#q'); if (q) { q.focus(); try { q.setSelectionRange(p, p); } catch (x) { } } } });
  document.addEventListener('change', e => { const s = e.target.closest('[data-cant]'); if (s) { S.cot[s.dataset.cant] = Math.max(1, Math.min(10, +s.value || 1)); guardarCot(); } });
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'f-sug') return; e.preventDefault();
    const tx = $('#sug').value.trim(), msg = $('#sug-msg'), b = e.target.querySelector('button');
    if (!tx) { msg.textContent = 'Escribe tu sugerencia.'; return; }
    b.disabled = true;
    try {
      const r = await conSesion('portal_sugerencia', { p_texto: tx.slice(0, 500) });
      if (r && r.ok) { $('#sug').value = ''; msg.textContent = '¡Gracias! El taller la leerá pronto.'; }
      else msg.textContent = r && r.error === 'limite' ? 'Ya enviaste varias hoy. Inténtalo mañana.' : 'No se pudo enviar.';
    } catch (x) { msg.textContent = 'No se pudo enviar. Revisa tu internet.'; }
    b.disabled = false;
  });

  let instalar = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalar = e; if (S.vista === 'perfil') pintar(); });

  /* ── Arranque ── */
  async function arrancar() {
    $('#entrada').hidden = true; $('#app').hidden = false;
    $('#vista').innerHTML = '<p class="mt-nota">Cargando tu información…</p>';
    try {
      const r = await conSesion('portal_datos');
      if (!r || !r.ok) throw new Error('datos');
      S.d = r; S.cat = null; S.vid = null;
      ir(location.hash.slice(1) || 'inicio', true);
      if (Object.keys(S.cot).length) cargarCatalogo();
    } catch (e) {
      if (!S.ses) return;
      $('#vista').innerHTML = '<div class="mt-vacio"><strong>No pudimos cargar tu información</strong>Revisa tu internet. <button class="mt-link" type="button" id="b-reint">Intentar de nuevo</button></div>';
      const b = $('#b-reint'); if (b) b.onclick = arrancar;
    }
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  if (S.ses && S.ses.sesion) arrancar(); else mostrarEntrada();
})();
