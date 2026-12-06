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

// Vuelve a disparar una animación CSS sacando y poniendo la clase
function reanimar(el, clase) {
  el.classList.remove(clase);
  void el.offsetWidth;
  el.classList.add(clase);
}

function toast(texto) {
  document.querySelector('.toast')?.remove();
  const t = crear('div', 'toast', texto);
  document.body.append(t);
  setTimeout(() => t.remove(), 1800);
}

function copiar(texto) {
  if (!navigator.clipboard) return toast(texto);
  navigator.clipboard.writeText(texto).then(() => toast('Copiado ✓'), () => toast(texto));
}

function mostrarError(id, mensaje, form) {
  $(id).textContent = mensaje || '';
  if (mensaje && form) reanimar($(form), 'sacudir');
}

// ---------- Analizador ----------

function dibujarBits(r, animar) {
  const cont = crear('div', 'bits' + (animar ? ' animar' : ''));
  const binario = r.n.toString(2).padStart(r.bits, '0');
  const porGrupo = r.version === 4 ? 8 : 16;
  for (let g = 0; g < r.bits / porGrupo; g++) {
    const grupo = crear('span', 'grupo');
    for (let i = g * porGrupo; i < (g + 1) * porGrupo; i++) {
      const b = crear('span', i < r.prefijo ? 'red' : 'host', binario[i]);
      b.style.setProperty('--i', i);
      grupo.append(b);
    }
    cont.append(grupo);
  }
  const ley = crear('p', 'nota', `${r.prefijo} bits de red (en color) y ${r.bits - r.prefijo} bits de host.`);
  return [cont, ley];
}

function rellenoRango(rango) {
  rango.style.setProperty('--p', (rango.value / rango.max) * 100 + '%');
}

function mostrarIP(animar = true) {
  const r = analizar($('entrada-ip').value);
  mostrarError('error-ip', r.error, animar && 'form-ip');
  $('panel-resultado-ip').hidden = !!r.error;
  if (r.error) return;

  const res = $('resultado-ip');
  res.replaceChildren();
  const cab = crear('div', 'ip-cabeza');
  cab.append(crear('span', `etiqueta v${r.version}`, `IPv${r.version} · ${r.bits} bits`), crear('span', 'etiqueta tipo', r.tipo));
  const grande = crear('div', 'ip-grande mono', r.version === 4 ? formatIPv4(r.n) : comprimirIPv6(r.n));
  grande.append(crear('span', 'prefijo', '/' + r.prefijo));
  res.append(cab, grande);

  const tiles = crear('div', 'tiles' + (animar ? ' cascada' : ''));
  r.datos.forEach(([nombre, valor], i) => {
    const t = crear('button', 'tile');
    t.type = 'button';
    t.title = 'Tocá para copiar';
    t.style.setProperty('--i', i);
    t.append(crear('small', '', nombre), crear('span', '', valor));
    t.onclick = () => copiar(valor);
    tiles.append(t);
  });
  res.append(tiles);

  const rango = $('prefijo-rango');
  rango.max = r.bits;
  rango.value = r.prefijo;
  rellenoRango(rango);
  $('valor-prefijo').textContent = '/' + r.prefijo;
  $('bits-ip').replaceChildren(...dibujarBits(r, animar));
}

$('prefijo-rango').oninput = (e) => {
  const dir = $('entrada-ip').value.split('/')[0].trim();
  $('entrada-ip').value = `${dir}/${e.target.value}`;
  mostrarIP(false);
};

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

function mostrarAbreviar(animar = true) {
  const r = pasosAbreviar($('entrada-abreviar').value);
  if (r.error) {
    if (animar) mostrarError('error-abreviar', r.error, 'form-abreviar');
    return;
  }
  mostrarError('error-abreviar', '');
  const res = $('resultado-abreviar');
  const pasos = [];

  if (r.gruposEscritos !== null) {
    const faltan = 8 - r.gruposEscritos;
    pasos.push(paso('0', 'Expandir lo que escribiste',
      crear('div', 'mono', `${r.gruposEscritos} grupos escritos → el :: vale 8 − ${r.gruposEscritos} = ${faltan} grupo${faltan > 1 ? 's' : ''} en cero`),
      'Para pasar de abreviada a completa se hace al revés: se cuentan los grupos que hay y el :: tapa los que faltan para llegar a 8.'));
  }

  pasos.push(paso('1', 'Forma completa: 8 grupos de 4 dígitos hexa (8 × 16 = 128 bits)', lineaGrupos(r.completa, (g) => g)));

  const sacados = r.completa.filter((g, i) => g !== r.sinCeros[i]).length;
  pasos.push(paso('2', 'Regla 1: sacar los ceros a la izquierda de cada grupo', lineaGrupos(r.completa, grupoConCeros),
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
  pasos.push(paso('3', 'Regla 2: cambiar una sola secuencia de grupos en cero por ::', marcados, nota));

  const final = crear('div', 'mono resaltado', r.final);
  const copiarFinal = crear('button', 'chip-boton', 'Copiar');
  copiarFinal.type = 'button';
  copiarFinal.onclick = () => copiar(r.final);
  pasos.push(paso('✓', 'Abreviada', final, ''));
  pasos[pasos.length - 1].append(copiarFinal);

  pasos.forEach((p, i) => {
    p.style.setProperty('--i', i);
    if (!animar) p.classList.add('sin-animar');
  });
  res.replaceChildren(...pasos);
}

alEnviar('form-abreviar', mostrarAbreviar);
$('entrada-abreviar').oninput = () => mostrarAbreviar(false);
$('azar-abreviar').onclick = () => {
  const n = ipv6ConCeros();
  $('entrada-abreviar').value = Math.random() < 0.7 ? expandirIPv6(n) : comprimirGrupos(n);
  mostrarAbreviar();
};

// ---------- Subredes ----------

function mostrarSubredes(animar = true) {
  const pedidas = Number($('entrada-cantidad').value);
  const r = subredes($('entrada-red').value, pedidas);
  if (r.error) {
    if (animar) mostrarError('error-subredes', r.error, 'form-subredes');
    return;
  }
  mostrarError('error-subredes', '');
  const res = $('resultado-subredes');

  const p = crear('p', 'explicacion');
  p.append(
    `Para ${pedidas} subredes hacen falta `, crear('b', '', `${r.prestados} bits`),
    ` (2^${r.prestados} = ${r.total.toLocaleString('es-AR')} ≥ ${pedidas}), así que el prefijo pasa de `,
    crear('b', '', `/${r.prefijo} a /${r.nuevo}`),
    `. Cada subred tiene ${aproximado(r.direcciones)} direcciones` +
    (r.version === 4 ? ` (${r.hosts.toLocaleString('es-AR')} hosts usables, sin contar red y broadcast).` : '.') +
    (r.version === 6 && r.nuevo > 64 ? ' Ojo: en IPv6 una LAN usa /64, más chico rompe SLAAC.' : '') +
    (r.ajustada ? ` La dirección que pusiste no era la de red: se usó ${r.ajustada}.` : ''),
  );

  // La red entera como una barra, partida en las subredes
  const barra = crear('div', 'barra-subredes');
  const cantidad = Math.min(r.total, 64);
  const tabla = crear('table', 'lista' + (animar ? ' cascada' : ''));
  const enfocar = (i, si) => {
    barra.children[i]?.classList.toggle('foco', si);
    tabla.querySelector(`tr[data-i="${i}"]`)?.classList.toggle('foco', si);
  };
  for (let i = 0; i < cantidad; i++) {
    const s = crear('div', 'segmento');
    s.style.setProperty('--h', 25 + (i * 200) / cantidad);
    s.style.setProperty('--i', i);
    s.title = `Subred ${i + 1}`;
    s.onpointerenter = () => enfocar(i, true);
    s.onpointerleave = () => enfocar(i, false);
    barra.append(s);
  }
  const etiquetas = crear('div', 'etiquetas-barra');
  etiquetas.append(
    crear('span', '', `Toda la red /${r.prefijo}`),
    crear('span', '', r.total > 64 ? `se ven 64 de las ${r.total.toLocaleString('es-AR')} subredes /${r.nuevo}` : `${r.total} subredes /${r.nuevo}`),
  );

  filaTabla(tabla, r.version === 4 ? ['#', 'Subred', 'Primer host', 'Último host', 'Broadcast'] : ['#', 'Subred', 'Última dirección'], 'th');
  let fila = 0;
  for (const datos of r.filas) {
    let tr;
    if (datos === null) {
      tr = filaTabla(tabla, ['…']);
      tr.cells[0].colSpan = r.version === 4 ? 5 : 3;
      tr.cells[0].className = 'puntos';
    } else {
      tr = filaTabla(tabla, datos);
      const i = Number(datos[0]) - 1;
      tr.dataset.i = i;
      tr.onpointerenter = () => enfocar(i, true);
      tr.onpointerleave = () => enfocar(i, false);
    }
    tr.style.setProperty('--i', fila++);
  }
  res.replaceChildren(p, barra, etiquetas, tabla);
}

alEnviar('form-subredes', mostrarSubredes);
$('entrada-red').oninput = () => mostrarSubredes(false);
$('entrada-cantidad').oninput = () => mostrarSubredes(false);
$('azar-subredes').onclick = () => {
  const e = ejemploSubredes();
  $('entrada-red').value = e.red;
  $('entrada-cantidad').value = e.cantidad;
  mostrarSubredes();
};

// ---------- EUI-64: animación byte por byte ----------

function filaEUI(i, titulo, explicacion, contenido) {
  const f = crear('div', 'eui-fila');
  f.style.setProperty('--i', i);
  const t = crear('div', 'eui-titulo');
  t.append(crear('b', '', titulo), explicacion);
  f.append(t, contenido);
  return f;
}

function cajaByte(texto, clase = '', i = 0) {
  const b = crear('span', 'byte ' + clase, texto);
  b.style.setProperty('--i', i);
  return b;
}

function mostrarMAC() {
  const mac = $('entrada-mac').value;
  const b = bytesMAC(mac);
  if (!b) return mostrarError('error-mac', 'Tiene que ser una MAC de 12 dígitos hexa, por ejemplo 00:1a:2b:3c:4d:5e', 'form-mac');
  mostrarError('error-mac', '');
  const r = eui64(mac);
  const h = b.map(hex2);
  const nuevo = b[0] ^ 0x02;

  const fila1 = crear('div', 'bytes');
  h.forEach((x, j) => fila1.append(cajaByte(x, j < 3 ? 'oui' : 'nic')));

  const fila2 = crear('div', 'bytes');
  fila2.append(...h.slice(0, 3).map((x) => cajaByte(x, 'oui')), cajaByte('ff', 'relleno', 1), cajaByte('fe', 'relleno', 1), ...h.slice(3).map((x) => cajaByte(x, 'nic')));

  const fila3 = crear('div', 'bytes');
  const bin = crear('span', 'binario');
  [...nuevo.toString(2).padStart(8, '0')].forEach((bit, j) => {
    const s = crear('span', j === 6 ? 'flip' : '', bit);
    if (j === 6) s.style.setProperty('--i', 2);
    bin.append(s);
  });
  fila3.append(crear('span', 'binario', b[0].toString(2).padStart(8, '0')), crear('span', 'separador', '→'), bin, crear('span', 'separador', '='),
    cajaByte(hex2(nuevo), 'cambiado', 2), ...[b[1], b[2]].map((x) => cajaByte(hex2(x), 'oui')), cajaByte('ff', 'relleno'), cajaByte('fe', 'relleno'), ...h.slice(3).map((x) => cajaByte(x, 'nic')));

  const fila4 = crear('div', 'bytes');
  const id = r.pasos[3][1].split(':');
  fila4.append(cajaByte('fe80::', 'prefijo'), ...id.map((g) => cajaByte(g)), crear('span', 'separador', '='), crear('span', 'mono resaltado', r.linkLocal));

  const leyenda = crear('div', 'leyenda-eui');
  [['Fabricante (OUI)', 'var(--v4)'], ['Placa (NIC)', 'var(--v6)'], ['Agregado', 'var(--v6)'], ['Cambiado', '#ffb547'], ['Prefijo link-local', 'var(--bien)']].forEach(([t, c]) => {
    const s = crear('span', '', t);
    s.style.setProperty('--c', c);
    leyenda.append(s);
  });

  $('eui-anim').replaceChildren(
    filaEUI(0, '1. La MAC', '48 bits: 3 bytes del fabricante y 3 de la placa.', fila1),
    filaEUI(1, '2. Partir y meter ff:fe', 'Se agregan 16 bits en el medio para llegar a 64.', fila2),
    filaEUI(2, '3. Invertir el bit U/L', 'El 7mo bit del primer byte se da vuelta.', fila3),
    filaEUI(3, '4. Dirección link-local', 'Prefijo fe80::/64 + el ID de interfaz.', fila4),
    leyenda,
  );
}

alEnviar('form-mac', mostrarMAC);
$('azar-mac').onclick = () => { $('entrada-mac').value = macAzar(); mostrarMAC(); };
$('repetir-eui').onclick = mostrarMAC;

// ---------- Cabeceras ----------

// [nombre, bits, estado, explicación, clave para emparejar con la otra versión]
const CABECERA_V4 = [
  ['Versión', 4, 'igual', 'Vale 4 (0100 en binario).', 'ver'],
  ['HLEN', 4, 'sale', 'Largo de la cabecera en palabras de 32 bits. En IPv6 no hace falta porque la cabecera es fija.', ''],
  ['Tipo de servicio', 8, 'cambia', 'Prioridad del paquete (QoS).', 'tos'],
  ['Longitud total', 16, 'cambia', 'Tamaño del paquete entero, cabecera incluida.', 'largo'],
  ['Identificación', 16, 'sale', 'Número para juntar los fragmentos de un mismo paquete.', ''],
  ['Flags', 3, 'sale', 'DF (no fragmentar) y MF (vienen más fragmentos).', ''],
  ['Desplazamiento de fragmento', 13, 'sale', 'En qué lugar del original va este fragmento, en unidades de 8 bytes.', ''],
  ['TTL', 8, 'cambia', 'Cada router le resta 1; al llegar a 0 el paquete se descarta.', 'ttl'],
  ['Protocolo', 8, 'cambia', 'Qué lleva adentro: 6 = TCP, 17 = UDP, 1 = ICMP.', 'proto'],
  ['Checksum de cabecera', 16, 'sale', 'Control de errores de la cabecera. Cada router lo tiene que recalcular porque cambia el TTL.', ''],
  ['Dirección IP de origen (32 bits)', 32, 'cambia', 'Quién manda el paquete.', 'origen'],
  ['Dirección IP de destino (32 bits)', 32, 'cambia', 'A quién va.', 'destino'],
  ['Opciones (se pueden omitir) + relleno', 32, 'sale', 'Campos opcionales de largo variable; por eso hace falta HLEN.', 'opciones'],
];

const CABECERA_V6 = [
  ['Versión', 4, 'igual', 'Vale 6 (0110 en binario).', 'ver'],
  ['Traffic Class', 8, 'cambia', 'Clase o prioridad del paquete.', 'tos'],
  ['Flow Label', 20, 'nuevo', 'Identifica paquetes de un mismo flujo para que el router los trate igual (sirve para tiempo real).', ''],
  ['Payload Length', 16, 'cambia', 'Tamaño de los datos, sin contar la cabecera fija (sí cuenta las de extensión).', 'largo'],
  ['Next Header', 8, 'cambia', 'Qué viene después: el protocolo de los datos o una cabecera de extensión.', 'proto'],
  ['Hop Limit', 8, 'cambia', 'Equivalente al TTL: cada router le resta 1 y al llegar a 0 lo descarta.', 'ttl'],
  ['Dirección de origen (128 bits)', 128, 'cambia', 'Quién manda el paquete, ahora con 128 bits.', 'origen'],
  ['Dirección de destino (128 bits)', 128, 'cambia', 'A quién va, con 128 bits.', 'destino'],
];

const ESTADOS = { igual: 'Se mantiene', cambia: 'Cambia de nombre o tamaño', sale: 'No está en IPv6', nuevo: 'Nuevo en IPv6' };
const EXTRA_SIN_PAR = {
  'HLEN': 'En IPv6 no existe: la cabecera mide siempre 40 bytes.',
  'Identificación': 'En IPv6 se mueve a la cabecera de extensión Fragment, y solo la usa el origen.',
  'Flags': 'En IPv6 se mueve a la cabecera de extensión Fragment.',
  'Desplazamiento de fragmento': 'En IPv6 se mueve a la cabecera de extensión Fragment.',
  'Checksum de cabecera': 'En IPv6 no existe: el control de errores queda para las capas superiores.',
  'Flow Label': 'IPv4 no tenía nada parecido.',
};

function seleccionarCampo(campo, version) {
  const [nombre, bits, estado, explicacion, clave] = campo;
  document.querySelectorAll('.campo.par').forEach((c) => c.classList.remove('par'));
  let equivalente = EXTRA_SIN_PAR[nombre] || '';
  if (clave) {
    document.querySelectorAll(`.campo[data-clave="${clave}"]`).forEach((c) => c.classList.add('par'));
    const otra = (version === 4 ? CABECERA_V6 : CABECERA_V4).find((c) => c[4] === clave);
    if (otra) equivalente = `En IPv${version === 4 ? 6 : 4}: ${otra[0]} (${otra[1]} bits)`;
    else if (clave === 'opciones') equivalente = 'En IPv6 se reemplazan por cabeceras de extensión, enganchadas con Next Header.';
  }
  const info = $('info-campo');
  info.replaceChildren(
    crear('strong', '', `${nombre} · ${bits} bits`),
    crear('span', `etiqueta ${estado}`, ESTADOS[estado]),
    crear('p', '', explicacion),
  );
  info.children[1].style.marginLeft = '10px';
  info.children[2].style.margin = '6px 0 0';
  if (equivalente) info.append(crear('div', 'equivalente', equivalente));
  reanimar(info, 'nuevo-info');
}

function dibujarCabecera(campos, cont, version) {
  for (const campo of campos) {
    const [nombre, bits, estado, , clave] = campo;
    const c = crear('div', 'campo ' + estado, nombre);
    c.title = `${nombre} — ${bits} bits`;
    c.dataset.clave = clave;
    c.style.gridColumn = `span ${Math.min(bits, 32)}`;
    if (bits > 32) c.style.gridRow = `span ${bits / 32}`;
    if (bits < 6) c.classList.add('chico');
    c.onpointerenter = () => seleccionarCampo(campo, version);
    c.onclick = () => seleccionarCampo(campo, version);
    cont.append(c);
  }
}

dibujarCabecera(CABECERA_V4, $('cabecera-v4'), 4);
dibujarCabecera(CABECERA_V6, $('cabecera-v6'), 6);

document.querySelectorAll('#leyenda button').forEach((b) => {
  b.onclick = () => {
    const diagramas = $('diagramas');
    const igual = diagramas.dataset.filtro === b.dataset.estado;
    document.querySelectorAll('#leyenda button').forEach((x) => x.classList.remove('activo'));
    if (igual) delete diagramas.dataset.filtro;
    else { diagramas.dataset.filtro = b.dataset.estado; b.classList.add('activo'); }
  };
});

// ---------- Comparación ----------

const COMPARACION = [
  ['Direcciones', 'Tamaño de la dirección', '32 bits', '128 bits'],
  ['Direcciones', 'Cantidad de direcciones', '2^32 ≈ 4.300 millones', '2^128 ≈ 3,4 × 10^38'],
  ['Direcciones', 'Cómo se escribe', 'Decimal con puntos: 192.168.0.1', 'Hexa con dos puntos: 2001:db8::1'],
  ['Cabecera', 'Cabecera', '20 a 60 bytes, variable (HLEN)', '40 bytes fijos + cabeceras de extensión'],
  ['Cabecera', 'Checksum de cabecera', 'Sí, se recalcula en cada router', 'No, lo hacen las capas superiores'],
  ['Cabecera', 'Fragmentación', 'La pueden hacer los routers', 'Solo el origen (usa Path MTU Discovery)'],
  ['Cabecera', 'MTU mínima', '68 bytes (todos aceptan 576)', '1280 bytes'],
  ['Cabecera', 'Calidad de servicio', 'Tipo de servicio', 'Traffic Class + Flow Label'],
  ['Funcionamiento', 'De IP a MAC', 'ARP', 'NDP (mensajes ICMPv6)'],
  ['Funcionamiento', 'Broadcast', 'Sí', 'No existe, se usa multicast'],
  ['Direcciones', 'Tipos de dirección', 'Unicast, broadcast, multicast', 'Unicast, multicast, anycast'],
  ['Funcionamiento', 'Configuración', 'Manual o DHCP', 'Manual, SLAAC (EUI-64) o DHCPv6'],
  ['Funcionamiento', 'NAT', 'Muy usado porque faltan direcciones', 'No hace falta, vuelve el extremo a extremo'],
  ['Funcionamiento', 'IPsec', 'Se agregó después, opcional', 'Pensado desde el diseño'],
  ['Direcciones', 'Loopback', '127.0.0.1', '::1'],
  ['Direcciones', 'Privadas', '10/8, 172.16/12, 192.168/16', 'fc00::/7 (ULA)'],
  ['Direcciones', 'Link-local', '169.254.0.0/16', 'fe80::/10 (todas las interfaces tienen una)'],
];

function mostrarComparacion(categoria) {
  const tabla = $('tabla-comparacion');
  tabla.replaceChildren();
  filaTabla(tabla, ['', 'IPv4', 'IPv6'], 'th');
  COMPARACION.filter((f) => categoria === 'Todo' || f[0] === categoria).forEach((f, i) => {
    const tr = filaTabla(tabla, f.slice(1));
    tr.className = 'entrando';
    tr.style.setProperty('--i', i);
  });
  document.querySelectorAll('#filtro-comparacion button').forEach((b) => b.classList.toggle('activo', b.textContent === categoria));
}

for (const cat of ['Todo', 'Direcciones', 'Cabecera', 'Funcionamiento']) {
  const b = crear('button', '', cat);
  b.type = 'button';
  b.onclick = () => mostrarComparacion(cat);
  $('filtro-comparacion').append(b);
}

const superficieTierra = 510072000000000n; // m²
$('dato-curioso').textContent =
  `Para dimensionar: con IPv6 tocan ${aproximado((1n << 128n) / superficieTierra)} direcciones por cada metro cuadrado de la Tierra. ` +
  'Con IPv4 no alcanza ni para una por persona.';

// ---------- Arranque ----------

$('entrada-ip').value = '192.168.1.10/24';
mostrarIP(false);
mostrarAbreviar(false);
mostrarSubredes(false);
mostrarMAC();
mostrarComparacion('Todo');

// Al entrar a una vista se repiten sus animaciones
document.addEventListener('cambio-vista', (e) => {
  if (e.detail === 'analizar') mostrarIP();
  if (e.detail === 'abreviar') mostrarAbreviar();
  if (e.detail === 'subredes') mostrarSubredes();
  if (e.detail === 'eui64') mostrarMAC();
  if (e.detail === 'comparacion') mostrarComparacion('Todo');
});
