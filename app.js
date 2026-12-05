// La parte de la página: lee los formularios y dibuja los resultados.
// Las cuentas están en ip.js y los ejemplos al azar en azar.js.

const $ = (id) => document.getElementById(id);

function crear(tag, clase, texto) {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function filaTabla(tabla, celdas, tagCelda = 'td') {
  const tr = tabla.insertRow();
  for (const c of celdas) tr.appendChild(c instanceof Node ? c : crear(tagCelda, '', c));
  return tr;
}

function alEnviar(idForm, funcion) {
  $(idForm).onsubmit = (ev) => { ev.preventDefault(); funcion(); };
}

// ---------- Analizador ----------

// Los bits de la dirección, con la parte de red pintada distinta de la de host
function dibujarBits(r) {
  const cont = crear('div', 'bits');
  const binario = r.n.toString(2).padStart(r.bits, '0');
  const porGrupo = r.version === 4 ? 8 : 16;
  for (let g = 0; g < r.bits / porGrupo; g++) {
    const grupo = crear('span', 'grupo');
    for (let i = g * porGrupo; i < (g + 1) * porGrupo; i++) {
      grupo.appendChild(crear('span', i < r.prefijo ? 'red' : 'host', binario[i]));
    }
    cont.appendChild(grupo);
  }
  const ley = crear('p', 'nota', `${r.prefijo} bits de red (en color), ${r.bits - r.prefijo} bits de host`);
  return [cont, ley];
}

function mostrarIP() {
  const r = analizar($('entrada-ip').value);
  const res = $('resultado-ip');
  res.replaceChildren();
  $('error-ip').textContent = r.error || '';
  if (r.error) return;

  res.appendChild(crear('span', `etiqueta v${r.version}`, `IPv${r.version} · ${r.bits} bits`));
  const tabla = crear('table', 'datos');
  for (const fila of r.datos) filaTabla(tabla, fila);
  res.appendChild(tabla);
  res.append(...dibujarBits(r));
}

function ipAlAzar(version) {
  $('entrada-ip').value = ejemploAnalizar(version);
  mostrarIP();
}

alEnviar('form-ip', mostrarIP);
$('azar-ip').onclick = () => ipAlAzar();
$('azar-ip4').onclick = () => ipAlAzar(4);
$('azar-ip6').onclick = () => ipAlAzar(6);

// ---------- Abreviar ----------

function grupoConCeros(g) {
  const span = crear('span');
  const ceros = g.match(/^0*/)[0].slice(0, 3); // "0000" deja un 0
  span.append(crear('span', 'tachado', ceros), g.slice(ceros.length));
  return span;
}

function lineaGrupos(grupos, armar) {
  const cont = crear('div', 'mono');
  grupos.forEach((g, i) => {
    if (i > 0) cont.append(':');
    cont.append(armar(g, i));
  });
  return cont;
}

function paso(numero, titulo, contenido, nota) {
  const div = crear('div', 'paso');
  div.append(crear('span', 'numero', numero), crear('strong', '', titulo), contenido);
  if (nota) div.append(crear('p', 'nota', nota));
  return div;
}

function mostrarAbreviar() {
  const r = pasosAbreviar($('entrada-abreviar').value);
  const res = $('resultado-abreviar');
  res.replaceChildren();
  $('error-abreviar').textContent = r.error || '';
  if (r.error) return;

  if (r.gruposEscritos !== null) {
    const faltan = 8 - r.gruposEscritos;
    res.append(paso('0', 'Expandir lo que escribiste',
      crear('div', 'mono', `${r.gruposEscritos} grupos escritos → el :: vale 8 − ${r.gruposEscritos} = ${faltan} grupo${faltan > 1 ? 's' : ''} en cero`),
      'Para pasar de abreviada a completa se hace al revés: se cuentan los grupos que hay y el :: tapa los que faltan para llegar a 8.'));
  }

  res.append(paso('1', 'Forma completa: 8 grupos de 4 dígitos hexa (8 × 16 = 128 bits)',
    lineaGrupos(r.completa, (g) => g)));

  const sacados = r.completa.filter((g, i) => g !== r.sinCeros[i]).length;
  res.append(paso('2', 'Regla 1: sacar los ceros a la izquierda de cada grupo',
    lineaGrupos(r.completa, grupoConCeros),
    sacados ? `Se achican ${sacados} grupos. Un grupo 0000 queda como 0.` : 'No hay ceros a la izquierda para sacar.'));

  const { ini, largo, empate, cerosAfuera } = r.corrida;
  const marcados = lineaGrupos(r.sinCeros, (g, i) => crear('span', i >= ini && i < ini + largo && largo >= 2 ? 'marca' : '', g));
  let nota;
  if (largo < 2) {
    nota = 'No hay dos o más grupos en cero seguidos, así que no se usa :: (un 0 solo se deja como está).';
  } else {
    nota = `Se reemplazan ${largo} grupos en cero seguidos (del ${ini + 1}° al ${ini + largo}°).`;
    if (empate) nota += ' Había otra secuencia igual de larga: se elige la primera.';
    if (cerosAfuera) nota += ' Los otros ceros quedan como 0, porque el :: se puede usar una sola vez (si no, no se sabría cuántos grupos tapa cada uno).';
  }
  res.append(paso('3', 'Regla 2: cambiar una sola secuencia de grupos en cero por ::', marcados, nota));

  const final = crear('div', 'mono resaltado', r.final);
  res.append(paso('✓', 'Abreviada', final));
}

alEnviar('form-abreviar', mostrarAbreviar);
$('azar-abreviar').onclick = () => {
  const n = ipv6ConCeros();
  $('entrada-abreviar').value = Math.random() < 0.7 ? expandirIPv6(n) : comprimirGrupos(n);
  mostrarAbreviar();
};

// ---------- Subredes ----------

function mostrarSubredes() {
  const r = subredes($('entrada-red').value, Number($('entrada-cantidad').value));
  const res = $('resultado-subredes');
  res.replaceChildren();
  $('error-subredes').textContent = r.error || '';
  if (r.error) return;

  const pedidas = Number($('entrada-cantidad').value);
  const p = crear('p', 'explicacion');
  p.textContent =
    `Para ${pedidas} subredes hacen falta ${r.prestados} bits (2^${r.prestados} = ${r.total.toLocaleString('es-AR')} ≥ ${pedidas}), ` +
    `así que el prefijo pasa de /${r.prefijo} a /${r.nuevo}. ` +
    `Cada subred tiene ${aproximado(r.direcciones)} direcciones` +
    (r.version === 4 ? ` (${r.hosts.toLocaleString('es-AR')} hosts usables, sin contar red y broadcast).` : '.') +
    (r.version === 6 && r.nuevo > 64 ? ' Ojo: en IPv6 una LAN usa /64, más chico rompe SLAAC.' : '') +
    (r.ajustada ? ` La dirección que pusiste no era la de red: se usó ${r.ajustada}.` : '');
  res.append(p);

  const tabla = crear('table', 'lista');
  filaTabla(tabla, r.version === 4 ? ['#', 'Subred', 'Primer host', 'Último host', 'Broadcast'] : ['#', 'Subred', 'Última dirección'], 'th');
  for (const fila of r.filas) {
    if (fila === null) {
      const tr = filaTabla(tabla, ['…']);
      tr.cells[0].colSpan = r.version === 4 ? 5 : 3;
      tr.cells[0].className = 'puntos';
    } else filaTabla(tabla, fila);
  }
  res.append(tabla);
}

alEnviar('form-subredes', mostrarSubredes);
$('azar-subredes').onclick = () => {
  const e = ejemploSubredes();
  $('entrada-red').value = e.red;
  $('entrada-cantidad').value = e.cantidad;
  mostrarSubredes();
};

// ---------- EUI-64 ----------

function mostrarMAC() {
  const r = eui64($('entrada-mac').value);
  const tabla = $('resultado-mac');
  tabla.replaceChildren();
  $('error-mac').textContent = r ? '' : 'Tiene que ser una MAC de 12 dígitos hexa, por ejemplo 00:1a:2b:3c:4d:5e';
  if (r) for (const fila of r.pasos) filaTabla(tabla, fila);
}

alEnviar('form-mac', mostrarMAC);
$('azar-mac').onclick = () => { $('entrada-mac').value = macAzar(); mostrarMAC(); };

// ---------- Cabeceras ----------

// [nombre, bits, estado, explicación]
const CABECERA_V4 = [
  ['Versión', 4, 'igual', 'Vale 4 (0100)'],
  ['HLEN', 4, 'sale', 'Largo de la cabecera en palabras de 32 bits. En IPv6 no hace falta porque es fija'],
  ['Tipo de servicio', 8, 'cambia', 'En IPv6 es "Traffic Class"'],
  ['Longitud total', 16, 'cambia', 'En IPv6 es "Payload Length" (no cuenta la cabecera)'],
  ['Identificación', 16, 'sale', 'Para juntar los fragmentos. En IPv6 la fragmentación pasa a una cabecera de extensión'],
  ['Flags', 3, 'sale', 'DF (no fragmentar) y MF (hay más fragmentos)'],
  ['Desplazamiento de fragmento', 13, 'sale', 'Dónde va el fragmento, en unidades de 8 bytes'],
  ['TTL', 8, 'cambia', 'En IPv6 es "Hop Limit"'],
  ['Protocolo', 8, 'cambia', 'En IPv6 es "Next Header"'],
  ['Checksum de cabecera', 16, 'sale', 'IPv6 no tiene: el control de errores va a las capas superiores'],
  ['Dirección IP de origen (32 bits)', 32, 'cambia', 'Pasa a 128 bits'],
  ['Dirección IP de destino (32 bits)', 32, 'cambia', 'Pasa a 128 bits'],
  ['Opciones (se pueden omitir) + relleno', 32, 'sale', 'En IPv6 se reemplazan por cabeceras de extensión'],
];

const CABECERA_V6 = [
  ['Versión', 4, 'igual', 'Vale 6 (0110)'],
  ['Traffic Class', 8, 'cambia', 'Clase o prioridad del paquete, como el ToS de IPv4'],
  ['Flow Label', 20, 'nuevo', 'Identifica paquetes de un mismo flujo para que el router los trate igual'],
  ['Payload Length', 16, 'cambia', 'Tamaño de los datos (incluye las cabeceras de extensión)'],
  ['Next Header', 8, 'cambia', 'Qué viene después: TCP, UDP o una cabecera de extensión'],
  ['Hop Limit', 8, 'cambia', 'Igual que el TTL: cada router le resta 1 y al llegar a 0 lo descarta'],
  ['Dirección de origen (128 bits)', 128, 'cambia', ''],
  ['Dirección de destino (128 bits)', 128, 'cambia', ''],
];

function dibujarCabecera(campos, cont) {
  for (const [nombre, bits, estado, explicacion] of campos) {
    const c = crear('div', 'campo ' + estado, nombre);
    c.title = `${nombre} — ${bits} bits${explicacion ? '. ' + explicacion : ''}`;
    c.style.gridColumn = `span ${Math.min(bits, 32)}`;
    if (bits > 32) c.style.gridRow = `span ${bits / 32}`;
    if (bits < 6) c.classList.add('chico');
    cont.appendChild(c);
  }
}

dibujarCabecera(CABECERA_V4, $('cabecera-v4'));
dibujarCabecera(CABECERA_V6, $('cabecera-v6'));

// ---------- Comparación ----------

const COMPARACION = [
  ['', 'IPv4', 'IPv6'],
  ['Tamaño de la dirección', '32 bits', '128 bits'],
  ['Cantidad de direcciones', '2^32 ≈ 4.300 millones', '2^128 ≈ 3,4 × 10^38'],
  ['Cómo se escribe', 'Decimal con puntos: 192.168.0.1', 'Hexa con dos puntos: 2001:db8::1'],
  ['Cabecera', '20 a 60 bytes, variable (HLEN)', '40 bytes fijos + cabeceras de extensión'],
  ['Checksum de cabecera', 'Sí, se recalcula en cada router', 'No, lo hacen las capas superiores'],
  ['Fragmentación', 'La pueden hacer los routers', 'Solo el origen (usa Path MTU Discovery)'],
  ['MTU mínima', '68 bytes (todos aceptan 576)', '1280 bytes'],
  ['De IP a MAC', 'ARP', 'NDP (mensajes ICMPv6)'],
  ['Broadcast', 'Sí', 'No existe, se usa multicast'],
  ['Tipos de dirección', 'Unicast, broadcast, multicast', 'Unicast, multicast, anycast'],
  ['Configuración', 'Manual o DHCP', 'Manual, SLAAC (EUI-64) o DHCPv6'],
  ['NAT', 'Muy usado porque faltan direcciones', 'No hace falta, se vuelve a extremo a extremo'],
  ['Calidad de servicio', 'Tipo de servicio', 'Traffic Class + Flow Label'],
  ['IPsec', 'Se agregó después, opcional', 'Pensado desde el diseño'],
  ['Loopback', '127.0.0.1', '::1'],
  ['Privadas', '10/8, 172.16/12, 192.168/16', 'fc00::/7 (ULA)'],
  ['Link-local', '169.254.0.0/16', 'fe80::/10 (todas las interfaces tienen una)'],
];

const comp = $('tabla-comparacion');
filaTabla(comp, COMPARACION[0], 'th');
for (const fila of COMPARACION.slice(1)) filaTabla(comp, fila);

const superficieTierra = 510072000000000n; // m²
$('dato-curioso').textContent =
  `Para dimensionar: con IPv6 tocan ${aproximado((1n << 128n) / superficieTierra)} direcciones por cada metro cuadrado de la Tierra. ` +
  'Con IPv4 no alcanza ni para una por persona.';

// Arranca con ejemplos cargados
$('entrada-ip').value = '192.168.1.10/24';
mostrarIP();
mostrarAbreviar();
mostrarSubredes();
mostrarMAC();
