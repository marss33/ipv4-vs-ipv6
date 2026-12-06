// Los 3 mecanismos para que IPv6 conviva con IPv4: dual stack, tunneling y
// traducción. Cada uno con un ejemplo que se puede regenerar al azar.

const SITIOS = ['www.ejemplo.com', 'campus.ejemplo.edu', 'juegos.ejemplo.net', 'noticias.ejemplo.org', 'video.ejemplo.com'];

const docV6 = (red) => comprimirIPv6((0x20010db8n << 96n) | (BigInt(red) << 80n) | BigInt(entero(1, 0xffff)));
const docV4 = () => elegir(['198.51.100.', '203.0.113.']) + entero(1, 254);

// Una fila de cajas unidas con flechas
function flujo(pasos) {
  const div = crear('div', 'flujo');
  pasos.forEach(([titulo, ...lineas], i) => {
    if (i > 0) {
      const f = crear('span', 'flecha', '→');
      f.style.setProperty('--i', i - 0.5);
      div.append(f);
    }
    const caja = crear('div', 'caja' + (i === pasos.length - 1 ? ' destacada' : ''));
    caja.style.setProperty('--i', i);
    caja.append(crear('strong', '', titulo));
    for (const l of lineas) caja.append(crear('span', 'mono', l));
    div.append(caja);
  });
  return div;
}

function dualStack() {
  const v4 = ipv4Privada();
  const v6 = docV6(entero(1, 0xffff));
  const sitio = elegir(SITIOS);
  const a = docV4();
  const aaaa = Math.random() < 0.6 ? docV6(entero(1, 0xffff)) : null;
  return [
    flujo([
      ['Tu equipo', 'IPv4: ' + v4, 'IPv6: ' + v6],
      ['Pregunta al DNS por ' + sitio, 'A (IPv4): ' + a, 'AAAA (IPv6): ' + (aaaa || 'no tiene')],
      [aaaa ? 'Se conecta por IPv6' : 'Se conecta por IPv4', aaaa || a],
    ]),
    crear('p', 'nota', aaaa
      ? 'El destino tiene las dos, y se prefiere IPv6. Si el servidor no tuviera AAAA, el mismo equipo usaría IPv4 sin que el usuario se entere.'
      : 'El destino solo tiene IPv4, así que el equipo usa su pila IPv4. Por eso dual stack es lo más usado: anda con todos.'),
  ];
}

function tunel() {
  const hostA = docV6(1);
  const hostB = docV6(2);
  const routerA = docV4();
  const routerB = docV4();
  const proto = elegir([6, 17]);

  const capas = crear('div', 'capa capa-v4');
  capas.append(crear('span', 'mono', `Cabecera IPv4: ${routerA} → ${routerB} · Protocolo 41 (adentro va IPv6)`));
  const interior = crear('div', 'capa capa-v6');
  interior.append(crear('span', 'mono', `Cabecera IPv6: ${hostA} → ${hostB} · Next Header ${proto} (${PROTOCOLOS[proto]})`));
  interior.append(crear('div', 'capa capa-datos', 'Datos'));
  capas.append(interior);

  const prefijo6to4 = comprimirIPv6((0x2002n << 112n) | (parseIPv4(routerA) << 80n)) + '/48';
  return [
    flujo([
      ['Host IPv6 A', hostA],
      ['Router A', 'mete el paquete IPv6', 'adentro de uno IPv4'],
      ['Internet solo IPv4', routerA + ' → ' + routerB],
      ['Router B', 'saca el paquete IPv6'],
      ['Host IPv6 B', hostB],
    ]),
    crear('p', 'nota', 'Así viaja por la parte IPv4: el paquete IPv6 entero es la carga útil de un paquete IPv4.'),
    capas,
    crear('p', 'nota', `Con 6to4 el prefijo IPv6 de la red sale de la IPv4 pública del router: ${routerA} → ${prefijo6to4}`),
  ];
}

function traduccion() {
  const host = docV6(entero(1, 0xffff));
  const servidor = docV4();
  const nServidor = parseIPv4(servidor);
  const sintetica = comprimirGrupos((0x64ff9bn << 96n) | nServidor);
  const publica = docV4();
  const hop = elegir([64, 128]);
  const datos = entero(40, 1200);
  const proto = elegir([6, 17]);

  const tabla = crear('table', 'lista cascada');
  filaTabla(tabla, ['Campo IPv6', '', 'Campo IPv4'], 'th');
  [
    [`Origen ${host}`, '→', `Origen ${publica} (la del traductor)`],
    [`Destino ${sintetica}`, '→', `Destino ${servidor} (los últimos 32 bits)`],
    [`Hop Limit ${hop}`, '→', `TTL ${hop - 1} (cuenta como un salto)`],
    [`Next Header ${proto} (${PROTOCOLOS[proto]})`, '→', `Protocolo ${proto}`],
    ['Traffic Class', '→', 'Tipo de servicio'],
    [`Payload Length ${datos}`, '→', `Longitud total ${datos + 20} (suma la cabecera)`],
    ['Flow Label', '→', 'se pierde, IPv4 no tiene'],
    ['(no tiene)', '→', 'Checksum: el traductor lo tiene que calcular'],
  ].forEach((fila, i) => filaTabla(tabla, fila).style.setProperty('--i', i + 30));

  return [
    flujo([
      ['Equipo solo IPv6', host],
      ['DNS64', 'el servidor solo tiene ' + servidor, 'le inventa ' + sintetica],
      ['Traductor NAT64', 'convierte la cabecera'],
      ['Servidor solo IPv4', servidor],
    ]),
    crear('p', 'nota', `La dirección inventada es el prefijo 64:ff9b::/96 + la IPv4 del servidor (${servidor} en hexa = ${nServidor.toString(16).padStart(8, '0')}). Así el traductor sabe a dónde mandarlo.`),
    tabla,
  ];
}

const MECANISMOS = [
  ['Dual stack', 'Los equipos y routers tienen IPv4 e IPv6 a la vez y usan la que tenga el destino.', dualStack],
  ['Tunneling', 'Para cruzar una red que solo tiene IPv4, el paquete IPv6 viaja metido adentro de un paquete IPv4.', tunel],
  ['Traducción', 'Un equipo en el medio convierte las cabeceras IPv6 en IPv4 y al revés, para que se hablen equipos que tienen una sola de las dos.', traduccion],
];

let pestanaActual = 0;

function mostrarMecanismo(i) {
  pestanaActual = i;
  const [, descripcion, demo] = MECANISMOS[i];
  document.querySelectorAll('#pestanas button').forEach((b, j) => b.classList.toggle('activa', j === i));
  $('pestanas').querySelector('.indicador').style.transform = `translateX(${i * 100}%)`;
  $('convivencia-demo').replaceChildren(crear('p', 'descripcion', descripcion), ...demo());
}

$('pestanas').append(crear('span', 'indicador'));
MECANISMOS.forEach(([titulo], i) => {
  const b = crear('button', '', titulo);
  b.type = 'button';
  b.onclick = () => mostrarMecanismo(i);
  $('pestanas').append(b);
});
$('convivencia-azar').onclick = () => mostrarMecanismo(pestanaActual);
document.addEventListener('cambio-vista', (e) => { if (e.detail === 'convivencia') mostrarMecanismo(pestanaActual); });
mostrarMecanismo(0);
