/* style.js — modo claro/oscuro y estilos del sitio de El Tallercito.
   Solo guarda en este equipo (localStorage) la elección de apariencia; no envía nada a ningún lado. */
(function () {
  'use strict';
  var KEY = 'ts_look';
  var ESTILOS = [
    { id: 'fachada', n: 'Fachada', d: 'El azul y el rojo del frente del local.', c: ['#0B2A9A', '#FFFFFF', '#D2232A'] },
    { id: 'patronaje', n: 'Patronaje', d: 'Papel de patrón con cuadrícula y puntada.', c: ['#16335F', '#E8EEF4', '#B4382F'] },
    { id: 'bordado', n: 'Bordado', d: 'Lino crudo, hilo carmesí y verde botella.', c: ['#7A1F2B', '#EFE7D8', '#2F5D50'] },
    { id: 'hierro', n: 'Hierro', d: 'Fundición negra de máquina antigua y dorado.', c: ['#1C1C1B', '#E4E2DC', '#E9C46A'] },
    { id: 'cinta', n: 'Cinta métrica', d: 'Amarillo de cinta, trazo grueso y sombra dura.', c: ['#F5C518', '#F1F0EA', '#111111'] }
  ];
  var root = document.documentElement, mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function leer() { try { var v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { texto: ['clasica','taller'].indexOf(v.texto) >= 0 ? v.texto : 'legible', btn: ['suave','costura'].indexOf(v.btn) >= 0 ? v.btn : 'recto', modo: ['claro', 'oscuro'].indexOf(v.modo) >= 0 ? v.modo : 'auto', skin: ESTILOS.some(function (e) { return e.id === v.skin; }) ? v.skin : 'fachada' }; } catch (e) { return { modo: 'auto', skin: 'fachada', texto: 'legible', btn: 'recto' }; } }
  function guardar(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) { } }
  var L = leer();
  function oscuro() { return L.modo === 'oscuro' || (L.modo === 'auto' && !!(mq && mq.matches)); }
  function aplicar(animar) {
    if (animar) { root.classList.add('fade-theme'); clearTimeout(aplicar.t); aplicar.t = setTimeout(function () { root.classList.remove('fade-theme'); }, 450); }
    root.setAttribute('data-theme', oscuro() ? 'dark' : 'light');
    if (L.texto === 'legible') root.removeAttribute('data-texto'); else root.setAttribute('data-texto', L.texto);
    if (L.btn === 'recto') root.removeAttribute('data-btn'); else root.setAttribute('data-btn', L.btn);
    var ob = document.querySelectorAll('.opt button'); for (var k = 0; k < ob.length; k++) ob[k].setAttribute('aria-pressed', (ob[k].dataset.k === 'texto' ? L.texto : L.btn) === ob[k].dataset.v ? 'true' : 'false');
    if (L.skin === 'fachada') root.removeAttribute('data-skin'); else root.setAttribute('data-skin', L.skin);
    var m = document.querySelector('meta[name="theme-color"]');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
    m.content = (getComputedStyle(root).getPropertyValue('--head') || '#0B2A9A').trim();
    var sw = document.getElementById('modesw'); if (sw) { sw.setAttribute('aria-checked', oscuro() ? 'true' : 'false'); sw.title = oscuro() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'; }
    var bs = document.querySelectorAll('.sty'); for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].dataset.s === L.skin ? 'true' : 'false');
  }
  aplicar(false);
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (L.modo === 'auto') aplicar(true); });

  var SUN = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>';
  var MOON = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/></svg>';
  var PAL = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.6-2-.5-1.2.2-2.4 1.6-2.4H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg>';

  function montar() {
    var r1 = document.querySelector('.top-r1'); if (!r1 || document.getElementById('top-ctl')) return;
    var w = document.createElement('div'); w.className = 'top-ctl'; w.id = 'top-ctl';
    w.innerHTML =
      '<button type="button" class="ctl modesw" id="modesw" role="switch" aria-checked="false" aria-label="Modo oscuro">' + SUN.replace('class="i"', 'class="i sun"') + MOON.replace('class="i"', 'class="i moon"') +
      '<span class="knob"><span class="k-sun">' + SUN + '</span><span class="k-moon">' + MOON + '</span></span></button>' +
      '<button type="button" class="ctl" id="stybtn" aria-haspopup="true" aria-expanded="false" aria-controls="stylepop" aria-label="Elegir estilo del sitio" title="Estilo del sitio">' + PAL + '</button>' +
      '<div class="stylepop" id="stylepop" role="group" aria-label="Estilos del sitio" hidden><h2>Estilo del sitio</h2>' +
      ESTILOS.map(function (e) { return '<button type="button" class="sty" data-s="' + e.id + '" aria-pressed="false"><span class="sw">' + e.c.map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span><span><b>' + e.n + '</b><small>' + e.d + '</small></span></button>'; }).join('') + '<p class="stygrp">Letra del texto</p><div class="opt">' +
      [['legible','Legible'],['clasica','Clásica'],['taller','Taller']].map(function (o) { return '<button type="button" class="o-' + o[0] + '" data-k="texto" data-v="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<p class="stygrp">Botones</p><div class="opt">' +
      [['recto','Rectos'],['costura','Con costura'],['suave','Suaves']].map(function (o) { return '<button type="button" data-k="btn" data-v="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>'; }).join('') + '</div></div>';
    var cart = document.getElementById('top-cart'); r1.insertBefore(w, cart || null);
    var pop = document.getElementById('stylepop'), btn = document.getElementById('stybtn');
    function abrir(v) { pop.hidden = !v; btn.setAttribute('aria-expanded', v ? 'true' : 'false'); if (v) { var on = pop.querySelector('[aria-pressed="true"]'); if (on) on.focus(); } }
    document.getElementById('modesw').addEventListener('click', function () { L.modo = oscuro() ? 'claro' : 'oscuro'; guardar(L); aplicar(true); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); abrir(pop.hidden); });
    pop.addEventListener('click', function (e) { var o = e.target.closest('.opt button'); if (o) { L[o.dataset.k] = o.dataset.v; guardar(L); aplicar(true); return; } var b = e.target.closest('.sty'); if (!b) return; L.skin = b.dataset.s; guardar(L); aplicar(true); });
    document.addEventListener('click', function (e) { if (!pop.hidden && !w.contains(e.target)) abrir(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) { abrir(false); btn.focus(); } });
    aplicar(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
})();
