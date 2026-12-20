// Hop Limit: el motor del juego. Maneja la cola de paquetes, el puntaje,
// las pantallas, el sonido y los efectos. Los niveles y las reglas del
// router están en juego-niveles.js.

const CAPACIDAD = 6;
const CLAVE = 'hoplimit';

const $ = (id) => document.getElementById(id);
const campo = $('campo');
const pantalla = $('pantalla');
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, clase = '', texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

const fmt = (n) => Math.round(n).toLocaleString('es-AR');

const TRAZOS = {
  pausa: '<path d="M9 5v14M15 5v14"/>',
  sonido: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mudo: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>',
  corazon: '<path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3 5 6.3 5c2 0 3.2 1.1 3.9 2.2L12 9.5l1.8-2.3C14.5 6.1 15.7 5 17.7 5 21 5 22.7 8.4 21.2 11.4 19 15.6 12 20 12 20z"/>',
  jugar: '<path d="M7 4.5v15l12.5-7.5z"/>',
  ayuda: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .8-1 1.5v.4M12 17h.01"/>',
  infinito: '<path d="M8 15.5c-2 0-3.5-1.6-3.5-3.5S6 8.5 8 8.5c3.5 0 4.5 7 8 7 2 0 3.5-1.6 3.5-3.5S18 8.5 16 8.5c-3.5 0-4.5 7-8 7z"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const icono = (nombre) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TRAZOS[nombre]}</svg>`;

// ---------- Progreso guardado ----------

const progreso = (() => {
  const base = { desbloqueado: 1, niveles: [], infinito: 0, sonido: true };
  try { return { ...base, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return base; }
})();
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(progreso)); } catch { /* sin almacenamiento */ } };
const totalEstrellas = () => progreso.niveles.reduce((s, n) => s + (n ? n.estrellas : 0), 0);

// ---------- Sonido (sintetizado, sin archivos) ----------

const Sonido = {
  ctx: null,
  activar() {
    if (!this.ctx) { try { this.ctx = new AudioContext(); } catch { return; } }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },
  tono(freq, dur = 0.12, tipo = 'sine', vol = 0.12, hasta = null, demora = 0) {
    if (!progreso.sonido || !this.ctx) return;
    const t = this.ctx.currentTime + demora;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  },
  bien(racha) {
    const f = 540 * 2 ** (Math.min(racha, 16) / 24);
    this.tono(f, 0.09, 'triangle', 0.11);
    this.tono(f * 1.5, 0.14, 'triangle', 0.09, null, 0.055);
  },
  mal() { this.tono(170, 0.3, 'sawtooth', 0.07, 80); this.tono(120, 0.3, 'square', 0.04, 70); },
  perdido() { this.tono(520, 0.4, 'square', 0.05, 110); },
  llega() { this.tono(1500, 0.035, 'sine', 0.025); },
  alarma() { this.tono(880, 0.08, 'square', 0.035); this.tono(660, 0.08, 'square', 0.035, null, 0.09); },
  combo() { [660, 880, 1320].forEach((f, i) => this.tono(f, 0.12, 'triangle', 0.08, null, i * 0.06)); },
  nivel() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tono(f, 0.22, 'triangle', 0.1, null, i * 0.09)); },
  fin() { [440, 349, 262, 196].forEach((f, i) => this.tono(f, 0.32, 'triangle', 0.09, null, i * 0.16)); },
  click() { this.tono(820, 0.04, 'sine', 0.045); },
};

function alternarSonido() {
  progreso.sonido = !progreso.sonido;
  guardar();
  Sonido.activar();
  Sonido.click();
  dibujarBotonSonido();
}
function dibujarBotonSonido() {
  document.querySelectorAll('.boton-sonido').forEach((b) => {
    b.innerHTML = icono(progreso.sonido ? 'sonido' : 'mudo');
    b.title = progreso.sonido ? 'Silenciar (M)' : 'Activar sonido (M)';
  });
}

// ---------- Efectos: fondo con tráfico y partículas ----------

const fx = (() => {
  const capa = $('fx');
  const ctx = capa.getContext('2d');
  const fondo = $('fondo');
  const ctxF = fondo.getContext('2d');
  const COLORES = ['#5b8cff', '#8b7bff', '#2fd3c0', '#e25dd3'];
  let w = 0;
  let h = 0;
  let lineas = [];
  let parts = [];

  const nuevaLinea = (alAzar) => ({
    x: alAzar ? Math.random() * w : -60,
    y: Math.random() * h,
    v: 30 + Math.random() * 90,
    largo: 14 + Math.random() * 50,
    a: 0.06 + Math.random() * 0.16,
    c: elegir(COLORES),
  });

  function medir() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    w = innerWidth;
    h = innerHeight;
    for (const [c, x] of [[capa, ctx], [fondo, ctxF]]) {
      c.width = w * dpr;
      c.height = h * dpr;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    lineas = Array.from({ length: Math.round((w * h) / 22000) }, () => nuevaLinea(true));
  }

  function explotar(x, y, color, cantidad = 22) {
    for (let i = 0; i < cantidad; i++) {
      const ang = Math.random() * Math.PI * 2;
      const vel = 80 + Math.random() * 260;
      parts.push({ x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, g: 260, vida: 500 + Math.random() * 400, max: 900, color, tam: 1.5 + Math.random() * 2.5, forma: 'c', rot: 0, vr: 0 });
    }
  }

  function confeti(cantidad = 140) {
    const colores = ['#5b8cff', '#8b7bff', '#2fd3c0', '#ffb547', '#ff6b9a', '#3ddc84'];
    for (let i = 0; i < cantidad; i++) {
      parts.push({ x: Math.random() * w, y: -20 - Math.random() * h * 0.4, vx: (Math.random() - 0.5) * 120, vy: 120 + Math.random() * 220, g: 90, vida: 2200 + Math.random() * 1600, max: 3800, color: elegir(colores), tam: 6 + Math.random() * 6, forma: 'r', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 });
    }
  }

  function dibujar(dt, rapido) {
    const s = dt / 1000;
    ctxF.clearRect(0, 0, w, h);
    ctxF.lineCap = 'round';
    ctxF.lineWidth = 2;
    for (const l of lineas) {
      if (!sinMovimiento) l.x += l.v * s * (rapido ? 2.2 : 1);
      if (l.x - l.largo > w) Object.assign(l, nuevaLinea(false));
      ctxF.globalAlpha = l.a;
      ctxF.strokeStyle = l.c;
      ctxF.beginPath();
      ctxF.moveTo(l.x - l.largo, l.y);
      ctxF.lineTo(l.x, l.y);
      ctxF.stroke();
    }
    ctxF.globalAlpha = 1;

    if (!parts.length) return;
    ctx.clearRect(0, 0, w, h);
    parts = parts.filter((p) => (p.vida -= dt) > 0);
    for (const p of parts) {
      p.vy += p.g * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.rot += p.vr * s;
      ctx.globalAlpha = Math.min(1, (p.vida / p.max) * 2);
      ctx.fillStyle = p.color;
      if (p.forma === 'c') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.tam, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    if (!parts.length) ctx.clearRect(0, 0, w, h);
  }

  addEventListener('resize', medir);
  medir();
  return { explotar, confeti, dibujar };
})();

function centro(nodo) {
  const r = nodo.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function flotante(x, y, texto, clase = '') {
  const f = el('div', 'flotante ' + clase, texto);
  f.style.left = x + 'px';
  f.style.top = y + 'px';
  document.body.append(f);
  f.addEventListener('animationend', () => f.remove());
}

function temblor() {
  if (sinMovimiento) return;
  $('juego').animate(
    [{ transform: 'none' }, { transform: 'translate(-7px, 2px)' }, { transform: 'translate(6px, -2px)' }, { transform: 'translate(-3px, 1px)' }, { transform: 'none' }],
    { duration: 320, easing: 'ease-out' },
  );
}

// ---------- Estado del juego ----------

const J = {
  estado: 'titulo', // titulo | jugando | pausa | fin
  modo: 'campana', // campana | infinito
  idx: 0,
  def: null,
  red: null,
  cola: [],
  puntosVistos: 0,
};

function multiplicador() {
  return Math.min(5, 1 + Math.floor(J.racha / 5));
}

function intervaloActual() {
  const [ini, fin] = J.def.intervalo;
  if (J.modo === 'infinito') return Math.max(fin, ini - J.resueltos * 25);
  return ini + (fin - ini) * Math.min(1, J.resueltos / J.def.meta);
}

function abrirNivel(modo, idx) {
  J.modo = modo;
  J.idx = idx;
  J.def = modo === 'infinito' ? INFINITO : NIVELES[idx];
  J.red = J.def.armar();
  pantallaIntro();
}

function empezar() {
  limpiarCampo();
  Object.assign(J, {
    vidas: 3, racha: 0, mejorRacha: 0, aciertos: 0, errores: 0, resueltos: 0, generados: 0,
    puntos: 0, puntosVistos: 0, reloj: 0, proxima: 500, log: [], cola: [], avisoHasta: 0, alarma: 0,
  });
  armarAcciones();
  $('hud-puntos').textContent = '0';
  $('regla').textContent = J.def.regla;
  aviso('Leé el destino y elegí la salida.', 'info');
  hud();
  ocultarPantalla();
  J.estado = 'jugando';
}

function limpiarCampo() {
  campo.querySelectorAll('.paquete').forEach((p) => p.remove());
  J.cola = [];
  dibujarBuffer();
}

function actualizar(dt) {
  J.reloj += dt;
  if (J.cola.length) J.cola[0].espera += dt;
  const quedan = J.modo === 'infinito' || J.generados < J.def.meta;
  if (!quedan) return;
  // si la cola se vacía, que el próximo llegue enseguida: sin tiempos muertos
  if (J.cola.length === 0 && J.proxima - J.reloj > 500) J.proxima = J.reloj + 500;
  if (J.reloj >= J.proxima) {
    llega();
    J.proxima = J.reloj + intervaloActual() * (0.8 + Math.random() * 0.4);
  }
}

function llega() {
  const p = nuevoPaquete(J.def, J.red);
  J.generados++;
  if (J.cola.length >= CAPACIDAD) {
    tailDrop(p);
    return;
  }
  p.espera = 0;
  p.el = tarjeta(p);
  p.el.style.setProperty('--y', `${-campo.clientHeight}px`);
  p.el.style.opacity = '0';
  campo.append(p.el);
  void p.el.offsetHeight; // para que arranque la transición desde arriba
  J.cola.push(p);
  ubicar();
  dibujarBuffer();
  Sonido.llega();
  if (J.cola.length >= CAPACIDAD - 1) Sonido.alarma();
}

// ---------- Paquetes en pantalla ----------

function chip(nombre, valor) {
  const c = el('span', 'chip');
  c.append(el('small', '', nombre), el('b', '', String(valor)));
  return c;
}

function tarjeta(p) {
  const d = el('div', 'paquete');
  const cabeza = el('div', 'paq-cabeza');
  cabeza.append(el('span', 'paq-tipo', 'IPv6'));
  if (p.hop !== undefined) cabeza.append(chip('Hop Limit', p.hop));
  if (p.tam !== undefined) cabeza.append(chip('Tamaño', `${p.tam} B`));
  d.append(cabeza, el('span', 'paq-etiqueta', 'Destino'), el('div', 'paq-destino mono', p.texto), el('div', 'paq-origen mono', 'Origen ' + p.origen));
  return d;
}

function medidas() {
  const s = getComputedStyle(document.documentElement);
  return { frente: parseFloat(s.getPropertyValue('--alto-frente')), cola: parseFloat(s.getPropertyValue('--alto-cola')), sep: parseFloat(s.getPropertyValue('--sep')) };
}

function ubicar() {
  const m = medidas();
  let y = 0;
  J.cola.forEach((p, i) => {
    p.el.classList.toggle('frente', i === 0);
    p.el.style.setProperty('--y', `${-y}px`);
    p.el.style.zIndex = String(20 - i);
    p.el.style.opacity = String(i === 0 ? 1 : Math.max(0.4, 1 - i * 0.11));
    y += (i === 0 ? m.frente : m.cola) + m.sep;
  });
}

function armarRanuras() {
  campo.querySelectorAll('.ranura').forEach((r) => r.remove());
  const m = medidas();
  let y = 0;
  for (let i = 0; i < CAPACIDAD; i++) {
    const r = el('div', 'ranura' + (i === 0 ? ' primera' : ''));
    r.style.bottom = `${y}px`;
    r.style.height = `${i === 0 ? m.frente : m.cola}px`;
    campo.append(r);
    y += (i === 0 ? m.frente : m.cola) + m.sep;
  }
}

function dibujarBuffer() {
  const b = $('buffer');
  b.replaceChildren(...Array.from({ length: CAPACIDAD }, (_, i) => el('i', i < J.cola.length ? 'lleno' : '')));
  $('buffer-texto').textContent = `${J.cola.length}/${CAPACIDAD}`;
  const peligro = J.cola.length >= CAPACIDAD - 1;
  $('router').classList.toggle('peligro', peligro);
  campo.classList.toggle('peligro', peligro);
}

// La tarjeta sale volando hacia la interfaz elegida (o se cae si estuvo mal)
function volar(tarjetaEl, destinoEl, bien) {
  const a = tarjetaEl.getBoundingClientRect();
  Object.assign(tarjetaEl.style, {
    transition: 'none', position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`,
    height: `${a.height}px`, right: 'auto', bottom: 'auto', transform: 'none', zIndex: '40', opacity: '1',
  });
  document.body.append(tarjetaEl);
  tarjetaEl.classList.add(bien ? 'ok' : 'mal');
  let cuadros;
  if (bien && destinoEl) {
    const b = destinoEl.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    cuadros = [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.15 }];
  } else {
    cuadros = [
      { transform: 'none', opacity: 1 },
      { transform: 'translateX(-12px) rotate(-1.5deg)', offset: 0.15 },
      { transform: 'translateX(12px) rotate(1.5deg)', offset: 0.3 },
      { transform: 'translateX(-6px)', offset: 0.45, opacity: 1 },
      { transform: 'translateY(70px) rotate(6deg)', opacity: 0 },
    ];
  }
  const anim = tarjetaEl.animate(cuadros, { duration: bien ? 360 : 700, easing: bien ? 'cubic-bezier(.55,0,.8,.2)' : 'ease-in' });
  anim.onfinish = () => tarjetaEl.remove();
}

function tailDrop(p) {
  const t = tarjeta(p);
  t.classList.add('perdido');
  const m = medidas();
  t.style.setProperty('--y', `${-(campo.clientHeight - m.cola)}px`);
  campo.append(t);
  t.animate([{ opacity: 0, transform: `translateY(${-(campo.clientHeight)}px)` }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: `translateY(${-(campo.clientHeight - m.cola)}px) scale(0.9)` }], { duration: 900, easing: 'ease-out' }).onfinish = () => t.remove();
  J.resueltos++;
  Sonido.perdido();
  fallo(p, null, { accion: 'buffer', porque: 'El buffer estaba lleno y el paquete que llegó se perdió (tail drop). Despachá más rápido.' });
}

// ---------- Responder ----------

function botonDe(accion) {
  return $('acciones').querySelector(`[data-accion="${accion}"]`);
}

function etiqueta(accion) {
  return { descartar: 'Descartar', router: 'Router', buffer: 'Buffer lleno' }[accion] || accion;
}

function responder(accion) {
  if (J.estado !== 'jugando') return;
  const boton = botonDe(accion);
  if (!boton) return;
  if (!J.cola.length) {
    boton.animate([{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }], { duration: 160 });
    return;
  }
  const p = J.cola.shift();
  const r = resolver(p, J.red);
  J.resueltos++;
  if (accion === r.accion) acierto(p, r, boton);
  else error(p, r, accion, boton);
  ubicar();
  dibujarBuffer();
  hud();
  revisarFin();
}

function acierto(p, r, boton) {
  J.aciertos++;
  J.racha++;
  J.mejorRacha = Math.max(J.mejorRacha, J.racha);
  const mult = multiplicador();
  const rapidez = Math.round(Math.max(0, 1 - p.espera / 4000) * 50);
  const ganados = 100 * mult + rapidez;
  J.puntos += ganados;

  volar(p.el, boton, true);
  const c = centro(boton);
  fx.explotar(c.x, c.y, getComputedStyle(boton).getPropertyValue('--c').trim() || '#5b8cff', sinMovimiento ? 0 : 22);
  flotante(c.x, c.y - 10, `+${ganados}`);
  boton.classList.remove('destello');
  void boton.offsetWidth;
  boton.classList.add('destello');
  Sonido.bien(J.racha);

  if (J.racha % 5 === 0 && mult > 1) {
    const cc = centro(campo);
    flotante(cc.x, cc.y, `COMBO x${mult}`, 'grande');
    Sonido.combo();
  }
  aviso(`✓ ${etiqueta(r.accion)}`, 'bien');
}

function error(p, r, accion, boton) {
  volar(p.el, boton, false);
  const correcto = botonDe(r.accion);
  if (correcto) {
    correcto.classList.add('era');
    setTimeout(() => correcto.classList.remove('era'), 1400);
  }
  boton.classList.add('fallo');
  setTimeout(() => boton.classList.remove('fallo'), 400);
  Sonido.mal();
  fallo(p, accion, r);
}

function fallo(p, elegida, r) {
  J.errores++;
  J.vidas--;
  J.racha = 0;
  J.log.push({ texto: p.texto, elegida, correcta: r.accion, porque: r.porque });
  temblor();
  const titulo = elegida ? `✗ Era ${etiqueta(r.accion)}.` : '✗ Se perdió un paquete.';
  aviso(`${titulo} ${r.porque}`, 'mal', 4500);
  const corazones = $('hud-vidas').children;
  const roto = corazones[J.vidas];
  if (roto) roto.classList.add('rompe');
  hud();
  if (elegida === null) revisarFin();
}

function revisarFin() {
  if (J.estado !== 'jugando') return;
  if (J.vidas <= 0) {
    J.estado = 'fin';
    setTimeout(perdiste, 800);
  } else if (J.modo === 'campana' && J.resueltos >= J.def.meta) {
    J.estado = 'fin';
    setTimeout(ganaste, 700);
  } else if (J.modo === 'infinito' && J.resueltos % 20 === 0) {
    cambiarTabla();
  }
}

function cambiarTabla() {
  J.red = J.def.armar();
  armarAcciones();
  $('acciones').animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 700 });
  aviso('La tabla de ruteo cambió: mirá bien los prefijos nuevos.', 'info', 3000);
  Sonido.combo();
}

// ---------- HUD, avisos y botones ----------

function aviso(texto, tipo = 'info', duracion = 0) {
  const ahora = performance.now();
  if (tipo === 'bien' && ahora < J.avisoHasta) return; // no tapar un error recién explicado
  const a = $('aviso');
  a.className = 'aviso ' + tipo;
  a.textContent = texto;
  J.avisoHasta = duracion ? ahora + duracion : 0;
}

function hud() {
  const infinito = J.modo === 'infinito';
  $('hud-nombre').textContent = infinito ? 'Modo infinito' : `${J.idx + 1}. ${J.def.nombre}`;
  $('hud-cuenta').textContent = infinito ? `${J.resueltos} paquetes` : `${J.resueltos}/${J.def.meta}`;
  $('hud-barra').style.width = infinito ? '100%' : `${(J.resueltos / J.def.meta) * 100}%`;

  const mult = multiplicador();
  const combo = $('hud-combo');
  if (combo.dataset.valor !== String(mult)) {
    combo.dataset.valor = String(mult);
    combo.querySelector('b').textContent = `x${mult}`;
    combo.classList.toggle('activo', mult > 1);
    combo.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  combo.querySelector('small').textContent = J.racha ? `racha ${J.racha}` : 'combo';

  const vidas = $('hud-vidas');
  if (vidas.children.length !== 3) vidas.replaceChildren(...[0, 1, 2].map(() => { const s = el('span', 'vida'); s.innerHTML = icono('corazon'); return s; }));
  [...vidas.children].forEach((v, i) => v.classList.toggle('perdida', i >= J.vidas));
}

function armarAcciones() {
  const cont = $('acciones');
  cont.replaceChildren();
  J.red.rutas.forEach((r, i) => cont.append(botonAccion(r.iface, String(i + 1), r.iface, r.texto, J.def.ver.tam ? `MTU ${r.mtu}` : '', 'c' + i)));
  if (J.def.acciones.router) {
    cont.append(botonAccion('router', 'R', 'Router', J.red.propia !== undefined ? comprimirGrupos(J.red.propia) : '', 'es para mí', 'router'));
  }
  if (J.def.acciones.descartar) cont.append(botonAccion('descartar', 'X', 'Descartar', '', 'no se reenvía', 'descartar'));
}

function botonAccion(accion, tecla, nombre, prefijo, extra, tono) {
  const b = el('button', 'accion ' + tono);
  b.type = 'button';
  b.dataset.accion = accion;
  const textos = el('span', 'accion-textos');
  textos.append(el('strong', '', nombre));
  if (extra) textos.append(el('small', '', extra));
  b.append(el('kbd', '', tecla), textos);
  if (prefijo) b.append(el('span', 'prefijo mono', prefijo));
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    Sonido.activar();
    responder(accion);
  });
  return b;
}

// ---------- Pantallas ----------

function boton(texto, clase, accion, iconoNombre) {
  const b = el('button', 'boton ' + clase);
  b.type = 'button';
  if (iconoNombre) b.innerHTML = icono(iconoNombre);
  b.append(texto);
  b.addEventListener('click', () => { Sonido.activar(); Sonido.click(); accion(); });
  return b;
}

function mostrar(panel) {
  pantalla.replaceChildren(panel);
  pantalla.hidden = false;
  pantalla.scrollTop = 0;
  const primario = panel.querySelector('.primario');
  if (primario && matchMedia('(hover: hover)').matches) primario.focus({ preventScroll: true });
}

function ocultarPantalla() {
  pantalla.hidden = true;
  pantalla.replaceChildren();
}

function dato(nombre, valor, clase = '') {
  const d = el('div', 'dato ' + clase);
  d.append(el('small', '', nombre), el('strong', '', valor));
  return d;
}

function pantallaTitulo() {
  J.estado = 'titulo';
  limpiarCampo();
  const c = el('div', 'panel titulo');
  c.innerHTML = `
    <div class="logo-juego" aria-hidden="true">
      <span class="logo-cable"></span>
      <span class="logo-paq"></span><span class="logo-paq"></span><span class="logo-paq"></span>
      <span class="logo-router"><i></i><i></i><i></i></span>
    </div>
    <p class="sobre">IPv6 · el juego del router</p>
    <h1 class="nombre-juego">HOP <span>LIMIT</span></h1>
    <p class="bajada">Llegan paquetes sin parar. Leé el destino, mirá la tabla de ruteo y mandá cada uno por donde corresponde antes de que se llene el buffer.</p>`;
  const botones = el('div', 'botones');
  botones.append(
    boton('Jugar', 'primario grande', pantallaNiveles, 'jugar'),
    boton('Modo infinito', '', () => abrirNivel('infinito', 0), 'infinito'),
    boton('Cómo se juega', '', () => pantallaAyuda(pantallaTitulo), 'ayuda'),
  );
  const pie = el('div', 'datos');
  pie.append(dato('Estrellas', `${totalEstrellas()} / ${NIVELES.length * 3}`), dato('Récord infinito', fmt(progreso.infinito)));
  const abajo = el('div', 'pie-titulo');
  const volver = el('a', 'volver-sitio', '← Volver a IPv4 vs IPv6');
  volver.href = './';
  const sonido = el('button', 'hud-boton boton-sonido');
  sonido.type = 'button';
  sonido.addEventListener('click', alternarSonido);
  abajo.append(volver, sonido);
  c.append(botones, pie, abajo);
  mostrar(c);
  dibujarBotonSonido();
}

function estrellas(cantidad, animar = false) {
  const s = el('div', 'estrellas' + (animar ? ' animar' : ''));
  for (let i = 0; i < 3; i++) {
    const e = el('span', i < cantidad ? 'llena' : '', '★');
    e.style.setProperty('--i', i);
    s.append(e);
  }
  return s;
}

function pantallaNiveles() {
  J.estado = 'titulo';
  const c = el('div', 'panel niveles');
  const cabeza = el('div', 'panel-cabeza');
  cabeza.append(el('h2', '', 'Campaña'), el('span', 'pildora', `★ ${totalEstrellas()} / ${NIVELES.length * 3}`));
  const grilla = el('div', 'grilla-niveles');
  NIVELES.forEach((n, i) => {
    const bloqueado = i + 1 > progreso.desbloqueado;
    const guardado = progreso.niveles[i];
    const t = el('button', 'nivel' + (bloqueado ? ' bloqueado' : ''));
    t.type = 'button';
    t.disabled = bloqueado;
    t.style.setProperty('--i', i);
    t.append(el('span', 'nivel-num', String(i + 1)), el('strong', '', n.nombre));
    if (bloqueado) {
      const cand = el('span', 'nivel-candado');
      cand.innerHTML = icono('candado');
      t.append(cand);
    } else {
      t.append(estrellas(guardado ? guardado.estrellas : 0));
      t.append(el('small', '', guardado ? `${fmt(guardado.record)} pts` : 'Nuevo'));
    }
    t.addEventListener('click', () => { Sonido.activar(); Sonido.click(); abrirNivel('campana', i); });
    grilla.append(t);
  });
  const volver = boton('Volver', '', pantallaTitulo);
  volver.dataset.volver = '';
  c.append(cabeza, grilla, volver);
  mostrar(c);
}

function tablaMini(red, def) {
  const t = el('div', 'tabla-mini');
  for (const r of red.rutas) {
    const f = el('div', 'fila');
    f.append(el('span', 'mono', r.texto), el('b', '', r.iface));
    if (def.ver.tam) f.append(el('small', '', `MTU ${r.mtu}`));
    t.append(f);
  }
  if (def.acciones.router && red.propia !== undefined) {
    const f = el('div', 'fila router');
    f.append(el('span', 'mono', comprimirGrupos(red.propia)), el('b', '', 'este router'));
    t.append(f);
  }
  return t;
}

function pantallaIntro() {
  const d = J.def;
  const c = el('div', 'panel intro');
  const arriba = el('p', 'sobre', J.modo === 'infinito' ? 'Modo infinito' : `Nivel ${J.idx + 1} de ${NIVELES.length}`);
  const titulo = el('h2', 'intro-titulo', d.nombre);
  const regla = el('div', 'regla-nueva');
  regla.append(el('span', 'pildora', J.modo === 'infinito' ? 'Todo junto' : J.idx === 0 ? 'Cómo se juega' : 'Regla nueva'));
  d.texto.forEach((t) => regla.append(el('p', '', t)));

  const p = nuevoPaquete(d, J.red, d.ejemplo);
  const r = resolver(p, J.red);
  const ejemplo = el('div', 'ejemplo');
  const paq = el('div', 'ej-paquete');
  const chips = el('div', 'ej-chips');
  if (p.hop !== undefined) chips.append(chip('Hop Limit', p.hop));
  if (p.tam !== undefined) chips.append(chip('Tamaño', `${p.tam} B`));
  paq.append(el('small', '', 'Ejemplo'), el('span', 'mono', p.texto), chips);
  ejemplo.append(paq, el('span', 'ej-flecha', '→'), el('span', 'ej-accion', etiqueta(r.accion)));
  const porque = el('p', 'ej-porque', r.porque);

  const tabla = el('div', 'intro-tabla');
  tabla.append(el('small', 'rotulo', 'Tu tabla de ruteo'), tablaMini(J.red, d));

  const teclas = el('p', 'teclas-ayuda');
  const partes = [`<kbd>1</kbd>–<kbd>${J.red.rutas.length}</kbd> interfaces`];
  if (d.acciones.descartar) partes.push('<kbd>X</kbd> descartar');
  if (d.acciones.router) partes.push('<kbd>R</kbd> router');
  partes.push('<kbd>P</kbd> pausa');
  teclas.innerHTML = partes.join(' · ');

  const botones = el('div', 'botones fila');
  const volver = boton('Volver', '', J.modo === 'infinito' ? pantallaTitulo : pantallaNiveles);
  volver.dataset.volver = '';
  botones.append(volver, boton('Empezar', 'primario', empezar, 'jugar'));
  c.append(arriba, titulo, regla, ejemplo, porque, tabla, teclas, botones);
  mostrar(c);
}

function pantallaAyuda(alVolver) {
  const c = el('div', 'panel ayuda');
  c.innerHTML = `
    <h2>Cómo se juega</h2>
    <p>Los paquetes se acumulan en el buffer del router. Despachá siempre el de abajo: elegí la interfaz por la que sale, o si no se reenvía, Descartar o Router.</p>
    <h3>Cómo decide un router, en este orden</h3>
    <ol class="pasos-router">
      <li><div><b>¿Es para mí?</b> Su propia dirección o multicast de enlace ff02::/16 <span>→ Router</span></div></li>
      <li><div><b>¿Es link-local?</b> fe80::/10 no sale del enlace <span>→ Descartar</span></div></li>
      <li><div><b>¿Hop Limit 1 o menos?</b> Llegaría a 0 <span>→ Descartar</span></div></li>
      <li><div><b>¿Qué ruta coincide?</b> Si hay varias, la de prefijo más largo <span>→ esa interfaz</span></div></li>
      <li><div><b>¿Entra en la MTU?</b> IPv6 no fragmenta en los routers <span>→ si no entra, Descartar</span></div></li>
    </ol>
    <h3>Puntaje</h3>
    <p>Cada acierto vale 100 por el combo, más un bonus si fuiste rápido. El combo sube cada 5 aciertos seguidos, hasta x5. Si el buffer se llena (6 paquetes), el que llega se pierde. Con 3 errores se cae el enlace.</p>
    <p class="teclas-ayuda"><kbd>1</kbd>–<kbd>4</kbd> interfaces · <kbd>X</kbd> descartar · <kbd>R</kbd> router · <kbd>P</kbd> pausa · <kbd>M</kbd> sonido</p>`;
  const volver = boton('Volver', 'primario', alVolver);
  volver.dataset.volver = '';
  c.append(volver);
  mostrar(c);
}

function pausar() {
  if (J.estado !== 'jugando') return;
  J.estado = 'pausa';
  const c = el('div', 'panel pausa');
  c.append(el('h2', '', 'Pausa'), el('p', 'bajada', J.def.regla));
  const botones = el('div', 'botones');
  const seguir = boton('Seguir', 'primario grande', continuar, 'jugar');
  seguir.dataset.volver = '';
  botones.append(
    seguir,
    boton('Cómo se juega', '', () => pantallaAyuda(() => { J.estado = 'jugando'; pausar(); }), 'ayuda'),
    boton('Reiniciar nivel', '', () => { J.red = J.def.armar(); empezar(); }),
    boton('Salir al menú', '', pantallaTitulo),
  );
  c.append(botones);
  mostrar(c);
}

function continuar() {
  ocultarPantalla();
  J.estado = 'jugando';
}

function repaso() {
  const errores = J.log.slice(-4).reverse();
  if (!errores.length) return null;
  const caja = el('div', 'repaso');
  caja.append(el('h3', '', 'Para repasar'));
  for (const e of errores) {
    const item = el('div', 'repaso-item');
    item.append(el('span', 'mono', e.texto));
    item.append(el('small', '', e.elegida ? `Elegiste ${etiqueta(e.elegida)} · Era ${etiqueta(e.correcta)}` : 'Buffer lleno'));
    item.append(el('p', '', e.porque));
    caja.append(item);
  }
  return caja;
}

function ganaste() {
  const cantidad = J.errores === 0 ? 3 : J.errores <= 2 ? 2 : 1;
  const bonus = cantidad * 250 + J.vidas * 100;
  J.puntos += bonus;
  const antes = progreso.niveles[J.idx] || { estrellas: 0, record: 0 };
  const record = J.puntos > antes.record;
  progreso.niveles[J.idx] = { estrellas: Math.max(antes.estrellas, cantidad), record: Math.max(antes.record, J.puntos) };
  progreso.desbloqueado = Math.max(progreso.desbloqueado, J.idx + 2);
  guardar();
  limpiarCampo();
  Sonido.nivel();
  if (!sinMovimiento) fx.confeti(cantidad === 3 ? 180 : 90);

  const final = J.idx === NIVELES.length - 1;
  const c = el('div', 'panel resultado gano');
  c.append(el('p', 'sobre', `Nivel ${J.idx + 1} · ${J.def.nombre}`), el('h2', '', final ? '¡Campaña completa!' : 'Nivel superado'), estrellas(cantidad, true));
  if (record) c.append(el('span', 'pildora record', 'Nuevo récord'));
  const datos = el('div', 'datos');
  datos.append(
    dato('Puntos', fmt(J.puntos), 'grande'),
    dato('Precisión', `${Math.round((J.aciertos / J.def.meta) * 100)}%`),
    dato('Mejor racha', String(J.mejorRacha)),
    dato('Bonus', `+${fmt(bonus)}`),
  );
  c.append(datos);
  if (final) c.append(el('p', 'bajada', 'Ya ruteás como un router de verdad. Probá el modo infinito y buscá el récord.'));
  const rep = repaso();
  if (rep) c.append(rep);

  const botones = el('div', 'botones fila');
  const menu = boton('Niveles', '', pantallaNiveles);
  menu.dataset.volver = '';
  if (final) botones.append(menu, boton('Modo infinito', 'primario', () => abrirNivel('infinito', 0), 'infinito'));
  else botones.append(menu, boton('Repetir', '', () => abrirNivel('campana', J.idx)), boton('Siguiente', 'primario', () => abrirNivel('campana', J.idx + 1), 'jugar'));
  c.append(botones);
  mostrar(c);
}

function perdiste() {
  limpiarCampo();
  Sonido.fin();
  const infinito = J.modo === 'infinito';
  let record = false;
  if (infinito && J.puntos > progreso.infinito) {
    progreso.infinito = J.puntos;
    record = true;
    guardar();
  }
  const c = el('div', 'panel resultado perdio');
  c.append(el('p', 'sobre', infinito ? 'Modo infinito' : `Nivel ${J.idx + 1} · ${J.def.nombre}`), el('h2', '', 'Se cayó el enlace'));
  if (record) c.append(el('span', 'pildora record', 'Nuevo récord'));
  const datos = el('div', 'datos');
  datos.append(
    dato('Puntos', fmt(J.puntos), 'grande'),
    dato('Paquetes', `${J.aciertos} bien de ${J.resueltos}`),
    dato('Mejor racha', String(J.mejorRacha)),
    dato(infinito ? 'Récord' : 'Faltaban', infinito ? fmt(progreso.infinito) : String(J.def.meta - J.resueltos)),
  );
  c.append(datos);
  const rep = repaso();
  if (rep) c.append(rep);
  const botones = el('div', 'botones fila');
  const menu = boton('Menú', '', infinito ? pantallaTitulo : pantallaNiveles);
  menu.dataset.volver = '';
  botones.append(menu, boton('Reintentar', 'primario', () => { J.red = J.def.armar(); empezar(); }, 'jugar'));
  c.append(botones);
  mostrar(c);
}

// ---------- Teclado, pausa automática y arranque ----------

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  Sonido.activar();
  if (k === 'm') { alternarSonido(); return; }
  if (J.estado === 'jugando') {
    if (e.repeat) return;
    if (k === 'p' || k === 'escape') pausar();
    else if (/^[1-9]$/.test(k)) { const r = J.red.rutas[Number(k) - 1]; if (r) responder(r.iface); }
    else if (k === 'x' || k === 'd' || k === 'delete') responder('descartar');
    else if (k === 'r') responder('router');
    else return;
    e.preventDefault();
  } else if (!pantalla.hidden) {
    if (k === 'escape') {
      const volver = pantalla.querySelector('[data-volver]');
      if (volver) volver.click();
    } else if (k === 'enter' && !(document.activeElement && document.activeElement.closest('#pantalla button'))) {
      const primario = pantalla.querySelector('.primario');
      if (primario) { e.preventDefault(); primario.click(); }
    }
  }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
$('pausar').addEventListener('click', pausar);
$('hud-sonido').addEventListener('click', alternarSonido);
document.addEventListener('pointerdown', () => Sonido.activar(), { passive: true });
addEventListener('resize', () => { armarRanuras(); ubicar(); });

let ultimo = performance.now();
function cuadro(ahora) {
  const dt = Math.min(100, ahora - ultimo);
  ultimo = ahora;
  if (J.estado === 'jugando') actualizar(dt);
  if (J.puntosVistos !== J.puntos && J.puntos !== undefined) {
    J.puntosVistos += Math.ceil((J.puntos - J.puntosVistos) * 0.18) || (J.puntos - J.puntosVistos);
    $('hud-puntos').textContent = fmt(J.puntosVistos);
  }
  fx.dibujar(dt, J.estado === 'jugando');
  requestAnimationFrame(cuadro);
}

armarRanuras();
dibujarBotonSonido();
pantallaTitulo();
requestAnimationFrame(cuadro);
