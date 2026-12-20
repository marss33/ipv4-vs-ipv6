// Hop Limit: los niveles del juego, cómo se arma cada paquete al azar
// y qué tendría que hacer el router con cada uno.

const UNOS_128 = (1n << 128n) - 1n;
const DOC32 = 0x20010db8n << 96n;
const LINK_LOCAL = 0xfe80n << 112n;
const MULTI_ENLACE = 0xff02n << 112n;
const SOLICITED = parseIPv6('ff02::1:ff00:0');

function azarBits(bits) {
  let n = 0n;
  for (let i = 0; i < bits; i += 16) n = (n << 16n) | BigInt(entero(0, 0xffff));
  return n & ((1n << BigInt(bits)) - 1n);
}

function distintos(cantidad, min, max) {
  const vistos = new Set();
  while (vistos.size < cantidad) vistos.add(entero(min, max));
  return [...vistos];
}

const red48 = (g) => DOC32 | (BigInt(g) << 80n);
const red64 = (g, s) => red48(g) | (BigInt(s) << 64n);

function nuevaRuta(iface, base, largo, mtu = 1500) {
  const b = base & mascara(128, largo);
  return { iface, base: b, largo, mtu, texto: `${comprimirGrupos(b)}/${largo}` };
}

const dentro = (n, r) => enRango(n, r.base, r.largo, 128);

// La ruta que gana: de todas las que coinciden, la de prefijo más largo
function masEspecifica(n, rutas) {
  let mejor = null;
  for (const r of rutas) if (dentro(n, r) && (!mejor || r.largo > mejor.largo)) mejor = r;
  return mejor;
}

// ---------- Direcciones al azar ----------

function idInterfaz() {
  switch (elegir(['chico', 'chico', 'eui', 'azar'])) {
    case 'chico': return BigInt(elegir([1, 2, 0x10, 0x42, 0x100, entero(1, 0xfff), entero(1, 0xffff)]));
    case 'eui': return (azarBits(24) << 40n) | (0xfffen << 24n) | azarBits(24);
    default: return azarBits(64);
  }
}

// Una global que no está en 2001:db8::/32 (sale por la ruta por defecto)
function globalAfuera() {
  const primero = elegir([0x2400, 0x2600, 0x2800, 0x2a00, 0x2c00]) + entero(0, 0xf);
  return (BigInt(primero) << 112n) | (azarBits(32) << 80n) | (BigInt(entero(0, 0xff)) << 64n) | idInterfaz();
}

// Un número que se parece a otro, para armar trampas con los prefijos
function parecido(v) {
  return elegir([v + 1, v - 1, (v << 4) & 0xffff, v >> 4, v ^ 0x10, v ^ 0x100].filter((x) => x > 0 && x <= 0xffff && x !== v));
}

// Una dirección que sale justo por la ruta r (y no por una más específica)
function direccionEn(r, rutas) {
  const interior = r.largo > 0 && rutas.find((x) => x.largo > r.largo && dentro(x.base, r));
  for (let intento = 0; intento < 40; intento++) {
    let n;
    if (r.largo === 0) n = globalAfuera();
    else {
      const medio = (BigInt(elegir([0, 0, 1, entero(1, 0xff), entero(1, 0xfff)])) << 80n) | (BigInt(elegir([0, 0, 1, entero(1, 0xff)])) << 64n);
      n = r.base | ((medio | idInterfaz()) & ~mascara(128, r.largo) & UNOS_128);
      // trampa: el grupo que sigue al prefijo se parece al de la ruta más específica
      if (interior && r.largo % 16 === 0 && Math.random() < 0.6) {
        const corrimiento = BigInt(112 - r.largo);
        const v = Number((interior.base >> corrimiento) & 0xffffn);
        n = (n & ~(0xffffn << corrimiento) & UNOS_128) | (BigInt(parecido(v)) << corrimiento);
      }
    }
    if (masEspecifica(n, rutas) === r) return n;
  }
  return null;
}

function multicastAzar(red) {
  const opciones = ['ff02::1', 'ff02::2', 'ff02::16'].map(parseIPv6);
  if (red.propia !== undefined) opciones.push(SOLICITED | (red.propia & 0xffffffn));
  return elegir(opciones);
}

function nombreMulticast(n) {
  const conocidos = { 'ff02::1': 'todos los nodos', 'ff02::2': 'todos los routers', 'ff02::16': 'los routers que escuchan MLDv2' };
  const t = comprimirGrupos(n);
  if (conocidos[t]) return conocidos[t];
  if (enRango(n, SOLICITED, 104, 128)) return 'solicited-node, la usa NDP para preguntar la MAC';
  return 'de alcance de enlace';
}

function escribir(n, formato) {
  if (formato === 'expandida') return expandirIPv6(n);
  if (formato === 'sinceros') return gruposIPv6(n).map((x) => x.toString(16)).join(':');
  if (formato === 'mayus') return comprimirGrupos(n).toUpperCase();
  return comprimirGrupos(n);
}

function sortear(pesos) {
  const total = Object.values(pesos).reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (const [caso, peso] of Object.entries(pesos)) {
    x -= peso;
    if (x < 0) return caso;
  }
  return Object.keys(pesos)[0];
}

// ---------- Un paquete nuevo ----------

function nuevoPaquete(def, red, forzar = {}) {
  const caso = forzar.caso || sortear(def.casos);
  const rutas = red.rutas;
  let destino;
  let ruta = null;

  if (caso === 'linklocal') destino = LINK_LOCAL | idInterfaz();
  else if (caso === 'multicast') destino = multicastAzar(red);
  else if (caso === 'propia') destino = red.propia;
  else {
    const chicas = rutas.filter((r) => r.mtu < 9000);
    ruta = forzar.ruta !== undefined ? rutas[forzar.ruta] : elegir(caso === 'mtu' && chicas.length ? chicas : rutas);
    for (let i = 0; i < 6; i++) {
      destino = direccionEn(ruta, rutas) ?? (ruta.base | 2n);
      if (destino !== red.propia) break;
    }
  }

  const p = { caso, destino, texto: escribir(destino, forzar.formato || elegir(def.formatos)) };
  const deEnlace = caso === 'linklocal' || caso === 'multicast';
  p.origen = comprimirGrupos(deEnlace
    ? LINK_LOCAL | idInterfaz()
    : Math.random() < 0.4 ? direccionEn(elegir(rutas), rutas) ?? globalAfuera() : globalAfuera());

  if (def.ver.hop) {
    if (caso === 'hop') p.hop = 1;
    else if (deEnlace) p.hop = elegir([1, 255]);
    else p.hop = elegir([64, 64, 128, 255, 2, 3, 32]);
  }
  if (def.ver.tam) {
    const sale = ruta && masEspecifica(destino, rutas);
    if (caso === 'mtu' && sale) p.tam = elegir([sale.mtu + entero(1, 200), sale.mtu + entero(200, 1400), sale.mtu < 1500 ? 1500 : sale.mtu + 20]);
    else if (sale) p.tam = elegir([entero(60, 600), entero(600, sale.mtu), sale.mtu, sale.mtu - entero(1, 60), 1280]);
    else p.tam = entero(64, 300);
  }
  return p;
}

// ---------- Qué hace el router: las reglas en el orden en que las aplica ----------

function resolver(p, red) {
  const n = p.destino;
  const t = comprimirGrupos(n);
  const nota = p.hop !== undefined && p.hop <= 1 ? ' El Hop Limit solo importa cuando hay que reenviar.' : '';

  if (red.propia !== undefined && n === red.propia)
    return { accion: 'router', porque: `${t} es la dirección del propio router: el paquete es para él.${nota}` };
  if (enRango(n, MULTI_ENLACE, 16, 128))
    return { accion: 'router', porque: `${t} es multicast de enlace (${nombreMulticast(n)}): el router lo procesa, pero ff02::/16 nunca se reenvía.${nota}` };
  if (enRango(n, LINK_LOCAL, 10, 128))
    return { accion: 'descartar', porque: `${t} es link-local (fe80::/10): solo sirve dentro del enlace, un router nunca la reenvía.` };
  if (p.hop !== undefined && p.hop <= 1)
    return { accion: 'descartar', porque: `Hop Limit ${p.hop}: al restarle 1 queda en 0. Se descarta y se avisa con ICMPv6 Time Exceeded.` };

  const r = masEspecifica(n, red.rutas);
  if (!r) return { accion: 'descartar', porque: `Ninguna ruta coincide con ${t} y no hay ruta por defecto.` };
  if (p.tam !== undefined && p.tam > r.mtu)
    return { accion: 'descartar', porque: `Saldría por ${r.iface}, pero mide ${p.tam} bytes y la MTU es ${r.mtu}. En IPv6 los routers no fragmentan: se descarta y se avisa con ICMPv6 Packet Too Big.` };

  const coinciden = red.rutas.filter((x) => dentro(n, x)).length;
  let porque = coinciden > 1
    ? `Coinciden ${coinciden} rutas y gana la más específica: ${r.texto} → ${r.iface}.`
    : `${t} cae en ${r.texto} → ${r.iface}.`;
  if (p.hop === 2) porque += ' Con Hop Limit 2 todavía pasa: sale con 1.';
  if (p.tam !== undefined && p.tam === r.mtu) porque += ' Mide justo la MTU, así que entra.';
  return { accion: r.iface, porque };
}

// ---------- Las tablas de ruteo ----------

function tresRedes({ propia = false, mtus = [1500, 1500, 1500] } = {}) {
  const rutas = distintos(3, 1, 0xfff).map((g, i) => nuevaRuta('eth' + i, red48(g), 48, mtus[i]));
  return propia ? { rutas, propia: rutas[entero(0, 2)].base | 1n } : { rutas };
}

function redAnidada(mtus = [1500, 1500, 1500, 1500]) {
  const g = entero(1, 0xfff);
  const s = entero(1, 0xff);
  const rutas = [
    nuevaRuta('eth0', DOC32, 32, mtus[0]),
    nuevaRuta('eth1', red48(g), 48, mtus[1]),
    nuevaRuta('eth2', red64(g, s), 64, mtus[2]),
    nuevaRuta('eth3', 0n, 0, mtus[3]),
  ];
  return { rutas, propia: red64(g, s) | 1n };
}

const TODOS_LOS_FORMATOS = ['comprimida', 'comprimida', 'expandida', 'sinceros'];

const NIVELES = [
  {
    nombre: 'Primeros paquetes',
    regla: 'Mandá cada paquete por la interfaz cuyo prefijo contiene al destino.',
    texto: [
      'Sos un router. Cada paquete trae una dirección de destino, y tu tabla de ruteo dice qué prefijo sale por cada interfaz.',
      'Fijate en qué prefijo cae el destino y mandalo por esa interfaz. El origen no importa: un router decide solo mirando el destino.',
    ],
    ejemplo: { caso: 'ruta' },
    meta: 12, intervalo: [3200, 2800],
    acciones: {}, ver: {},
    formatos: ['comprimida'],
    casos: { ruta: 1 },
    armar() {
      const [a, b] = distintos(2, 1, 0xfff);
      return { rutas: [nuevaRuta('eth0', red48(a), 48), nuevaRuta('eth1', red48(b), 48)] };
    },
  },
  {
    nombre: 'Ceros a la izquierda',
    regla: 'La misma dirección puede venir completa o abreviada.',
    texto: [
      'Ahora los destinos llegan escritos de distintas formas: 2001:0db8:00a0:0000:0000:0000:0000:0042 es lo mismo que 2001:db8:a0::42.',
      'Ojo con los ceros: en cada grupo solo se pueden sacar los de la izquierda. 00a0 se abrevia a0, nunca a.',
    ],
    ejemplo: { caso: 'ruta', formato: 'expandida' },
    meta: 14, intervalo: [3200, 2700],
    acciones: {}, ver: {},
    formatos: ['comprimida', 'expandida', 'sinceros'],
    casos: { ruta: 1 },
    armar() {
      const v = entero(1, 0xf);
      const grupos = mezclar([v, v << 4, v << 8, (v << 4) | v]);
      return { rutas: grupos.map((g, i) => nuevaRuta('eth' + i, red48(g), 48)) };
    },
  },
  {
    nombre: 'Link-local',
    regla: 'fe80::/10 nunca se reenvía: Descartar.',
    texto: [
      'Las direcciones que empiezan con fe80 son link-local. Cada interfaz tiene una y sirven para hablar con los vecinos del mismo enlace, por ejemplo en NDP.',
      'Fuera de su enlace no significan nada, así que un router nunca las reenvía. Si llega una: Descartar.',
    ],
    ejemplo: { caso: 'linklocal' },
    meta: 14, intervalo: [3000, 2600],
    acciones: { descartar: true }, ver: {},
    formatos: TODOS_LOS_FORMATOS,
    casos: { ruta: 3, linklocal: 1 },
    armar: () => tresRedes(),
  },
  {
    nombre: 'Para el router',
    regla: 'Su propia dirección y el multicast ff02::/16 son para el router.',
    texto: [
      'Algunos paquetes no se reenvían porque son para el router mismo: los que van a su propia dirección y los multicast de enlace, que empiezan con ff02.',
      'Por ejemplo ff02::1 (todos los nodos), ff02::2 (todos los routers) o la solicited-node ff02::1:ff…, que usa NDP para preguntar la MAC. Para esos: Router.',
    ],
    ejemplo: { caso: 'multicast' },
    meta: 16, intervalo: [3000, 2500],
    acciones: { descartar: true, router: true }, ver: {},
    formatos: TODOS_LOS_FORMATOS,
    casos: { ruta: 3, linklocal: 0.7, multicast: 1, propia: 0.6 },
    armar: () => tresRedes({ propia: true }),
  },
  {
    nombre: 'Hop Limit',
    regla: 'Hop Limit 1 o menos: no se puede reenviar.',
    texto: [
      'Cada router le resta 1 al Hop Limit antes de reenviar (es el TTL de IPv4). Así un paquete no puede dar vueltas para siempre.',
      'Si al restarle queda en 0, se descarta y el router avisa con ICMPv6 Time Exceeded. Con Hop Limit 1: Descartar. Con 2 todavía pasa.',
    ],
    ejemplo: { caso: 'hop' },
    meta: 16, intervalo: [2900, 2400],
    acciones: { descartar: true, router: true }, ver: { hop: true },
    formatos: TODOS_LOS_FORMATOS,
    casos: { ruta: 3, hop: 1.4, linklocal: 0.5, multicast: 0.6, propia: 0.3 },
    armar: () => tresRedes({ propia: true }),
  },
  {
    nombre: 'Prefijo más largo',
    regla: 'Si coinciden varias rutas, gana la más específica.',
    texto: [
      'Ahora las rutas se pisan: 2001:db8::/32 contiene a una /48, que a su vez contiene a una /64. Y ::/0 es la ruta por defecto, que coincide con todo.',
      'Cuando un destino coincide con varias, gana la de prefijo más largo. La ruta por defecto se usa solo si no hay otra.',
    ],
    ejemplo: { caso: 'ruta', ruta: 2 },
    meta: 18, intervalo: [3000, 2500],
    acciones: { descartar: true, router: true }, ver: { hop: true },
    formatos: TODOS_LOS_FORMATOS,
    casos: { ruta: 5, hop: 0.6, linklocal: 0.5, multicast: 0.5, propia: 0.3 },
    armar: () => redAnidada(),
  },
  {
    nombre: 'MTU',
    regla: 'Si el paquete no entra en la MTU de la salida: Descartar.',
    texto: [
      'Cada interfaz tiene una MTU: el tamaño máximo de paquete que puede pasar. En IPv6 el mínimo es 1280 bytes.',
      'A diferencia de IPv4, en IPv6 los routers no fragmentan. Si el paquete es más grande que la MTU de la interfaz de salida, se descarta y se avisa al origen con ICMPv6 Packet Too Big.',
    ],
    ejemplo: { caso: 'mtu' },
    meta: 18, intervalo: [3000, 2500],
    acciones: { descartar: true, router: true }, ver: { hop: true, tam: true },
    formatos: TODOS_LOS_FORMATOS,
    casos: { ruta: 3.4, mtu: 1.2, hop: 0.4, linklocal: 0.4, multicast: 0.4, propia: 0.2 },
    armar: () => tresRedes({ propia: true, mtus: mezclar([1500, 1280, 9000]) }),
  },
  {
    nombre: 'Hora pico',
    regla: 'Todas las reglas juntas y más rápido.',
    texto: [
      'El último nivel: rutas que se pisan, MTU distintas, Hop Limit, link-local y paquetes para el router, todo junto.',
      'Ahora también llegan destinos en mayúsculas. Llegan más rápido que nunca: no dejes que se llene el buffer.',
    ],
    ejemplo: { caso: 'mtu' },
    meta: 24, intervalo: [2700, 2000],
    acciones: { descartar: true, router: true }, ver: { hop: true, tam: true },
    formatos: [...TODOS_LOS_FORMATOS, 'mayus'],
    casos: { ruta: 4, mtu: 1.2, hop: 0.8, linklocal: 0.6, multicast: 0.6, propia: 0.3 },
    armar: () => redAnidada(mezclar([1500, 1500, 1280, 9000])),
  },
];

const INFINITO = {
  nombre: 'Infinito',
  regla: 'Todas las reglas, sin final. Cada 20 paquetes cambia la tabla.',
  texto: [
    'Todas las reglas juntas y sin final. Arranca tranquilo y cada vez los paquetes llegan más rápido.',
    'Cada 20 paquetes cambia la tabla de ruteo, así que mirá bien los prefijos nuevos. Tenés 3 vidas.',
  ],
  ejemplo: { caso: 'ruta' },
  meta: Infinity, intervalo: [3000, 1400],
  acciones: { descartar: true, router: true }, ver: { hop: true, tam: true },
  formatos: [...TODOS_LOS_FORMATOS, 'mayus'],
  casos: { ruta: 4, mtu: 1, hop: 0.8, linklocal: 0.6, multicast: 0.6, propia: 0.3 },
  armar: () => redAnidada(mezclar([1500, 1500, 1280, 9000])),
};
