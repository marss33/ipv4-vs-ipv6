// Navegación: el menú, las vistas (una por sección), el tema claro/oscuro
// y la pantalla de inicio. Cada vista tiene su dirección (#analizar, #paquete...)
// así funcionan el botón de atrás del navegador y los links.

const ICONOS = {
  libro: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h7M8 11h5"/>',
  lupa: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  tijera: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.5 20 18M8.5 15.5 20 6"/>',
  grilla: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  capas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  avion: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  puente: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  columnas: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 10h18"/>',
  control: '<path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6L14 14h-4l-1 1.6A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4z"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6"/><circle cx="18" cy="13.5" r=".6"/>',
  diana: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  luna: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
};

const svg = (nombre) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre]}</svg>`;

const VISTAS = [
  { id: 'teoria', corto: 'Teoría', titulo: 'Teoría', desc: 'Qué es IP, por qué existe IPv6, la cabecera y la convivencia.', icono: 'libro', color: '#c86bff' },
  { id: 'analizar', corto: 'Analizar', titulo: 'Analizar dirección', desc: 'Red, rango, tipo y bits de cualquier IPv4 o IPv6.', icono: 'lupa', color: '#5b8cff' },
  { id: 'abreviar', corto: 'Abreviar', titulo: 'Abreviar IPv6', desc: 'Las dos reglas aplicadas paso a paso.', icono: 'tijera', color: '#2fd3c0' },
  { id: 'subredes', corto: 'Subredes', titulo: 'Subredes', desc: 'Dividí una red y mirá cómo queda repartida.', icono: 'grilla', color: '#ffb547' },
  { id: 'eui64', corto: 'EUI-64', titulo: 'EUI-64', desc: 'Cómo un equipo arma su IPv6 a partir de la MAC.', icono: 'chip', color: '#ff6b9a' },
  { id: 'cabeceras', corto: 'Cabeceras', titulo: 'Cabeceras', desc: 'Campo por campo: qué se mantiene, qué cambia y qué se fue.', icono: 'capas', color: '#7c9cff' },
  { id: 'paquete', corto: 'Paquete', titulo: 'Paquete por routers', desc: 'El mismo paquete en IPv4 e IPv6 viajando salto a salto.', icono: 'avion', color: '#ff8a3d' },
  { id: 'convivencia', corto: 'Convivencia', titulo: 'Convivencia', desc: 'Dual stack, tunneling y traducción con ejemplos.', icono: 'puente', color: '#4cd685' },
  { id: 'comparacion', corto: 'Comparar', titulo: 'Comparación', desc: 'Todas las diferencias en una tabla filtrable.', icono: 'columnas', color: '#a0a8ff' },
  { id: 'practicar', corto: 'Practicar', titulo: 'Practicar', desc: 'Preguntas al azar con corrección y explicación.', icono: 'diana', color: '#ff5d5d' },
];

// ---------- Botones del menú: un ícono y una palabra (en el inicio y en el menú) ----------

function tarjetaMenu(v, i) {
  const a = crear('a', 'tarjeta-menu');
  a.href = '#' + v.id;
  a.dataset.vista = v.id;
  a.title = v.desc;
  a.style.setProperty('--c', v.color);
  a.style.setProperty('--i', i);
  const icono = crear('span', 'icono-tarjeta');
  icono.innerHTML = svg(v.icono);
  a.append(icono, crear('span', 'nombre-tarjeta', v.corto));
  return a;
}

// El juego va aparte (juego.html), como una franja arriba de los íconos
function tarjetaJuego() {
  const a = crear('a', 'tarjeta-juego');
  a.href = 'juego.html';
  const icono = crear('span', 'icono-juego');
  icono.innerHTML = svg('control');
  const textos = crear('span', 'textos-juego');
  textos.append(crear('strong', '', 'Hop Limit'), crear('small', '', 'El juego: sos un router IPv6'));
  a.append(icono, textos, crear('span', 'jugar', 'Jugar ▶'));
  return a;
}

for (const grilla of ['inicio-grilla', 'menu-grilla']) {
  $(grilla).append(tarjetaJuego(), ...VISTAS.map(tarjetaMenu));
}

// ---------- Encabezado y pie de cada vista ----------

VISTAS.forEach((v, i) => {
  const seccion = $(v.id);
  const cabeza = crear('div', 'vista-cabeza');
  cabeza.style.setProperty('--c', v.color);
  const icono = crear('span', 'icono-vista');
  icono.innerHTML = svg(v.icono);
  const textos = crear('div');
  textos.append(crear('span', 'migas', `${i + 1} / ${VISTAS.length}`), crear('h2', '', v.titulo), crear('p', '', v.desc));
  cabeza.append(icono, textos);
  seccion.prepend(cabeza);

  const pie = crear('div', 'vista-pie');
  const anterior = VISTAS[i - 1];
  const siguiente = VISTAS[i + 1];
  const link = (destino, texto, clase) => {
    const a = crear('a', 'salto ' + clase);
    a.href = '#' + (destino ? destino.id : 'inicio');
    a.append(crear('small', '', texto), crear('strong', '', destino ? destino.titulo : 'Inicio'));
    return a;
  };
  pie.append(link(anterior, '← Anterior', 'izq'), link(siguiente, 'Siguiente →', 'der'));
  seccion.append(pie);
});

// ---------- Cambiar de vista ----------

function mostrarVista(id) {
  const vista = VISTAS.find((v) => v.id === id);
  const actual = vista ? id : 'inicio';
  document.querySelectorAll('.vista').forEach((s) => s.classList.toggle('activa', s.id === actual));
  document.querySelectorAll('.tarjeta-menu').forEach((t) => t.classList.toggle('actual', t.dataset.vista === actual));
  $('titulo-vista').textContent = vista ? vista.titulo : '';
  document.title = vista ? `${vista.titulo} · IPv4 vs IPv6` : 'IPv4 vs IPv6';
  window.scrollTo({ top: 0, behavior: 'instant' });
  cerrarMenu();
  if (actual === 'inicio') animarContadores();
  document.dispatchEvent(new CustomEvent('cambio-vista', { detail: actual }));
}

window.addEventListener('hashchange', () => mostrarVista(location.hash.slice(1)));

// ---------- Menú desplegable ----------

function abrirMenu() {
  const menu = $('menu');
  menu.hidden = false;
  menu.classList.remove('cerrando');
  $('abrir-menu').setAttribute('aria-expanded', 'true');
  document.body.classList.add('sin-scroll');
}

function cerrarMenu() {
  const menu = $('menu');
  if (menu.hidden) return;
  menu.classList.add('cerrando');
  $('abrir-menu').setAttribute('aria-expanded', 'false');
  document.body.classList.remove('sin-scroll');
  setTimeout(() => { if (menu.classList.contains('cerrando')) menu.hidden = true; }, 220);
}

$('abrir-menu').onclick = () => ($('menu').hidden ? abrirMenu() : cerrarMenu());
$('menu').onclick = (e) => { if (!e.target.closest('.tarjeta-menu')) cerrarMenu(); };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cerrarMenu();
});

$('sorprendeme').onclick = () => { location.hash = elegir(VISTAS).id; };

// ---------- Tema claro / oscuro ----------

function ponerTema(tema) {
  document.documentElement.dataset.tema = tema;
  $('boton-tema').innerHTML = svg(tema === 'claro' ? 'luna' : 'sol');
  localStorage.setItem('tema', tema);
}

$('boton-tema').onclick = () => ponerTema(document.documentElement.dataset.tema === 'claro' ? 'oscuro' : 'claro');
ponerTema(localStorage.getItem('tema') || (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'oscuro'));

// ---------- Contadores del inicio: los dígitos "se decodifican" ----------

function decodificar(el, final, duracion) {
  const inicio = performance.now();
  const paso = (ahora) => {
    const avance = Math.min(1, (ahora - inicio) / duracion);
    const fijos = Math.floor(final.length * avance);
    el.textContent = [...final].map((c, i) => (i < fijos || !/\d/.test(c) ? c : String(entero(0, 9)))).join('');
    if (avance < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

function animarContadores() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  decodificar($('cuenta-v4'), (1n << 32n).toLocaleString('es-AR'), 900);
  decodificar($('cuenta-v6'), (1n << 128n).toLocaleString('es-AR'), 1800);
}

mostrarVista(location.hash.slice(1));
