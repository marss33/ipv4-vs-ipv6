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

function gruposABigInt(g) {
  return g.reduce((n, x) => (n << 16n) | BigInt(x), 0n);
}

// Forma larga: los 8 grupos con sus 4 dígitos
function expandirIPv6(n) {
  return gruposIPv6(n).map((x) => x.toString(16).padStart(4, '0')).join(':');
}

// La secuencia de grupos en cero más larga (si hay empate, la primera)
function mayorCorridaDeCeros(g) {
  const corridas = [];
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) { i++; continue; }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    corridas.push({ ini: i, largo: j - i });
    i = j;
  }
  let mejor = { ini: -1, largo: 0 };
  for (const c of corridas) if (c.largo > mejor.largo) mejor = c;
  const empate = corridas.some((c) => c !== mejor && c.largo === mejor.largo && mejor.largo >= 2);
  const cerosAfuera = g.some((x, i) => x === 0 && (i < mejor.ini || i >= mejor.ini + mejor.largo)) || mejor.largo < 2;
  return { ...mejor, empate, cerosAfuera };
}

// Forma corta (RFC 5952), solo con hexa
function comprimirGrupos(n) {
  const g = gruposIPv6(n);
  const { ini, largo } = mayorCorridaDeCeros(g);
  const hex = g.map((x) => x.toString(16));
  if (largo < 2) return hex.join(':');
  return hex.slice(0, ini).join(':') + '::' + hex.slice(ini + largo).join(':');
}

// Igual que la anterior, pero las IPv4 mapeadas se escriben como ::ffff:a.b.c.d
function comprimirIPv6(n) {
  if (n >> 32n === 0xffffn) return '::ffff:' + formatIPv4(n & 0xffffffffn);
  return comprimirGrupos(n);
}

// Los pasos para abreviar (o expandir) una dirección, para mostrarlos de a uno
function pasosAbreviar(texto) {
  const limpio = texto.trim().replace(/\/\d+$/, '');
  if (!limpio.includes(':')) return { error: 'Escribí una dirección IPv6, por ejemplo 2001:0db8:0000:130f:0000:0000:0872:140b' };
  const n = parseIPv6(limpio);
  if (n === null) return { error: 'No es una dirección IPv6 válida' };
  const g = gruposIPv6(n);
  let gruposEscritos = null;
  if (limpio.includes('::')) gruposEscritos = limpio.split(':').filter((x) => x !== '').length;
  if (limpio.includes('.')) gruposEscritos = gruposEscritos === null ? null : gruposEscritos + 1;
  return {
    n,
    completa: g.map((x) => x.toString(16).padStart(4, '0')),
    sinCeros: g.map((x) => x.toString(16)),
    corrida: mayorCorridaDeCeros(g),
    final: comprimirGrupos(n),
    gruposEscritos,
  };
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
  ['64:ff9b::', 96, 'NAT64 (IPv4 traducida)'],
  ['2001:db8::', 32, 'Documentación'],
  ['2002::', 16, '6to4 (túnel)'],
  ['fc00::', 7, 'Local única (ULA, como las privadas de IPv4)'],
  ['fe80::', 10, 'Link-local'],
  ['ff02::1', 128, 'Multicast: todos los nodos del enlace'],
  ['ff02::2', 128, 'Multicast: todos los routers del enlace'],
  ['ff02::1:ff00:0', 104, 'Multicast solicited-node (lo usa NDP en vez de ARP)'],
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

const hex2 = (x) => x.toString(16).padStart(2, '0');

// Si el ID de interfaz tiene ff:fe en el medio, se armó con EUI-64:
// se puede recuperar la MAC deshaciendo los pasos
function macDesdeEUI64(n) {
  const id = n & ((1n << 64n) - 1n);
  if (((id >> 24n) & 0xffffn) !== 0xfffen) return null;
  const b = [];
  for (let i = 7; i >= 0; i--) b.push(Number((id >> BigInt(i * 8)) & 0xffn));
  return [b[0] ^ 0x02, b[1], b[2], b[5], b[6], b[7]].map(hex2).join(':');
}

// Separa "dirección/prefijo"; devuelve { version, bits, n, prefijo, ... } o { error }
function leerDireccion(texto) {
  const partes = texto.trim().split('/');
  if (partes.length > 2 || partes[0] === '') return { error: 'Escribí una dirección, por ejemplo 192.168.1.10/24' };
  const version = partes[0].includes(':') ? 6 : 4;
  const bits = version === 4 ? 32 : 128;
  const n = version === 4 ? parseIPv4(partes[0]) : parseIPv6(partes[0]);
  if (n === null) return { error: `No es una dirección IPv${version} válida` };

  if (partes.length === 2) {
    if (!/^\d{1,3}$/.test(partes[1]) || Number(partes[1]) > bits) {
      return { error: `El prefijo tiene que ir de 0 a ${bits}` };
    }
    return { version, bits, n, prefijo: Number(partes[1]), prefijoPorDefecto: false };
  }
  let prefijo = 64;
  if (version === 4) prefijo = { A: 8, B: 16, C: 24 }[claseIPv4(n)] ?? 32;
  return { version, bits, n, prefijo, prefijoPorDefecto: true };
}

// Todo lo que muestra el analizador de direcciones
function analizar(texto) {
  const r = leerDireccion(texto);
  if (r.error) return r;
  const { version, bits, n, prefijo, prefijoPorDefecto } = r;

  const m = mascara(bits, prefijo);
  const todos = (1n << BigInt(bits)) - 1n;
  const red = n & m;
  const ultima = red | (todos ^ m);
  r.tipo = tipoDe(n, version);
  r.datos = [];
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
    d('Para NAT64', comprimirGrupos((0x64ff9bn << 96n) | n));
  } else {
    d('Forma corta', comprimirIPv6(n));
    d('Forma completa', expandirIPv6(n));
    d('Tipo', r.tipo);
    d('Prefijo', `/${prefijo}${prefijoPorDefecto ? ' — /64 es lo típico para una LAN, no lo escribiste' : ''}`);
    d('Red', comprimirIPv6(red) + '/' + prefijo);
    d('Rango', `${comprimirIPv6(red)} a ${comprimirIPv6(ultima)}`);
    d('Direcciones en la red', aproximado(1n << BigInt(128 - prefijo)));
    if (prefijo < 64) d('Subredes /64 que entran', aproximado(1n << BigInt(64 - prefijo)));
    if (prefijo === 64) d('ID de interfaz (host)', expandirIPv6(n & ((1n << 64n) - 1n)).slice(20));
    const mac = n >> 120n === 0xffn ? null : macDesdeEUI64(n);
    if (mac) d('Armada con EUI-64', `sí, a partir de la MAC ${mac}`);
    if (n >> 32n === 0xffffn || n >> 32n === 0x64ff9bn << 64n) d('IPv4 adentro', formatIPv4(n & 0xffffffffn));
    if (n >> 112n === 0x2002n) d('IPv4 del túnel 6to4', formatIPv4((n >> 80n) & 0xffffffffn));
    d('No hay broadcast', 'IPv6 usa multicast (ff02::1 = todos los nodos del enlace)');
  }
  return r;
}

// Divide una red en "cantidad" subredes del mismo tamaño
function subredes(texto, cantidad) {
  const r = leerDireccion(texto);
  if (r.error) return r;
  if (r.prefijoPorDefecto) return { error: 'Escribí la red con su prefijo, por ejemplo 192.168.0.0/24' };
  if (!Number.isInteger(cantidad) || cantidad < 2) return { error: 'Pedí al menos 2 subredes' };
  if (cantidad > 1048576) return { error: 'Son demasiadas, probá con menos de un millón' };

  const { version, bits, prefijo } = r;
  const prestados = Math.ceil(Math.log2(cantidad));
  const nuevo = prefijo + prestados;
  const limite = version === 4 ? 30 : 128;
  if (nuevo > limite) {
    return { error: `No entran: harían falta ${prestados} bits y el prefijo quedaría en /${nuevo}${version === 4 ? ', sin lugar para hosts' : ''}` };
  }
  const red = r.n & mascara(bits, prefijo);
  const tam = 1n << BigInt(bits - nuevo);
  const total = 2 ** prestados;
  const fmt = version === 4 ? formatIPv4 : comprimirIPv6;

  const indices = total <= 16 ? [...Array(total).keys()] : [0, 1, 2, 3, 4, 5, null, total - 2, total - 1];
  const filas = indices.map((i) => {
    if (i === null) return null;
    const base = red + BigInt(i) * tam;
    const fin = base + tam - 1n;
    if (version === 4) return [String(i + 1), `${fmt(base)}/${nuevo}`, fmt(base + 1n), fmt(fin - 1n), fmt(fin)];
    return [String(i + 1), `${fmt(base)}/${nuevo}`, fmt(fin)];
  });
  return {
    version, prefijo, nuevo, prestados, total, filas,
    ajustada: red !== r.n ? fmt(red) + '/' + prefijo : null,
    direcciones: tam,
    hosts: version === 4 ? tam - 2n : null,
  };
}

// Checksum de la cabecera IPv4: suma en complemento a uno de palabras de 16 bits
function checksumIPv4(bytes) {
  let suma = 0;
  for (let i = 0; i < bytes.length; i += 2) suma += (bytes[i] << 8) | bytes[i + 1];
  while (suma >> 16) suma = (suma & 0xffff) + (suma >> 16);
  return ~suma & 0xffff;
}

// MAC -> identificador de interfaz EUI-64 (lo usa SLAAC para armarse su dirección)
function bytesMAC(mac) {
  const limpio = mac.trim().toLowerCase().replace(/[-:.]/g, '');
  if (!/^[0-9a-f]{12}$/.test(limpio)) return null;
  return limpio.match(/../g).map((h) => parseInt(h, 16));
}

function idEUI64(mac) {
  const b = bytesMAC(mac);
  if (!b) return null;
  const id = [b[0] ^ 0x02, b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]];
  return id.reduce((n, x) => (n << 8n) | BigInt(x), 0n);
}

function eui64(mac) {
  const b = bytesMAC(mac);
  if (!b) return null;
  const idn = idEUI64(mac);
  return {
    linkLocal: comprimirIPv6((0xfe80n << 112n) | idn),
    pasos: [
      ['MAC (48 bits)', b.map(hex2).join(':')],
      ['Partir al medio y meter ff:fe', [b[0], b[1], b[2], 0xff, 0xfe, b[3], b[4], b[5]].map(hex2).join(':')],
      ['Invertir el bit U/L (7mo bit)', `${hex2(b[0])} → ${hex2(b[0] ^ 0x02)}   (${b[0].toString(2).padStart(8, '0')} → ${(b[0] ^ 0x02).toString(2).padStart(8, '0')})`],
      ['ID de interfaz (64 bits)', expandirIPv6(idn).slice(20)],
      ['Link-local (fe80::/64 + ID)', comprimirIPv6((0xfe80n << 112n) | idn)],
    ],
  };
}
