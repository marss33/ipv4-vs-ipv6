// Generadores de ejemplos al azar, para las demostraciones y la práctica.

const entero = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
const elegir = (lista) => lista[Math.floor(Math.random() * lista.length)];
const mezclar = (lista) => [...lista].sort(() => Math.random() - 0.5);

function bitsAzar(cantidad) {
  let n = 0n;
  for (let i = 0; i < cantidad; i += 16) n = (n << 16n) | BigInt(entero(0, 0xffff));
  return n & ((1n << BigInt(cantidad)) - 1n);
}

function ipv4Publica() {
  for (;;) {
    const n = bitsAzar(32);
    const primero = Number(n >> 24n);
    if (primero >= 1 && primero <= 223 && tipoDe(n, 4) === 'Pública') return formatIPv4(n);
  }
}

const ipv4Privada = () => elegir([
  `192.168.${entero(0, 255)}.${entero(1, 254)}`,
  `10.${entero(0, 255)}.${entero(0, 255)}.${entero(1, 254)}`,
  `172.${entero(16, 31)}.${entero(0, 255)}.${entero(1, 254)}`,
]);

// Primer byte par y con el bit U/L en 0: una MAC normal de fábrica
function macAzar() {
  const b = Array.from({ length: 6 }, () => entero(0, 255));
  b[0] &= 0xfc;
  return b.map(hex2).join(':');
}

function ipv6Global() {
  return (BigInt(entero(0x2000, 0x3fff)) << 112n) | (bitsAzar(48) << 64n);
}

// Para practicar abreviar: grupos con ceros a la izquierda y secuencias de ceros
function ipv6ConCeros() {
  const g = Array.from({ length: 8 }, () => {
    const r = Math.random();
    if (r < 0.3) return 0;
    if (r < 0.6) return entero(1, 0xff);
    if (r < 0.75) return entero(0x100, 0xfff);
    return entero(0x1000, 0xffff);
  });
  if (Math.random() < 0.85) {
    const largo = entero(2, 4);
    const ini = entero(1, 8 - largo);
    for (let i = ini; i < ini + largo; i++) g[i] = 0;
  }
  g[0] = elegir([0x2001, 0x2800 + entero(0, 0xff), 0x2a00 + entero(0, 0xff), 0xfd00 + entero(0, 0xff)]);
  if (g[0] === 0x2001) g[1] = elegir([0x0db8, 0x0db8, entero(1, 0xfff)]);
  return gruposABigInt(g);
}

const GENERADORES_V4 = [
  () => `192.168.${entero(0, 255)}.${entero(1, 254)}/${elegir([24, 24, 25, 26, 27, 28])}`,
  () => `10.${entero(0, 255)}.${entero(0, 255)}.${entero(1, 254)}/${elegir([8, 16, 20, 22, 24])}`,
  () => `172.${entero(16, 31)}.${entero(0, 255)}.${entero(1, 254)}/${elegir([12, 16, 20, 24])}`,
  () => `${ipv4Publica()}/${elegir([24, 27, 28, 29, 30, 32])}`,
  () => ipv4Publica(),
  () => `169.254.${entero(1, 254)}.${entero(1, 254)}/16`,
  () => `100.${entero(64, 127)}.${entero(0, 255)}.${entero(1, 254)}/10`,
  () => `${entero(224, 239)}.${entero(0, 255)}.${entero(0, 255)}.${entero(1, 254)}`,
  () => `127.0.0.${entero(1, 254)}`,
];

const GENERADORES_V6 = [
  () => comprimirIPv6((0x20010db8n << 96n) | (bitsAzar(32) << 64n) | BigInt(entero(1, 0xff))) + '/' + elegir([48, 56, 64]),
  () => comprimirIPv6(ipv6Global() | elegir([1n, bitsAzar(64)])) + '/' + elegir([32, 48, 56, 64]),
  () => comprimirIPv6((0xfe80n << 112n) | idEUI64(macAzar())),
  () => comprimirIPv6((0xfdn << 120n) | (bitsAzar(56) << 64n) | BigInt(entero(1, 0xffff))) + '/' + elegir([48, 64]),
  () => elegir(['ff02::1', 'ff02::2', `ff02::1:ff${hex2(entero(0, 255))}:${entero(0, 0xffff).toString(16)}`]),
  () => '::ffff:' + elegir([ipv4Publica(), ipv4Privada()]),
  () => comprimirIPv6((0x2002n << 112n) | (parseIPv4(ipv4Publica()) << 80n) | BigInt(entero(1, 0xff))) + '/48',
  () => comprimirGrupos((0x64ff9bn << 96n) | parseIPv4(ipv4Publica())),
  () => '::1',
];

// A veces la IPv6 sale escrita completa, para ver que el analizador la entiende igual
function ejemploAnalizar(version = elegir([4, 6])) {
  if (version === 4) return elegir(GENERADORES_V4)();
  const texto = elegir(GENERADORES_V6)();
  if (Math.random() < 0.25 && !texto.includes('.')) {
    const [dir, pre] = texto.split('/');
    return expandirIPv6(parseIPv6(dir)) + (pre ? '/' + pre : '');
  }
  return texto;
}

function ejemploSubredes() {
  const hex = () => entero(1, 0xffff).toString(16);
  return elegir([
    () => ({ red: `192.168.${entero(0, 255)}.0/24`, cantidad: entero(2, 12) }),
    () => ({ red: `10.${entero(0, 255)}.0.0/16`, cantidad: elegir([4, 8, 10, 20, 50, 100]) }),
    () => ({ red: `172.${entero(16, 31)}.0.0/16`, cantidad: elegir([3, 6, 30, 64]) }),
    () => ({ red: `2001:db8:${hex()}::/48`, cantidad: elegir([2, 4, 10, 16, 100, 256]) }),
    () => ({ red: `2001:db8:${hex()}:${hex2(entero(1, 255))}00::/56`, cantidad: elegir([2, 4, 16, 256]) }),
  ])();
}
