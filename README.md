# IPv4 vs IPv6

Página que hice para Tecnología de las Comunicaciones 2 para entender las diferencias entre IPv4 e IPv6. Tiene la teoría resumida, una calculadora de direcciones y subredes, los pasos para abreviar IPv6, EUI-64, un paquete que pasa por routers para ver qué hace cada versión, ejemplos de dual stack, tunneling y traducción, y preguntas para practicar. Casi todo tiene un botón para generar ejemplos al azar.

También tiene Hop Limit, un juego donde sos un router y tenés que mandar cada paquete IPv6 por la interfaz correcta antes de que se llene el buffer. Son 8 niveles que van sumando reglas (link-local, multicast, Hop Limit, prefijo más largo y MTU) y un modo infinito.

Está hecha en JavaScript sin librerías, así que alcanza con abrir el index.html en el navegador.
