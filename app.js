// La parte de la página: lee los formularios y dibuja los resultados.
// Las cuentas están en ip.js.

const $ = (id) => document.getElementById(id);

function crear(tag, clase, texto) {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function filaTabla(tabla, celdas, tagCelda = 'td') {
  const tr = tabla.insertRow();
  for (const c of celdas) tr.appendChild(crear(tagCelda, '', c));
}

// ---------- Analizador ----------

const EJEMPLOS = [
  '192.168.1.10/24', '10.20.30.40', '8.8.8.8/32', '172.16.5.1/20',
  '2001:db8:abcd:12::1/64', 'fe80::1a2b:3cff:fe4d:5e6f', 'ff02::1', '::ffff:192.0.2.1', '::1',
];

for (const e of EJEMPLOS) {
  const b = crear('button', '', e);
  b.type = 'button';
  b.onclick = () => { $('entrada-ip').value = e; mostrarIP(); };
  $('ejemplos').appendChild(b);
}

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
  const ley = crear('p', 'nota', `${r.prefijo} bits de red, ${r.bits - r.prefijo} bits de host`);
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

$('form-ip').onsubmit = (ev) => { ev.preventDefault(); mostrarIP(); };

// ---------- EUI-64 ----------

function mostrarMAC() {
  const r = eui64($('entrada-mac').value);
  const tabla = $('resultado-mac');
  tabla.replaceChildren();
  $('error-mac').textContent = r ? '' : 'Tiene que ser una MAC de 12 dígitos hexa, por ejemplo 00:1a:2b:3c:4d:5e';
  if (r) for (const fila of r.pasos) filaTabla(tabla, fila);
}

$('form-mac').onsubmit = (ev) => { ev.preventDefault(); mostrarMAC(); };

// ---------- Cabeceras ----------

// [nombre, bits, estado, explicación]
const CABECERA_V4 = [
  ['Versión', 4, 'igual', 'Vale 4'],
  ['IHL', 4, 'sale', 'Largo de la cabecera. En IPv6 no hace falta porque es fija'],
  ['Tipo de servicio', 8, 'cambia', 'En IPv6 es "Clase de tráfico"'],
  ['Longitud total', 16, 'cambia', 'En IPv6 es "Longitud de carga útil" (no cuenta la cabecera)'],
  ['Identificación', 16, 'sale', 'La fragmentación pasa a una cabecera de extensión'],
  ['Flags', 3, 'sale', 'DF y MF, para fragmentar'],
  ['Desplazamiento de fragmento', 13, 'sale', 'También para fragmentar'],
  ['TTL', 8, 'cambia', 'En IPv6 es "Límite de saltos"'],
  ['Protocolo', 8, 'cambia', 'En IPv6 es "Siguiente cabecera"'],
  ['Checksum', 16, 'sale', 'IPv6 no tiene: ya lo controlan la capa de enlace y TCP/UDP'],
  ['Dirección de origen (32 bits)', 32, 'cambia', 'Pasa a 128 bits'],
  ['Dirección de destino (32 bits)', 32, 'cambia', 'Pasa a 128 bits'],
  ['Opciones (variable)', 32, 'sale', 'En IPv6 se reemplazan por cabeceras de extensión'],
];

const CABECERA_V6 = [
  ['Versión', 4, 'igual', 'Vale 6'],
  ['Clase de tráfico', 8, 'cambia', 'Prioridad / QoS, como el ToS de IPv4'],
  ['Etiqueta de flujo', 20, 'nuevo', 'Marca paquetes del mismo flujo para tratarlos igual'],
  ['Longitud de carga útil', 16, 'cambia', 'Bytes después de la cabecera'],
  ['Siguiente cabecera', 8, 'cambia', 'Qué viene: TCP, UDP o una cabecera de extensión'],
  ['Límite de saltos', 8, 'cambia', 'Igual que el TTL: baja 1 en cada router'],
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
  ['Cabecera', '20 a 60 bytes, variable', '40 bytes fijos + cabeceras de extensión'],
  ['Checksum de cabecera', 'Sí, se recalcula en cada router', 'No'],
  ['Fragmentación', 'La pueden hacer los routers', 'Solo el origen (usa Path MTU Discovery)'],
  ['MTU mínima', '68 bytes (todos aceptan 576)', '1280 bytes'],
  ['De IP a MAC', 'ARP', 'NDP (mensajes ICMPv6)'],
  ['Broadcast', 'Sí', 'No existe, se usa multicast'],
  ['Tipos de dirección', 'Unicast, broadcast, multicast', 'Unicast, multicast, anycast'],
  ['Configuración', 'Manual o DHCP', 'Manual, SLAAC o DHCPv6'],
  ['NAT', 'Muy usado porque faltan direcciones', 'No hace falta'],
  ['IPsec', 'Se agregó después, opcional', 'Pensado desde el diseño'],
  ['Loopback', '127.0.0.1', '::1'],
  ['Privadas', '10/8, 172.16/12, 192.168/16', 'fc00::/7 (ULA)'],
  ['Link-local', '169.254.0.0/16', 'fe80::/10 (todas las interfaces tienen una)'],
];

const comp = $('comparacion');
filaTabla(comp, COMPARACION[0], 'th');
for (const fila of COMPARACION.slice(1)) filaTabla(comp, fila);

const superficieTierra = 510072000000000n; // m²
$('dato-curioso').textContent =
  `Para dimensionar: con IPv6 tocan ${aproximado((1n << 128n) / superficieTierra)} direcciones por cada metro cuadrado de la Tierra. ` +
  `Con IPv4 no alcanza ni para una por persona.`;

// Arranca con un ejemplo cargado
$('entrada-ip').value = EJEMPLOS[0];
mostrarIP();
mostrarMAC();
