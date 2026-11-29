# Sistema de diseño

## 01 Identidad
Cálido, festivo, colorido y hecho a mano: como el moodboard de una **decoradora de eventos** (Walter, 29/11: "nada que parezca IA"). Papel, letra a mano, banderines, ramitas, arcos y baldosas de colores.

## 02 Colores (por tema, variables CSS en `style.css`)
| Token | Claro (quinta) | Oscuro (party hall) | Elegante (casamientos) | Uso |
|---|---|---|---|---|
| `--fondo` | #FBF4EA (papel) | #0B0A10 | #FAF7F2 | Fondo de página (con grano de papel) |
| `--superficie` | #FFFDF9 | #15131D | #FFFFFF | Tarjetas |
| `--suave-fondo` | #F6E8DA | #1C1928 | #F1EBE2 | Secciones alternas |
| `--texto` | #2B201D | #F4F1EA | #24201C | Texto principal |
| `--apagado` | #75655C | #A19BB0 | #776E63 | Texto secundario |
| `--primario` | #7A2E45 (vino) | #C9B6FF | #24201C | Selección, precios, sobretítulos |
| `--acento` | #CF6A3F (terracota) | #E8C27A | #A88452 | Botones principales |
| `--tinta` | #3B1E2A (ciruela) | #1C1928 | #24201C | Barra del resumen y pie |
| `--borde` | #ECDCCB | #2A2638 | #E7DED1 | Bordes |
| `--rosa` / `--rosa-suave` | #E3958D / #F9DFD8 | #E59A94 / #3A2430 | #C99A8E / #F2E4DE | Paleta de decoradora: baldosas, banderines, subrayados |
| `--salvia` / `--salvia-suave` | #84A074 / #E1EAD6 | #9DB38C / #24302A | #9AA58C / #E7EBDF | idem (ramitas) |
| `--mostaza` / `--mostaza-suave` | #D9A23A / #F8E7BF | #E8C27A / #3A3020 | #C9A15B / #F2E8D3 | idem (subrayado a mano) |
| `--cielo` / `--cielo-suave` | #7FA9C4 / #DDE9F0 | #9CC0D6 / #1E2A33 | #9AAFBD / #E4EBEF | idem |
| `--wa` | #25D366 | #25D366 | #25D366 | Botón WhatsApp |
| `--error` | #C2412D | #FF6B81 | #A3352A | Fechas ocupadas, errores |

Un cliente puede pisar `primario` y `acento` con sus colores en `config.js` (`marca.colores`).

## 02b Detalles "hechos a mano" (capa decoradora al final de `style.css`)
- Palabras destacadas (`h1 em`, `h2 em`) y sobretítulos en **Caveat** (letra a mano, no es serif), con subrayado dibujado en mostaza y una ramita en salvia. El tema elegante queda sobrio, sin letra a mano.
- Banderines de colores arriba del cotizador; borde ondulado entre la portada y el contenido, y arriba del pie.
- "Por qué elegirnos": tarjetitas de color (rosa, salvia, mostaza, cielo) con el ícono en una baldosa con forma de piedra.
- Galería: la foto grande con forma de arco; los epígrafes como cartelitos de papel inclinados.
- Pasos del cotizador: número a mano en una baldosa de color; cada paso toma un color de la paleta para sus íconos.
- Las formas y dibujos son máscaras SVG pintadas con los tokens (no hay colores fijos en los dibujos).

## 03 Tipografía
- Títulos: Bricolage Grotesque 700, letras juntas (-0.035em). La palabra destacada va en el mismo tipo pero fina (300) y en `--acento`. Tema elegante: Jost 400 (destacada en cursiva fina).
- **Nada de fuentes con serif** (las de "colita"): Walter las rechaza.
- Texto: Manrope 400–800.
- H1 (hero): clamp(60px, 15vw, 132px) · H2: clamp(38px, 7vw, 64px) · H3: 24–28px
- Sobretítulos: 12px, mayúsculas, espaciado 0.16em, color `--acento`, con línea a la izquierda.
- Montos grandes (total, invitados): en la fuente de títulos, números tabulares.

## 04 Espaciado
Escala de 4px: 4, 8, 12, 16, 20, 28, 36, 48, 72, 104 (secciones: 72px celular, 104px desde tablet).

## 05 Bordes
- Tarjetas: 18px (`--radio`; elegante 6px) · Opciones: 12px · Botones: píldora (elegante: rectos, mayúsculas).

## 06 Componentes
- **Hero:** foto a pantalla completa con degradé abajo, título grande, datos rápidos (capacidad, espacios) y tarjeta de vidrio "Próximo sábado libre" que elige esa fecha en el cotizador.
- **Navegación:** transparente sobre el hero; al bajar se vuelve sólida con desenfoque.
- **Botón primario:** fondo `--acento` con sombra del mismo color.
- **Tarjeta de opción:** ícono en baldosa de color; seleccionada: borde doble `--primario`, ícono en degradé y tilde. Dos columnas también en celular (Walter las prefiere así), con márgenes laterales de 14px. Abajo, tras una línea punteada: monto grande en `--primario` + unidad chica, y el total en una etiqueta `--acento`.
- **Calendario:** días redondos; finde = punto `--acento`; ocupado = tachado `--error`; elegido = círculo `--primario`.
- **Resumen:** en celular, cápsula flotante oscura (`--tinta`) con el total y botón "Ver detalle", que aparece recién al bajar de la portada (no tapa el hero); en escritorio, columna fija.
- **Pie:** marca grande, y columnas Visitanos / Escribinos / Tu fecha.
- **Galería:** grilla tipo mosaico, primera foto grande, epígrafe sobre degradé.

## 07 Íconos
Dibujos de Lucide (licencia ISC) en `iconos.js`, pintados **a dos tonos**: línea + relleno suave (`.duo`). Siempre van dentro de una "baldosa" con color: en "Por qué elegirnos", baldosa con degradé (alternando `--acento` y `--primario`); en las opciones, baldosa suave de `--acento` que se vuelve degradé `--primario` al elegirla. Nunca íconos de línea sueltos (Walter los ve "de IA"). Las flechas, tildes y +/− quedan solo con línea. En `config.js` se pone el nombre (`"landmark"`, `"trees"`…); si se pone un emoji, se muestra el emoji.

## 07b Fotos
Las fotos de la demo son reales, con licencia libre (CC0 o Unsplash): ver `img/demo/CREDITOS.md`. Cada cliente las reemplaza por las suyas.

## 08 Pantallas
- Celular: < 640px · Tablet: 640–1024px · Escritorio: > 1024px (resumen pasa a columna lateral fija).

## 09 Panel del dueño (`admin.css`)
- Mismo lenguaje que la web (decoradora): papel #FBF4EA con grano, tokens `--p-*` + la paleta rosa/salvia/mostaza/cielo. Color principal `--p-marca` = vino (`primario` del salón), `--p-acento` = terracota; menú lateral y barra de abajo en ciruela `--p-tinta` #3B1E2A con banderines; la sección activa en rosa suave.
- Letra a mano (Caveat) en sobretítulos, meses del historial y etiquetas chicas. Títulos en Bricolage Grotesque, texto en Manrope.
- Baldosas con forma de piedra en colores rotativos (rosa, salvia, mostaza, cielo); los números del año en tarjetas de esos colores.
- "Próximo evento": foto del espacio, banderines colgando arriba y etiqueta "En N días" en mostaza.
- Estados (ok #2F7A4A, aviso #A8691B, error #C2412D, info #3B5F9A) siempre con texto, nunca solo color.
- Editar = hoja lateral en compu, hoja desde abajo en celular. Cada cambio muestra aviso con "Deshacer" (sin confirm/alert).
- Organización del evento: pestañas "Datos / Organización" dentro de la hoja (más ancha, 620 px). Arriba, cuentas en ciruela (cobrás, organización, te queda en letra a mano). Cada bloque con su color: personal rosa, música y shows cielo, juegos mostaza, lugares salvia. Botones "+ Mozo", "+ DJ"… punteados del color del bloque.
- Gráfico "Eventos por mes": realizados en vino lisos, reservados en mostaza rayados (se distinguen sin color), leyenda y texto al pasar.

## Reglas
- Nunca usar colores fuera de los tokens.
- Primero celular.
- Modo oscuro: es el tema "oscuro", se elige por config, no por el sistema.
