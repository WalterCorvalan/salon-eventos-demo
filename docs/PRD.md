# Documento de requisitos (PRD)

## 01 Resumen
- **Nombre:** Salón Eventos (plantilla). Demo: "Salón Aurora".
- **Frase:** La web de tu salón con un cotizador que arma el presupuesto solo y te lo manda por WhatsApp.
- **Descripción:** Sitio listo para salones de fiestas, quintas y party halls. El cliente elige espacio, fecha, turno, invitados y adicionales, ve el total al instante y lo envía por WhatsApp o seña con Mercado Pago. Todo se configura en un solo archivo (`config.js`).

## 02 Problema
- El dueño contesta una y otra vez "¿cuánto sale para 60 personas un sábado a la noche?".
- Cada consulta mal contestada o tarde es una fecha que se va a otro salón (una fecha de sábado vale cientos de miles de pesos).

## 03 Objetivo
- Que un salón nuevo quede online con sus precios en menos de 1 día de trabajo.
- Que la consulta llegue armada: fecha, turno, invitados, adicionales y total.

## 04 Usuarios
- Dueño o encargado del salón (recibe las consultas, carga precios a través nuestro).
- Cliente final que organiza un cumpleaños, 15, casamiento o evento de empresa.

## 05 Funcionalidades (versión 1)
- **Portada:** marca, hero, "por qué elegirnos", galería con filtros y modal, ubicación, Instagram.
- **N espacios:** cada uno con mínimo y máximo de invitados, turnos con horario y precio, fotos.
- **Cotizador en vivo:** fecha (detecta fin de semana y feriados), turno, invitados, adicionales por categoría.
- **Tipos de precio:** por persona, alquiler fijo, fijo, por cantidad, distinto por turno, incluido, a consultar.
- **Reglas:** recargo de fin de semana (%), mínimo a cobrar, combos con precio especial.
- **Fechas ocupadas:** calendario propio que muestra los días tomados y no deja elegirlos.
- **WhatsApp:** envío del presupuesto armado con un clic.
- **Seña con Mercado Pago:** porcentaje configurable; el monto se recalcula en el servidor.
- **Plan de pagos:** seña + N cuotas (informativo).
- **3 temas:** claro (quinta), oscuro (party hall), elegante (casamientos).
- **Franja "Demo · tu marca acá":** se apaga con un ajuste.
- **Panel del dueño (`admin.html`, chico):** inicio con próximo evento y números del año; historial de eventos (fecha, tipo, invitados, total, cobrado, estado; señado/confirmado bloquea la fecha en la web); precios de cada espacio y de cada opción; agregar, editar, ocultar o borrar opciones y categorías (tarjetas nuevas del cotizador); cambiar portada, galería y fotos de cada espacio; **organización de cada evento** (personal con nombre, puesto, servicio, horas y pago; sugerencia de 1 mozo cada 20 invitados; DJ, animación, banda, foto y video con horas y pago; juegos propios del stock o alquilados con proveedor y costo, avisando si no alcanza el stock ese día; lugares habilitados como pileta o quincho; cuánto le queda al salón); **stock de juegos y lugares** propios y lista de alquileres que vienen. Fase 1: se guarda en el navegador. Fase 2: base de datos y login (`docs/PANEL-FASE-2.md`).

- **Plataforma (fase 2, venta automática):** el dueño se registra solo en `/registro` (14 días gratis, sin tarjeta), su web queda online al instante en `/<salon>/` con la plantilla, y desde su panel configura todo: **Mi salón** (nombre, WhatsApp, dirección, Instagram, portada y textos, estilo y colores, logo, espacios con capacidad y turnos, recargo de finde, anticipación, mínimo, seña y cuotas), fotos, precios y opciones. Conecta **su** Mercado Pago para cobrar señas (la seña pagada aparece sola como evento "Señado" y bloquea la fecha). Paga el plan con suscripción de Mercado Pago. Datos de cada salón separados.

## 06 Fuera de alcance (por ahora)
- Bot de WhatsApp y CRM de consultas (módulo pago futuro).
- Fechas ocupadas desde Google Sheets o el panel central (hoy se cargan en `config.js`).
- Recuperar la contraseña por email (hoy: "escribinos por WhatsApp").
- Dominio propio por salón (hoy: `/<salon>/` dentro del dominio de la plataforma).
- Login de clientes, reservas confirmadas automáticamente.

## 07 Modelo de negocio
- Abono mensual fijo: **ARS 49.900/mes** (Walter, 29/11/2026), 14 días gratis, sin costo de instalación y sin comisión por evento.
- Extra futuro Bot + CRM: a definir.

## 08 Métricas de éxito
- 3 salones pagos en los primeros 3 meses.
- Que cada salón reciba al menos 5 presupuestos armados por WhatsApp por mes.
