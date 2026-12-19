/* El Tallercito: movimiento que responde a lo que hace la persona.
   Sin dependencias. Solo anima transform y opacity, y respeta "reducir movimiento" del teléfono.
   style.js avisa con eventos: tallercito:nota (se agregó o quitó algo) y tallercito:filtro (cambió la lista). */
{
const $ = (s, r = document) => r.querySelector(s);
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const reinicia = (el, clase) => { if (!el) return; el.classList.remove(clase); void el.offsetWidth; el.classList.add(clase); };

/* 1. Desfile de logotipos. Velocidad constante sin importar el ancho de pantalla */
const LOGOS = [['REACH', 'reach'], ['Dinnek', 'dinnek'], ['Brother', 'brother'], ['Singer', 'singer'], ['Janome', 'janome'], ['Juki', 'juki'], ['Pfaff', 'pfaff'], ['Bernina', 'bernina'], ['Zoje', 'zoje'], ['Yamata', 'yamata'], ['Liberty', 'liberty'], ['Hoseki', 'hoseki'], ['Toyama', 'toyama'], ['Tokina', 'tokina'], ['Yamato', 'yamato']];
const D = {"bernina": [360, 89], "brother": [360, 112], "dinnek": [264, 160], "hoseki": [360, 128], "janome": [360, 160], "juki": [360, 100], "liberty": [360, 101], "pfaff": [360, 128], "reach": [360, 121], "singer": [360, 111], "tokina": [360, 112], "toyama": [360, 103], "yamata": [360, 95], "yamato": [360, 103], "zoje": [347, 160]};
const pista = $('#desfile-pista');
if (pista) {
  const tira = LOGOS.map(([n, f]) => '<span class="desfile-logo"><img src="brands-web/' + f + '.webp" width="' + Math.round(D[f][0] * 28 / D[f][1]) + '" height="28" alt="' + n + '" decoding="async"></span>').join('');
  pista.innerHTML = tira + tira;
  const ritmo = () => {
    const mitad = pista.scrollWidth / 2;
    if (mitad > 0) pista.style.setProperty('--duracion', Math.round(mitad / 60) + 's'); // unos 60 px por segundo
  };
  addEventListener('load', ritmo);
  addEventListener('resize', ritmo);
  ritmo();
}

/* 2. La nota responde al agregar o quitar */
document.addEventListener('tallercito:nota', e => {
  const { cod, agregado } = e.detail || {};
  document.querySelectorAll('[data-add="' + CSS.escape(cod || '') + '"]').forEach(b => reinicia(b, agregado ? 'pop' : 'suelta'));
  reinicia($('#barra-n'), 'salta');
  reinicia($('#nota-t'), 'marca');
});

/* 3. Al filtrar o buscar, la lista entra con un fundido corto */
document.addEventListener('tallercito:filtro', () => reinicia($('#arts'), 'refresca'));

/* 4. Sección activa en el menú */
const enlaces = [...document.querySelectorAll('.cab-nav a')];
const secciones = enlaces.map(a => $(a.getAttribute('href'))).filter(Boolean);
if ('IntersectionObserver' in window && secciones.length) {
  const vigia = new IntersectionObserver(entradas => {
    entradas.forEach(en => {
      if (!en.isIntersecting) return;
      enlaces.forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + en.target.id));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  secciones.forEach(s => vigia.observe(s));
}

/* 5. Cambio de tema suave (la preferencia ya la guarda style.js) */
const modo = $('#modo');
if (modo) modo.addEventListener('click', () => {
  if (quieto.matches) return;
  const raiz = document.documentElement;
  raiz.classList.add('tema-anim');
  setTimeout(() => raiz.classList.remove('tema-anim'), 450);
}, true);

/* 6. Visor de fotos de la historia: teclado, botones y deslizar con el dedo */
const visor = $('#visor');
const fotos = [...document.querySelectorAll('.hist figure')].map(f => ({ img: f.querySelector('img'), txt: f.querySelector('figcaption'), btn: f.querySelector('.ampliar') })).filter(f => f.img && f.btn);
if (visor && fotos.length && typeof visor.showModal === 'function') {
  let i = 0, origen = null;
  const muestra = n => {
    i = (n + fotos.length) % fotos.length;
    const f = fotos[i];
    $('#visor-img').src = f.img.currentSrc || f.img.src;
    $('#visor-img').alt = f.img.alt;
    $('#visor-txt').textContent = f.txt ? f.txt.textContent : '';
    $('#visor-n').textContent = (i + 1) + ' de ' + fotos.length;
    reinicia($('#visor-img'), 'entra');
  };
  fotos.forEach((f, n) => f.btn.addEventListener('click', () => { origen = f.btn; muestra(n); visor.showModal(); }));
  $('#visor-ant').addEventListener('click', () => muestra(i - 1));
  $('#visor-sig').addEventListener('click', () => muestra(i + 1));
  $('#visor-x').addEventListener('click', () => visor.close());
  visor.addEventListener('click', e => { if (e.target === visor) visor.close(); });
  visor.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') muestra(i - 1); if (e.key === 'ArrowRight') muestra(i + 1); });
  visor.addEventListener('close', () => { if (origen) origen.focus(); });
  let x0 = null;
  visor.addEventListener('pointerdown', e => { x0 = e.clientX; });
  visor.addEventListener('pointerup', e => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) muestra(i + (dx < 0 ? 1 : -1)); });
}
}
