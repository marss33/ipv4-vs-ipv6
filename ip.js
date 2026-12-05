// Funciones para trabajar con direcciones IPv4 e IPv6.
// Todas las direcciones se guardan como BigInt (32 o 128 bits), así las
// cuentas de máscaras y rangos son iguales para las dos versiones.

function parseIPv4(texto) {
  const partes = texto.trim().split('.');
  if (partes.length !== 4) return null;
  let n = 0n;
  for (const p of partes) {
    // sin ceros a la izquierda ("010" podría leerse como octal)
    if (!/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255) return null;
    n = (n << 8n) | BigInt(p);
  }
  return n;
}

function parseIPv6(texto) {
  let s = texto.trim().toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(s)) return null;

  // IPv6 con una IPv4 al final, por ejemplo ::ffff:192.168.0.1
  if (s.includes('.')) {
    const ultimo = s.lastIndexOf(':');
    const v4 = parseIPv4(s.slice(ultimo + 1));
    if (v4 === null) return null;
    s = s.slice(0, ultimo + 1) + (v4 >> 16n).toString(16) + ':' + (v4 & 0xffffn).toString(16);
  }

  // "::" reemplaza uno o más grupos de ceros y puede aparecer una sola vez
  const mitades = s.split('::');
  if (mitades.length > 2) return null;
  const grupos = (p) => (p === '' ? [] : p.split(':'));
  let todos = grupos(mitades[0]);
  if (mitades.length === 2) {
    const der = grupos(mitades[1]);
    const faltan = 8 - todos.length - der.length;
    if (faltan < 1) return null;
    todos = [...todos, ...Array(faltan).fill('0'), ...der];
  }
  if (todos.length !== 8) return null;

  let n = 0n;
  for (const g of todos) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

function formatIPv4(n) {
  return [24n, 16n, 8n, 0n].map((d) => ((n >> d) & 0xffn).toString()).join('.');
}

function gruposIPv6(n) {
  const g = [];
  for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  return g;
}

// Forma larga: los 8 grupos con sus 4 dígitos
function expandirIPv6(n) {
  return gruposIPv6(n).map((x) => x.toString(16).padStart(4, '0')).join(':');
}

// Forma corta según RFC 5952: sin ceros a la izquierda y "::" en la
// secuencia de ceros más larga (si hay empate, la primera)
function comprimirIPv6(n) {
  if (n >> 32n === 0xffffn) return '::ffff:' + formatIPv4(n & 0xffffffffn);
  const g = gruposIPv6(n);
  let mejorIni = -1;
  let mejorLargo = 0;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) { i++; continue; }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > mejorLargo) { mejorLargo = j - i; mejorIni = i; }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (mejorLargo < 2) return hex.join(':');
  return hex.slice(0, mejorIni).join(':') + '::' + hex.slice(mejorIni + mejorLargo).join(':');
}

function mascara(bits, prefijo) {
  if (prefijo === 0) return 0n;
  return ((1n << BigInt(prefijo)) - 1n) << BigInt(bits - prefijo);
}

function enRango(n, base, prefijo, bits) {
  const m = mascara(bits, prefijo);
  return (n & m) === (base & m);
}

const TIPOS_V4 = [
  ['255.255.255.255', 32, 'Broadcast limitado'],
  ['0.0.0.0', 8, '"Esta red" (no se usa como destino)'],
  ['10.0.0.0', 8, 'Privada (RFC 1918)'],
  ['100.64.0.0', 10, 'Compartida para CGNAT de los ISP'],
  ['127.0.0.0', 8, 'Loopback'],
  ['169.254.0.0', 16, 'Link-local (APIPA)'],
  ['172.16.0.0', 12, 'Privada (RFC 1918)'],
  ['192.168.0.0', 16, 'Privada (RFC 1918)'],
  ['192.0.2.0', 24, 'Documentación'],
  ['198.51.100.0', 24, 'Documentación'],
  ['203.0.113.0', 24, 'Documentación'],
  ['224.0.0.0', 4, 'Multicast'],
  ['240.0.0.0', 4, 'Reservada'],
];

const TIPOS_V6 = [
  ['::', 128, 'No especificada'],
  ['::1', 128, 'Loopback'],
  ['::ffff:0:0', 96, 'IPv4 mapeada en IPv6'],
  ['2001:db8::', 32, 'Documentación'],
  ['2002::', 16, '6to4 (transición)'],
  ['fc00::', 7, 'Local única (ULA, parecida a las privadas de IPv4)'],
  ['fe80::', 10, 'Link-local'],
  ['ff00::', 8, 'Multicast'],
  ['2000::', 3, 'Unicast global (pública)'],
];

function tipoDe(n, version) {
  const bits = version === 4 ? 32 : 128;
  const lista = version === 4 ? TIPOS_V4 : TIPOS_V6;
  const parse = version === 4 ? parseIPv4 : parseIPv6;
  for (const [base, pre, nombre] of lista) {
    if (enRango(n, parse(base), pre, bits)) return nombre;
  }
  return version === 4 ? 'Pública' : 'Reservada / sin asignar';
}

function claseIPv4(n) {
  const o = Number(n >> 24n);
  if (o < 128) return 'A';
  if (o < 192) return 'B';
  if (o < 224) return 'C';
  if (o < 240) return 'D (multicast)';
  return 'E (experimental)';
}

// 340282366920938463463374607431768211456 -> "≈ 3,4 × 10^38"
function aproximado(n) {
  const s = n.toString();
  if (s.length <= 9) return n.toLocaleString('es-AR');
  return '≈ ' + s[0] + ',' + s[1] + ' × 10^' + (s.length - 1);
}

// Analiza "dirección" o "dirección/prefijo" y devuelve un objeto con todo
// lo que muestra la página, o { error } si no es válida.
function analizar(texto) {
  const partes = texto.trim().split('/');
  if (partes.length > 2 || partes[0] === '') return { error: 'Escribí una dirección, por ejemplo 192.168.1.10/24' };

  const version = partes[0].includes(':') ? 6 : 4;
  const bits = version === 4 ? 32 : 128;
  const n = version === 4 ? parseIPv4(partes[0]) : parseIPv6(partes[0]);
  if (n === null) return { error: `No es una dirección IPv${version} válida` };

  let prefijo;
  let prefijoPorDefecto = false;
  if (partes.length === 2) {
    if (!/^\d{1,3}$/.test(partes[1]) || Number(partes[1]) > bits) {
      return { error: `El prefijo tiene que ir de 0 a ${bits}` };
    }
    prefijo = Number(partes[1]);
  } else {
    prefijoPorDefecto = true;
    if (version === 6) prefijo = 64;
    else prefijo = { A: 8, B: 16, C: 24 }[claseIPv4(n)] ?? 32;
  }

  const m = mascara(bits, prefijo);
  const todos = (1n << BigInt(bits)) - 1n;
  const red = n & m;
  const ultima = red | (todos ^ m);
  const r = { version, bits, n, prefijo, prefijoPorDefecto, tipo: tipoDe(n, version), datos: [] };
  const d = (nombre, valor) => r.datos.push([nombre, valor]);

  if (version === 4) {
    const libres = 32 - prefijo;
    const hosts = prefijo === 32 ? 1n : prefijo === 31 ? 2n : (1n << BigInt(libres)) - 2n;
    d('Dirección', formatIPv4(n));
    d('Tipo', r.tipo);
    d('Clase (sistema viejo)', claseIPv4(n));
    d('Máscara', `${formatIPv4(m)} (/${prefijo})${prefijoPorDefecto ? ' — por clase, no la escribiste' : ''}`);
    d('Wildcard', formatIPv4(todos ^ m));
    d('Red', formatIPv4(red));
    if (prefijo <= 30) {
      d('Broadcast', formatIPv4(ultima));
      d('Hosts usables', `${formatIPv4(red + 1n)} a ${formatIPv4(ultima - 1n)}`);
    }
    d('Cantidad de hosts', hosts.toLocaleString('es-AR') + (prefijo === 31 ? ' (enlace punto a punto)' : ''));
    d('Hexadecimal', '0x' + n.toString(16).padStart(8, '0'));
    d('En IPv6 (mapeada)', '::ffff:' + formatIPv4(n));
    d('Prefijo 6to4', comprimirIPv6((0x2002n << 112n) | (n << 80n)) + '/48');
  } else {
    d('Forma corta', comprimirIPv6(n));
    d('Forma completa', expandirIPv6(n));
    d('Tipo', r.tipo);
    d('Prefijo', `/${prefijo}${prefijoPorDefecto ? ' — /64 es lo típico para una LAN, no lo escribiste' : ''}`);
    d('Red', comprimirIPv6(red) + '/' + prefijo);
    d('Rango', `${comprimirIPv6(red)} a ${comprimirIPv6(ultima)}`);
    d('Direcciones en la red', aproximado(1n << BigInt(128 - prefijo)));
    if (prefijo < 64) d('Subredes /64 que entran', aproximado(1n << BigInt(64 - prefijo)));
    if (prefijo === 64) d('ID de interfaz', expandirIPv6(n & ((1n << 64n) - 1n)).slice(20));
    if (n >> 32n === 0xffffn) d('IPv4 adentro', formatIPv4(n & 0xffffffffn));
    d('No hay broadcast', 'IPv6 usa multicast (ff02::1 = todos los nodos del enlace)');
  }
  return r;
}

// MAC -> identificador de interfaz EUI-64 (lo usa SLAAC para armarse su dirección)
function eui64(mac) {
  const limpio = mac.trim().toLowerCase().replace(/[-:.]/g, '');
  if (!/^[0-9a-f]{12}$/.test(limpio)) return null;
  const b = limpio.match(/../g).map((h) => parseInt(h, 16));
  const primeroOriginal = b[0];
  b[0] ^= 0x02; // se invierte el bit U/L (7mo bit del primer byte)
  const id = [b[0], b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]];
  let idn = 0n;
  for (const x of id) idn = (idn << 8n) | BigInt(x);
  const hex = (x) => x.toString(16).padStart(2, '0');
  return {
    pasos: [
      ['MAC', [primeroOriginal, ...b.slice(1)].map(hex).join(':')],
      ['Partir al medio y meter ff:fe', [primeroOriginal, b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]].map(hex).join(':')],
      ['Invertir el bit U/L', `${hex(primeroOriginal)} → ${hex(b[0])}`],
      ['ID de interfaz', expandirIPv6(idn).slice(20)],
      ['Dirección link-local', comprimirIPv6((0xfe80n << 112n) | idn)],
    ],
  };
}
