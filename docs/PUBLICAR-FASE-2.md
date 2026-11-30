# Poner en marcha la plataforma (fase 2)

Todo el código ya está. Falta conectar las cuentas (una sola vez):

1. **Supabase (proyecto AppsYa)** → SQL Editor → correr `supabase/001_salon.sql` (se puede correr dos veces).
   Después: Project Settings → Data API → *Exposed schemas* → sumar `salon` → Save.
2. **Cloudflare** → Workers & Pages → `salon-eventos` → Settings → Variables and Secrets (todas como *Secret*):
   - `SUPABASE_URL` = la URL del proyecto AppsYa (Project Settings → Data API).
   - `SUPABASE_SECRET_KEY` = la clave secreta (Project Settings → API Keys → *secret* o *service_role*).
   - `PLATAFORMA_MP_TOKEN` = Access Token de producción de la cuenta de Mercado Pago de Walter.
   - `PLATAFORMA_PASSWORD` = una contraseña de 12 letras o más para ver la lista de salones (si es más corta, la lista queda apagada).
3. **Mercado Pago (cuenta de Walter)** → Tus integraciones → la app → Webhooks → URL
   `https://salon-eventos.waltercorvalan505.workers.dev/api/plataforma/mp-webhook`, evento *Planes y suscripciones*.
4. Probar: crear un salón en `/registro`, cambiar algo en el panel, abrir `/<salon>/` y ver el cambio.

Lista de salones: `curl -H "Authorization: Bearer <PLATAFORMA_PASSWORD>" https://salon-eventos.waltercorvalan505.workers.dev/api/plataforma/salones`
