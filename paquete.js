// Demostración: el mismo paquete en IPv4 y en IPv6 viajando del origen al
// destino por varios routers. Cada versión avanza por su carril y en cada
// salto se ve qué tiene que hacer el router con ella.

const PROTOCOLOS = {
  0: 'Hop-by-Hop', 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6',
  43: 'Routing', 44: 'Fragment', 58: 'ICMPv6', 60: 'Destination Options',
};

const MTUS = [1500, 1500, 1500, 1400, 1280];

let P; // el paquete actual
let automatico = null;

function nuevoPaquete() {
  const proto = elegir([{ v4: 6, v6: 6 }, { v4: 17, v6: 17 }, { v4: 1, v6: 58 }]);
  const ext = elegir([[], [], [], [0], [43], [60], [0, 43]]);
  const datos = elegir([entero(40, 500), entero(500, 1200), entero(1300, 1460)]);
  const limite = elegir([64, 64, 128, 3, 2]);
  const tos = elegir([0, 0, 0xb8]); // 0xb8 = prioridad alta (voz)
  P = {
    paso: 0,
    registro: [],
    proto,
    ext,
    ruta: Array.from({ length: entero(3, 5) }, () => elegir(MTUS)),
    v4: {
      tos, datos, original: datos, fragmentos: 1, id: entero(0, 0xffff), df: Math.random() < 0.5, mf: false, ttl: limite,
      origen: parseIPv4(ipv4Publica()), destino: parseIPv4(ipv4Publica()),
      pos: 0, fin: null, checksums: 0, cambios: new Set(),
    },
    v6: {
      tc: tos, flujo: entero(1, 0xfffff), datos: Math.min(datos, 1500 - 40 - ext.length * 8), hop: limite,
      origen: ipv6Global() | bitsAzar(64), destino: ipv6Global() | bitsAzar(64),
      pos: 0, fin: null, reenvios: 0, cambios: new Set(),
    },
  };
  pararAutomatico();
  armarPista();
  dibujarTodo();
}

// ---------- Cabeceras como campos [nombre, bits, valor, cómo mostrarlo] ----------

function camposV4(v, conChecksum = true) {
  const flags = (v.df ? 2 : 0) | (v.mf ? 1 : 0);
  const campos = [
    ['Versión', 4, 4, '4'],
    ['HLEN', 4, 5, '5'],
    ['Tipo de servicio', 8, v.tos, '0x' + hex2(v.tos)],
    ['Longitud total', 16, 20 + v.datos, `${20 + v.datos} bytes`],
    ['Identificación', 16, v.id, '0x' + v.id.toString(16).padStart(4, '0')],
    ['Flags', 3, flags, flags.toString(2).padStart(3, '0')],
    ['Desplazamiento', 13, 0, '0'],
    ['TTL', 8, v.ttl, String(v.ttl)],
    ['Protocolo', 8, P.proto.v4, `${P.proto.v4} (${PROTOCOLOS[P.proto.v4]})`],
    ['Checksum', 16, 0, ''],
    ['Origen', 32, v.origen, formatIPv4(v.origen)],
    ['Destino', 32, v.destino, formatIPv4(v.destino)],
  ];
  if (conChecksum) {
    const c = checksumIPv4(aBytes(camposV4(v, false)));
    campos[9] = ['Checksum', 16, c, '0x' + c.toString(16).padStart(4, '0')];
  }
  return campos;
}

function camposV6(v) {
  const siguiente = P.ext.length ? P.ext[0] : P.proto.v6;
  const largo = P.ext.length * 8 + v.datos;
  return [
    ['Versión', 4, 6, '6'],
    ['Traffic Class', 8, v.tc, '0x' + hex2(v.tc)],
    ['Flow Label', 20, v.flujo, '0x' + v.flujo.toString(16).padStart(5, '0')],
    ['Payload Length', 16, largo, `${largo} bytes`],
    ['Next Header', 8, siguiente, `${siguiente} (${PROTOCOLOS[siguiente]})`],
    ['Hop Limit', 8, v.hop, String(v.hop)],
    ['Origen', 128, v.origen, comprimirIPv6(v.origen)],
    ['Destino', 128, v.destino, comprimirIPv6(v.destino)],
  ];
}

// Pone todos los campos uno atrás del otro y los corta en bytes, como viajan
function aBytes(campos) {
  let n = 0n;
  let total = 0;
  for (const [, bits, valor] of campos) {
    n = (n << BigInt(bits)) | BigInt(valor);
    total += bits;
  }
  const bytes = [];
  for (let i = total / 8 - 1; i >= 0; i--) bytes.push(Number((n >> BigInt(i * 8)) & 0xffn));
  return bytes;
}

// ---------- Qué hace cada router ----------

function saltoV4(v) {
  const n = P.ruta.length;
  if (v.fin) return '—';
  if (v.pos === n) {
    v.pos++;
    v.fin = 'llegó';
    return v.fragmentos > 1
      ? `Llega al destino, partido en ${v.fragmentos} fragmentos: el destino los junta usando Identificación y Desplazamiento.`
      : 'Llega al destino.';
  }
  const mtu = P.ruta[v.pos];
  const r = `R${v.pos + 1}`;
  v.pos++;
  if (v.ttl <= 1) {
    v.ttl = 0;
    v.fin = 'descartado';
    v.cambios.add('TTL');
    return `${r}: el TTL llega a 0. Lo descarta y le avisa al origen con un ICMP "Time Exceeded".`;
  }
  const antes = camposV4(v)[9][3];
  v.ttl--;
  v.cambios.add('TTL');
  const partes = [`${r}: baja el TTL a ${v.ttl}.`];
  if (20 + v.datos > mtu) {
    if (v.df) {
      v.fin = 'descartado';
      return `${r}: mide ${20 + v.datos} bytes y el enlace de salida es de ${mtu}. Tiene DF = 1, así que lo descarta y manda un ICMP "Fragmentation Needed".`;
    }
    const porFragmento = Math.floor((mtu - 20) / 8) * 8;
    v.datos = porFragmento;
    v.fragmentos = Math.ceil(v.original / porFragmento);
    v.mf = true;
    v.cambios.add('Longitud total').add('Flags');
    partes.push(`Mide más que el enlace (MTU ${mtu}): lo parte en fragmentos de hasta ${porFragmento} bytes de datos (se ve el primero, con MF = 1).`);
  }
  v.checksums++;
  v.cambios.add('Checksum');
  partes.push(`Como cambió la cabecera, recalcula el checksum: ${antes} → ${camposV4(v)[9][3]}.`);
  return partes.join(' ');
}

function saltoV6(v) {
  const n = P.ruta.length;
  if (v.fin) return '—';
  if (v.pos === n) {
    v.pos++;
    v.fin = 'llegó';
    return 'Llega al destino entero, sin fragmentar.';
  }
  const mtu = P.ruta[v.pos];
  const r = `R${v.pos + 1}`;
  const tam = 40 + P.ext.length * 8 + v.datos;
  if (v.hop <= 1) {
    v.pos++;
    v.hop = 0;
    v.fin = 'descartado';
    v.cambios.add('Hop Limit');
    return `${r}: el Hop Limit llega a 0. Lo descarta y manda un ICMPv6 "Time Exceeded".`;
  }
  if (tam > mtu) {
    v.datos = mtu - 40 - P.ext.length * 8;
    v.reenvios++;
    v.cambios.add('Payload Length');
    v.rebote = true;
    return `${r}: mide ${tam} bytes y el enlace es de ${mtu}. Los routers IPv6 no fragmentan: lo descarta y le manda al origen un "Packet Too Big". El origen lo vuelve a mandar con ${v.datos} bytes de datos (Path MTU Discovery), por eso este carril se atrasa un salto.`;
  }
  v.pos++;
  v.hop--;
  v.cambios.add('Hop Limit');
  let texto = `${r}: baja el Hop Limit a ${v.hop}. No hay checksum ni fragmentación: listo.`;
  if (P.ext.includes(0)) texto += ' Lee la cabecera Hop-by-Hop (la única extensión que revisan los routers).';
  return texto;
}

function siguienteSalto() {
  if (P.v4.fin && P.v6.fin) return;
  P.paso++;
  P.v4.cambios.clear();
  P.v6.cambios.clear();
  P.v6.rebote = false;
  P.registro.unshift([`Salto ${P.paso}`, saltoV4(P.v4), saltoV6(P.v6)]);
  dibujarTodo(true);
  if (P.v4.fin && P.v6.fin) pararAutomatico();
}

// ---------- Automático ----------

function pararAutomatico() {
  clearInterval(automatico);
  automatico = null;
  $('paquete-auto').textContent = '▶ Automático';
}

$('paquete-auto').onclick = () => {
  if (automatico) return pararAutomatico();
  if (P.v4.fin && P.v6.fin) nuevoPaquete();
  $('paquete-auto').textContent = '⏸ Pausa';
  siguienteSalto();
  automatico = setInterval(siguienteSalto, 1400);
};

document.addEventListener('cambio-vista', (e) => { if (e.detail !== 'paquete') pararAutomatico(); });

// ---------- Dibujo: la pista con los dos carriles ----------

function armarPista() {
  const n = P.ruta.length;
  const nombres = ['Origen', ...P.ruta.map((_, i) => `R${i + 1}`), 'Destino'];
  const pista = $('pista');
  pista.replaceChildren();
  for (const version of [4, 6]) {
    const carril = crear('div', 'carril v' + version);
    carril.id = 'carril-v' + version;
    carril.append(crear('div', 'carril-nombre', 'IPv' + version));
    const via = crear('div', 'via');
    via.append(crear('div', 'recorrido'));
    nombres.forEach((nombre, i) => {
      const nodo = crear('div', 'nodo' + (i === 0 || i === n + 1 ? ' extremo' : ''));
      nodo.style.left = (i / (n + 1)) * 100 + '%';
      nodo.append(crear('i', '', i === 0 ? '⌂' : i === n + 1 ? '◎' : '⇄'), crear('span', '', nombre));
      if (i > 0 && i <= n) nodo.append(crear('small', '', `MTU ${P.ruta[i - 1]}`));
      via.append(nodo);
    });
    via.append(crear('div', 'ficha'));
    carril.append(via);
    pista.append(carril);
  }
}

function actualizarCarril(version, v) {
  const n = P.ruta.length;
  const carril = $('carril-v' + version);
  const ficha = carril.querySelector('.ficha');
  const lugar = Math.min(v.pos, n + 1);
  ficha.style.left = (lugar / (n + 1)) * 100 + '%';
  carril.querySelector('.recorrido').style.width = (lugar / (n + 1)) * 100 + '%';
  const vida = version === 4 ? `TTL ${v.ttl}` : `Hop ${v.hop}`;
  ficha.textContent = v.fin === 'descartado' ? '✕ descartado' : v.fin === 'llegó' ? '✓ llegó' : vida;
  ficha.classList.toggle('muerta', v.fin === 'descartado');
  ficha.classList.toggle('llego', v.fin === 'llegó');
  if (v.rebote) {
    reanimar(ficha, 'rebote');
    ficha.append(crear('span', 'burbuja', 'Packet Too Big ↩'));
  }
}

function dibujarPaquete(cont, titulo, campos, estado) {
  cont.replaceChildren();
  const h = crear('h3', 'paquete-titulo', titulo);
  if (estado.fin === 'descartado') h.append(crear('span', 'descartado', 'descartado'));
  if (estado.fin === 'llegó') h.append(crear('span', 'llegado', 'llegó'));
  cont.append(h);

  const grilla = crear('div', 'cabecera paquete' + (estado.fin === 'descartado' ? ' apagado' : ''));
  for (const [nombre, bits, valor, mostrar] of campos) {
    const c = crear('div', 'campo');
    c.append(crear('small', '', nombre), crear('span', '', mostrar));
    const binario = BigInt(valor).toString(2).padStart(bits, '0');
    c.title = `${nombre}: ${bits} bits\n${bits <= 32 ? binario : mostrar}`;
    c.style.gridColumn = `span ${Math.min(bits, 32)}`;
    if (bits > 32) c.style.gridRow = `span ${bits / 32}`;
    if (estado.cambios.has(nombre)) c.classList.add('cambio');
    grilla.append(c);
  }
  cont.append(grilla);

  const bytes = aBytes(campos);
  cont.append(crear('p', 'vuelco', `Así viaja la cabecera (${bytes.length} bytes): ${bytes.map(hex2).join(' ')}`));
}

function dibujarCadena() {
  const cadena = crear('div', 'cadena');
  const eslabones = [['IPv6', P.ext.length ? P.ext[0] : P.proto.v6]];
  P.ext.forEach((e, i) => eslabones.push([PROTOCOLOS[e], P.ext[i + 1] ?? P.proto.v6]));
  eslabones.forEach(([nombre, siguiente], i) => {
    const chip = crear('span', 'chip', nombre);
    chip.style.setProperty('--i', i);
    chip.append(crear('small', '', ` Next Header = ${siguiente}`));
    cadena.append(chip, crear('span', 'separador', '→'));
  });
  const fin = crear('span', 'chip', `${PROTOCOLOS[P.proto.v6]} + ${P.v6.datos} bytes de datos`);
  fin.style.setProperty('--i', eslabones.length);
  cadena.append(fin);
  const nota = P.ext.length
    ? 'Cadena de cabeceras: las de extensión se enganchan con Next Header, una atrás de la otra (8 bytes cada una acá).'
    : 'Cadena de cabeceras: este paquete no lleva extensiones, Next Header apunta directo a los datos.';
  return [crear('p', 'nota', nota), cadena];
}

function dibujarResumen() {
  const { v4, v6 } = P;
  const cont = $('paquete-resumen');
  if (P.paso === 0) {
    cont.textContent = `Ruta de ${P.ruta.length} routers. Sale con ${v4.ttl} saltos de vida. ` +
      (v4.df ? 'El IPv4 tiene DF = 1 (no se puede fragmentar).' : 'El IPv4 se puede fragmentar (DF = 0).');
    return;
  }
  const estado = (v) => (v.fin === 'llegó' ? 'llegó ✓' : v.fin === 'descartado' ? 'descartado ✕' : 'en camino');
  const e4 = crear('span', 'estado-carril v4', `IPv4 ${estado(v4)} · ${v4.checksums} checksums recalculados` + (v4.fragmentos > 1 ? ` · ${v4.fragmentos} fragmentos` : ''));
  const e6 = crear('span', 'estado-carril v6', `IPv6 ${estado(v6)} · 0 checksums` + (v6.reenvios ? ` · ${v6.reenvios} Packet Too Big` : ''));
  cont.replaceChildren(e4, e6);
}

function dibujarTodo(nuevoPaso = false) {
  actualizarCarril(4, P.v4);
  actualizarCarril(6, P.v6);
  dibujarPaquete($('paquete-v4'), 'Cabecera IPv4', camposV4(P.v4), P.v4);
  dibujarPaquete($('paquete-v6'), 'Cabecera IPv6', camposV6(P.v6), P.v6);
  $('paquete-v6').append(...dibujarCadena());
  dibujarResumen();

  const tabla = $('paquete-registro');
  tabla.replaceChildren();
  if (P.registro.length) filaTabla(tabla, ['', 'IPv4', 'IPv6'], 'th');
  P.registro.forEach((fila, i) => {
    const tr = filaTabla(tabla, fila);
    if (i === 0 && nuevoPaso) tr.className = 'nuevo-paso';
  });
  $('registro-vacio').hidden = P.registro.length > 0;
  $('paquete-router').disabled = !!(P.v4.fin && P.v6.fin);
}

$('paquete-router').onclick = () => { pararAutomatico(); siguienteSalto(); };
$('paquete-azar').onclick = nuevoPaquete;
nuevoPaquete();
