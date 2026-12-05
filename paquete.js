// Demostración: el mismo paquete en IPv4 y en IPv6 pasando por routers.
// En cada salto se ve qué tiene que hacer el router con cada versión.

const PROTOCOLOS = {
  0: 'Hop-by-Hop', 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6',
  43: 'Routing', 44: 'Fragment', 58: 'ICMPv6', 60: 'Destination Options',
};

const MTUS = [1500, 1500, 1500, 1400, 1280];

let P; // el paquete actual

function nuevoPaquete() {
  const proto = elegir([{ v4: 6, v6: 6 }, { v4: 17, v6: 17 }, { v4: 1, v6: 58 }]);
  const ext = elegir([[], [], [], [0], [43], [60], [0, 43]]);
  const datos = elegir([entero(40, 500), entero(500, 1200), entero(1300, 1460)]);
  const limite = elegir([64, 64, 128, 3]);
  const tos = elegir([0, 0, 0xb8]); // 0xb8 = prioridad alta (voz)
  P = {
    router: 0,
    registro: [],
    proto,
    ext,
    v4: {
      tos, datos, id: entero(0, 0xffff), df: Math.random() < 0.5, mf: false, ttl: limite,
      origen: parseIPv4(ipv4Publica()), destino: parseIPv4(ipv4Publica()),
      checksums: 0, descartado: false, cambios: new Set(),
    },
    v6: {
      tc: tos, flujo: entero(1, 0xfffff), datos: Math.min(datos, 1500 - 40 - ext.length * 8), hop: limite,
      origen: ipv6Global() | bitsAzar(64), destino: ipv6Global() | bitsAzar(64),
      reenvios: 0, descartado: false, cambios: new Set(),
    },
  };
}

// [nombre, bits, valor numérico, cómo mostrarlo]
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

function dibujarPaquete(cont, titulo, campos, estado) {
  cont.replaceChildren();
  const h = crear('h3', '', titulo);
  if (estado.descartado) h.append(crear('span', 'descartado', 'descartado'));
  cont.append(h);

  const grilla = crear('div', 'cabecera paquete' + (estado.descartado ? ' apagado' : ''));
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
  const vuelco = crear('p', 'vuelco');
  vuelco.append(crear('span', 'nota', `Así viaja la cabecera (${bytes.length} bytes): `), bytes.map(hex2).join(' '));
  cont.append(vuelco);
}

function dibujarCadena() {
  const cadena = crear('div', 'cadena');
  const eslabones = [['IPv6', P.ext.length ? P.ext[0] : P.proto.v6]];
  P.ext.forEach((e, i) => eslabones.push([PROTOCOLOS[e], P.ext[i + 1] ?? P.proto.v6]));
  for (const [nombre, siguiente] of eslabones) {
    const chip = crear('span', 'chip', nombre);
    chip.append(crear('small', '', ` Next Header = ${siguiente}`));
    cadena.append(chip, ' → ');
  }
  cadena.append(crear('span', 'chip', `${PROTOCOLOS[P.proto.v6]} + ${P.v6.datos} bytes de datos`));
  const nota = P.ext.length
    ? 'Las cabeceras de extensión se enganchan con Next Header, una atrás de la otra (8 bytes cada una acá).'
    : 'Este paquete no lleva cabeceras de extensión: Next Header apunta directo a los datos.';
  return [crear('p', 'nota', 'Cadena de cabeceras: ' + nota), cadena];
}

function dibujarTodo() {
  dibujarPaquete($('paquete-v4'), 'IPv4', camposV4(P.v4), P.v4);
  dibujarPaquete($('paquete-v6'), 'IPv6', camposV6(P.v6), P.v6);
  $('paquete-v6').append(...dibujarCadena());

  $('paquete-resumen').textContent = P.router === 0
    ? `Sale del origen con ${P.v4.ttl} saltos de vida. ${P.v4.df ? 'El IPv4 tiene DF = 1 (no fragmentar).' : 'El IPv4 se puede fragmentar (DF = 0).'}`
    : `Routers atravesados: ${P.router}. Checksums que recalculó IPv4: ${P.v4.checksums}. En IPv6: ninguno.` +
      (P.v6.reenvios ? ` Reenvíos de IPv6 por Packet Too Big: ${P.v6.reenvios}.` : '');

  const tabla = $('paquete-registro');
  tabla.replaceChildren();
  if (P.registro.length) filaTabla(tabla, ['Router', 'Qué hace con IPv4', 'Qué hace con IPv6'], 'th');
  for (const fila of P.registro) filaTabla(tabla, fila);
  $('paquete-router').disabled = P.v4.descartado && P.v6.descartado;
}

function routerV4(v, mtu) {
  if (v.descartado) return '—';
  if (v.ttl <= 1) {
    v.ttl = 0;
    v.descartado = true;
    v.cambios.add('TTL');
    return 'El TTL llega a 0: lo descarta y le avisa al origen con un ICMP "Time Exceeded".';
  }
  const antes = camposV4(v)[9][3];
  v.ttl--;
  v.cambios.add('TTL');
  const partes = [`Baja el TTL a ${v.ttl}.`];
  if (20 + v.datos > mtu) {
    if (v.df) {
      v.descartado = true;
      return `Mide ${20 + v.datos} bytes y no entra en el enlace (MTU ${mtu}). Tiene DF = 1: lo descarta y manda un ICMP "Fragmentation Needed".`;
    }
    const porFragmento = Math.floor((mtu - 20) / 8) * 8;
    const cantidad = Math.ceil(v.datos / porFragmento);
    partes.push(`Mide ${20 + v.datos} bytes y no entra en el enlace (MTU ${mtu}): lo parte en ${cantidad} fragmentos de hasta ${porFragmento} bytes de datos. Se ve el primero, con MF = 1; se vuelven a juntar recién en el destino.`);
    v.datos = porFragmento;
    v.mf = true;
    v.cambios.add('Longitud total').add('Flags');
  }
  v.checksums++;
  v.cambios.add('Checksum');
  partes.push(`Como cambió la cabecera, recalcula el checksum: ${antes} → ${camposV4(v)[9][3]}.`);
  return partes.join(' ');
}

function routerV6(v, mtu) {
  if (v.descartado) return '—';
  const tam = 40 + P.ext.length * 8 + v.datos;
  if (v.hop <= 1) {
    v.hop = 0;
    v.descartado = true;
    v.cambios.add('Hop Limit');
    return 'El Hop Limit llega a 0: lo descarta y manda un ICMPv6 "Time Exceeded".';
  }
  if (tam > mtu) {
    v.datos = mtu - 40 - P.ext.length * 8;
    v.reenvios++;
    v.cambios.add('Payload Length');
    return `Mide ${tam} bytes y no entra en el enlace (MTU ${mtu}). Los routers IPv6 no fragmentan: lo descarta y le manda al origen un ICMPv6 "Packet Too Big". El origen lo vuelve a mandar más chico, con ${v.datos} bytes de datos (Path MTU Discovery).`;
  }
  v.hop--;
  v.cambios.add('Hop Limit');
  let texto = `Baja el Hop Limit a ${v.hop}. No hay checksum ni fragmentación: no hace nada más.`;
  if (P.ext.includes(0)) texto += ' Lee la cabecera Hop-by-Hop (es la única extensión que revisan los routers).';
  return texto;
}

function pasarRouter() {
  P.router++;
  const mtu = elegir(MTUS);
  P.v4.cambios.clear();
  P.v6.cambios.clear();
  const m4 = routerV4(P.v4, mtu);
  const m6 = routerV6(P.v6, mtu);
  P.registro.unshift([`${P.router} (MTU ${mtu})`, m4, m6]);
  dibujarTodo();
}

$('paquete-router').onclick = pasarRouter;
$('paquete-azar').onclick = () => { nuevoPaquete(); dibujarTodo(); };
nuevoPaquete();
dibujarTodo();
