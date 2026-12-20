// Modo práctica: preguntas al azar con corrección y explicación.
// Cada generador devuelve { tema, texto, dato?, opciones? | ayuda?, corregir(resp) -> { bien, mensaje } }

const AFIRMACIONES = [
  ['Tiene checksum en la cabecera', 'IPv4'],
  ['Su cabecera mide siempre 40 bytes', 'IPv6'],
  ['Tiene el campo Flow Label', 'IPv6'],
  ['Tiene el campo HLEN', 'IPv4'],
  ['Los routers pueden fragmentar los paquetes', 'IPv4'],
  ['Usa ARP para encontrar la MAC', 'IPv4'],
  ['Usa NDP para encontrar la MAC', 'IPv6'],
  ['Tiene direcciones de broadcast', 'IPv4'],
  ['Lo opcional va en cabeceras de extensión', 'IPv6'],
  ['Las direcciones se escriben en hexadecimal', 'IPv6'],
  ['Sus direcciones se terminaron en 2011', 'IPv4'],
  ['Necesita NAT por falta de direcciones', 'IPv4'],
  ['Se puede autoconfigurar con SLAAC', 'IPv6'],
  ['El campo que evita que el paquete circule para siempre se llama TTL', 'IPv4'],
  ['El campo que evita que el paquete circule para siempre se llama Hop Limit', 'IPv6'],
  ['Las opciones de la cabecera se pueden omitir y llevan relleno', 'IPv4'],
  ['La MTU mínima es 1280 bytes', 'IPv6'],
];

const EQUIVALENCIAS = [
  ['TTL', 'Hop Limit'],
  ['Protocolo', 'Next Header'],
  ['Tipo de servicio', 'Traffic Class'],
  ['Longitud total', 'Payload Length'],
  ['ARP', 'NDP'],
  ['Broadcast', 'Multicast'],
  ['127.0.0.1', '::1'],
  ['Privadas (192.168.0.0/16)', 'ULA (fc00::/7)'],
  ['169.254.0.0/16', 'fe80::/10'],
  ['Opciones de la cabecera', 'Cabeceras de extensión'],
  ['DHCP', 'SLAAC o DHCPv6'],
];

const SITUACIONES = [
  ['Los equipos tienen IPv4 e IPv6 a la vez y usan la que tenga el destino.', 'Dual stack'],
  ['Para cruzar una red que solo tiene IPv4, el paquete IPv6 viaja adentro de un paquete IPv4.', 'Tunneling'],
  ['Un equipo en el medio convierte las cabeceras IPv6 en cabeceras IPv4.', 'Traducción'],
  ['Con 6to4, el router manda paquetes IPv4 con Protocolo 41.', 'Tunneling'],
  ['DNS64 inventa una dirección 64:ff9b::/96 para un servidor que solo tiene IPv4.', 'Traducción'],
  ['El sistema operativo prefiere IPv6 y, si el destino no tiene, usa IPv4.', 'Dual stack'],
];

const soloDigitos = (s) => s.replace(/[.\s,]/g, '');

// Para las preguntas de ruteo: una tabla chica con rutas que se pisan
function tablaDePractica() {
  const g = entero(1, 0xfff);
  const s = entero(2, 0xfe);
  const red32 = 0x20010db8n << 96n;
  const red48 = red32 | (BigInt(g) << 80n);
  const red64 = red48 | (BigInt(s) << 64n);
  return { g, s, rutas: [['eth0', red32, 32], ['eth1', red48, 48], ['eth2', red64, 64], ['eth3', 0n, 0]] };
}

function rutaGanadora(n, rutas) {
  let mejor = null;
  for (const r of rutas) if (enRango(n, r[1], r[2], 128) && (!mejor || r[2] > mejor[2])) mejor = r;
  return mejor;
}

function destinoParaRuta(iface, { g, s, rutas }) {
  const id = BigInt(elegir([1, 0x10, 0x42, entero(1, 0xffff)]));
  if (iface === 'eth2') return rutas[2][1] | id;
  if (iface === 'eth1') return rutas[1][1] | (BigInt(elegir([s - 1, s + 1, s << 4 & 0xffff, entero(0x100, 0xffff)])) << 64n) | id;
  if (iface === 'eth0') return rutas[0][1] | (BigInt(elegir([g - 1, g + 1, g ^ 0x10, entero(1, 0xffff)]) || 1) << 80n) | id;
  return (BigInt(0x2a00 + entero(0, 0xff)) << 112n) | (BigInt(entero(1, 0xffff)) << 80n) | id;
}

function opcionesCon(correcta, otras, cantidad = 4) {
  const resto = mezclar([...new Set(otras)].filter((o) => o !== correcta)).slice(0, cantidad - 1);
  return mezclar([correcta, ...resto]);
}

const PREGUNTAS = [
  ['direcciones', () => {
    const n = ipv6ConCeros();
    const bien = comprimirGrupos(n);
    return {
      texto: 'Abreviá esta dirección usando las dos reglas:',
      dato: expandirIPv6(n),
      ayuda: 'dirección abreviada',
      corregir(resp) {
        const r = parseIPv6(resp);
        if (r === null) return { bien: false, mensaje: `Eso no es una IPv6 válida. Era ${bien}` };
        if (r !== n) return { bien: false, mensaje: `Esa es otra dirección. Era ${bien}` };
        if (resp.trim().toLowerCase() === bien) return { bien: true, mensaje: `Exacto: ${bien}` };
        return { bien: false, mensaje: `Es la misma dirección, pero se puede abreviar más (o el :: va en la secuencia más larga). La forma correcta es ${bien}` };
      },
    };
  }],
  ['direcciones', () => {
    const n = ipv6ConCeros();
    const bien = expandirIPv6(n);
    return {
      texto: 'Escribí esta dirección completa (8 grupos de 4 dígitos):',
      dato: comprimirGrupos(n),
      ayuda: 'dirección completa',
      corregir(resp) {
        const r = parseIPv6(resp);
        if (r !== n) return { bien: false, mensaje: `No es la misma. Era ${bien}` };
        if (resp.trim().toLowerCase() === bien) return { bien: true, mensaje: `Exacto: ${bien}` };
        return { bien: false, mensaje: `Es la misma, pero falta completar los 8 grupos con 4 dígitos: ${bien}` };
      },
    };
  }],
  ['direcciones', () => {
    const version = elegir([4, 6, 6]);
    const dir = ejemploAnalizar(version).split('/')[0];
    const correcta = analizar(dir).tipo;
    const lista = version === 4 ? TIPOS_V4 : TIPOS_V6;
    const otras = [...lista.map((t) => t[2]), version === 4 ? 'Pública' : 'Reservada / sin asignar'];
    return {
      texto: '¿Qué tipo de dirección es?',
      dato: dir,
      opciones: opcionesCon(correcta, otras),
      corregir: (resp) => ({ bien: resp === correcta, mensaje: `Es: ${correcta}.` }),
    };
  }],
  ['direcciones', () => {
    const mac = macAzar();
    const r = eui64(mac);
    return {
      texto: '¿Qué dirección link-local se arma con EUI-64 a partir de esta MAC?',
      dato: mac,
      ayuda: 'fe80::...',
      corregir(resp) {
        const n = parseIPv6(resp);
        const explicacion = `Se parte la MAC, se mete ff:fe en el medio y se invierte el 7mo bit: ${r.pasos[2][1].split(' ')[0]} → ${r.pasos[2][1].split(' ')[2]}. Queda ${r.linkLocal}`;
        return { bien: n !== null && n === parseIPv6(r.linkLocal), mensaje: explicacion };
      },
    };
  }],
  ['subredes', () => {
    const prefijo = elegir([8, 12, 16, 20, 22, 24, 25, 26, 27, 28, 29, 30]);
    let n;
    do n = bitsAzar(32); while (Number(n >> 24n) < 1 || Number(n >> 24n) > 223);
    const m = mascara(32, prefijo);
    const bien = formatIPv4(n & m);
    return {
      texto: '¿Cuál es la dirección de red?',
      dato: `${formatIPv4(n)}/${prefijo}`,
      ayuda: 'dirección de red',
      corregir(resp) {
        const r = parseIPv4(resp.split('/')[0]);
        return { bien: r === (n & m), mensaje: `Se hace un AND entre la IP y la máscara ${formatIPv4(m)}: da ${bien}` };
      },
    };
  }],
  ['subredes', () => {
    const prefijo = entero(16, 30);
    const bien = 2 ** (32 - prefijo) - 2;
    return {
      texto: `¿Cuántos hosts usables tiene una red IPv4 /${prefijo}?`,
      ayuda: 'cantidad',
      corregir: (resp) => ({
        bien: soloDigitos(resp) === String(bien),
        mensaje: `Quedan ${32 - prefijo} bits de host: 2^${32 - prefijo} − 2 = ${bien.toLocaleString('es-AR')} (se restan la de red y la de broadcast).`,
      }),
    };
  }],
  ['subredes', () => {
    const v6 = Math.random() < 0.5;
    const grande = v6 ? elegir([48, 52, 56, 60]) : elegir([16, 20, 24]);
    const chica = v6 ? 64 : grande + entero(1, 6);
    const bien = 2 ** (chica - grande);
    return {
      texto: `¿Cuántas subredes /${chica} entran en un /${grande}${v6 ? ' de IPv6' : ''}?`,
      ayuda: 'cantidad',
      corregir: (resp) => ({
        bien: soloDigitos(resp) === String(bien),
        mensaje: `Hay ${chica - grande} bits de diferencia: 2^${chica - grande} = ${bien.toLocaleString('es-AR')}.`,
      }),
    };
  }],
  ['ruteo', () => {
    const tabla = tablaDePractica();
    const n = destinoParaRuta(elegir(['eth0', 'eth1', 'eth2', 'eth3']), tabla);
    const gana = rutaGanadora(n, tabla.rutas);
    const coinciden = tabla.rutas.filter((r) => enRango(n, r[1], r[2], 128)).map((r) => `${comprimirGrupos(r[1])}/${r[2]}`);
    return {
      texto: '¿Por qué interfaz sale este paquete?',
      dato: tabla.rutas.map((r) => `${comprimirGrupos(r[1])}/${r[2]} → ${r[0]}`).join('\n') + `\n\nDestino: ${comprimirGrupos(n)}`,
      opciones: ['eth0', 'eth1', 'eth2', 'eth3'],
      corregir: (resp) => ({
        bien: resp === gana[0],
        mensaje: coinciden.length > 1
          ? `Coinciden ${coinciden.join(', ')} y gana la más larga: ${gana[0]}.`
          : `Solo coincide la ruta por defecto ::/0, así que sale por ${gana[0]}.`,
      }),
    };
  }],
  ['ruteo', () => {
    const caso = elegir(['reenvia', 'reenvia', 'linklocal', 'multicast', 'hop', 'mtu']);
    let destino = comprimirGrupos((0x20010db8n << 96n) | (BigInt(entero(1, 0xfff)) << 80n) | BigInt(entero(1, 0xffff)));
    let hop = elegir([64, 128, 255, 2]);
    const mtu = elegir([1500, 1280]);
    let tam = entero(80, mtu);
    let correcta = 'Lo reenvía';
    let porque = `El Hop Limit alcanza y el paquete entra en la MTU, así que sale con Hop Limit ${hop - 1}.`;
    if (caso === 'linklocal') {
      destino = comprimirGrupos((0xfe80n << 112n) | BigInt(entero(1, 0xffff)));
      correcta = 'Lo descarta';
      porque = 'fe80::/10 es link-local: solo vale dentro del enlace y un router nunca la reenvía.';
    } else if (caso === 'multicast') {
      destino = elegir(['ff02::1', 'ff02::2']);
      hop = elegir([1, 255]);
      correcta = 'Lo procesa el router';
      porque = `${destino} es multicast de enlace: el router lo recibe y lo procesa, pero no lo reenvía.`;
    } else if (caso === 'hop') {
      hop = 1;
      correcta = 'Lo descarta';
      porque = 'Con Hop Limit 1, al restarle 1 queda en 0: se descarta y se avisa con ICMPv6 Time Exceeded.';
    } else if (caso === 'mtu') {
      tam = mtu === 1280 ? 1500 : entero(1501, 4000);
      correcta = 'Lo descarta';
      porque = `Mide ${tam} bytes y la MTU de la salida es ${mtu}. En IPv6 los routers no fragmentan: se descarta y se avisa con ICMPv6 Packet Too Big.`;
    }
    return {
      texto: '¿Qué hace el router con este paquete?',
      dato: `Destino: ${destino}\nHop Limit: ${hop}\nTamaño: ${tam} bytes (MTU de la salida: ${mtu})`,
      opciones: ['Lo reenvía', 'Lo descarta', 'Lo procesa el router'],
      corregir: (resp) => ({ bien: resp === correcta, mensaje: `${correcta}. ${porque}` }),
    };
  }],
  ['teoria', () => {
    const [frase, correcta] = elegir(AFIRMACIONES);
    return {
      texto: '¿De cuál de los dos es esto?',
      dato: frase,
      opciones: ['IPv4', 'IPv6'],
      corregir: (resp) => ({ bien: resp === correcta, mensaje: `Es de ${correcta}.` }),
    };
  }],
  ['teoria', () => {
    const [v4, v6] = elegir(EQUIVALENCIAS);
    return {
      texto: '¿Qué ocupa este lugar en IPv6?',
      dato: v4 + ' (IPv4)',
      opciones: opcionesCon(v6, EQUIVALENCIAS.map((e) => e[1])),
      corregir: (resp) => ({ bien: resp === v6, mensaje: `${v4} en IPv4 → ${v6} en IPv6.` }),
    };
  }],
  ['teoria', () => {
    const [frase, correcta] = elegir(SITUACIONES);
    return {
      texto: '¿Qué mecanismo de convivencia es?',
      dato: frase,
      opciones: ['Dual stack', 'Tunneling', 'Traducción'],
      corregir: (resp) => ({ bien: resp === correcta, mensaje: `Es ${correcta}.` }),
    };
  }],
];

const puntos = { bien: 0, total: 0, racha: 0 };

function mostrarPuntaje() {
  const el = $('puntaje');
  el.textContent = `${puntos.bien} de ${puntos.total}` + (puntos.racha >= 3 ? ` · racha de ${puntos.racha} 🔥` : '');
  reanimar(el, 'sube');
  $('barra-puntaje').style.width = puntos.total ? (puntos.bien / puntos.total) * 100 + '%' : '0';
}

// Papelitos que saltan desde un punto de la pantalla
function confeti(x, y) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colores = ['#ff8a3d', '#e25dd3', '#5b8cff', '#4cd685', '#ffb547'];
  for (let i = 0; i < 18; i++) {
    const c = crear('span', 'confeti');
    const angulo = Math.random() * Math.PI * 2;
    const fuerza = entero(60, 160);
    c.style.left = x + 'px';
    c.style.top = y + 'px';
    c.style.background = elegir(colores);
    c.style.setProperty('--dx', Math.cos(angulo) * fuerza + 'px');
    c.style.setProperty('--dy', Math.sin(angulo) * fuerza - 60 + 'px');
    c.style.setProperty('--rot', entero(-540, 540) + 'deg');
    document.body.append(c);
    setTimeout(() => c.remove(), 1100);
  }
}

function nuevaPregunta(enfocar = true) {
  const tema = $('tema').value;
  const posibles = PREGUNTAS.filter(([t]) => tema === 'todo' || t === tema);
  const p = elegir(posibles)[1]();
  const cont = $('pregunta');
  cont.replaceChildren();
  reanimar(cont, 'nueva');
  cont.append(crear('p', 'enunciado', p.texto));
  if (p.dato) cont.append(crear('p', 'dato-pregunta', p.dato));

  const resultado = crear('div', 'resultado');
  const otra = crear('button', 'boton', 'Otra pregunta →');
  otra.type = 'button';
  otra.onclick = () => nuevaPregunta();

  let respondida = false;
  const responder = (resp, origen) => {
    if (respondida || resp.trim() === '') return;
    respondida = true;
    const r = p.corregir(resp);
    puntos.total++;
    if (r.bien) { puntos.bien++; puntos.racha++; } else puntos.racha = 0;
    mostrarPuntaje();
    resultado.className = 'resultado ' + (r.bien ? 'bien' : 'mal');
    resultado.replaceChildren(crear('strong', '', r.bien ? '¡Bien! ' : 'No. '), r.mensaje);
    if (p.opciones) {
      origen.classList.add(r.bien ? 'bien' : 'mal');
      if (!r.bien) cont.querySelectorAll('.opciones button').forEach((b) => { if (p.corregir(b.textContent).bien) b.classList.add('era'); });
    } else if (!r.bien) reanimar(origen, 'sacudir');
    if (r.bien) {
      const caja = origen.getBoundingClientRect();
      confeti(caja.left + caja.width / 2, caja.top + caja.height / 2);
    }
    cont.querySelectorAll('.opciones button, form input, form button').forEach((b) => { b.disabled = true; });
    otra.hidden = false;
    otra.focus({ preventScroll: true });
  };

  if (p.opciones) {
    const ops = crear('div', 'opciones');
    p.opciones.forEach((o, i) => {
      const b = crear('button', '', o);
      b.type = 'button';
      b.style.setProperty('--i', i);
      b.onclick = () => responder(o, b);
      ops.append(b);
    });
    cont.append(ops);
  } else {
    const form = crear('form', 'buscador');
    const input = crear('input');
    input.placeholder = p.ayuda;
    input.autocomplete = 'off';
    input.spellcheck = false;
    form.append(input, crear('button', 'boton', 'Comprobar'));
    form.onsubmit = (ev) => { ev.preventDefault(); responder(input.value, form); };
    cont.append(form);
    if (enfocar) setTimeout(() => input.focus({ preventScroll: true }));
  }
  otra.hidden = true;
  cont.append(resultado, otra);
}

$('tema').onchange = () => nuevaPregunta();
nuevaPregunta(false);
