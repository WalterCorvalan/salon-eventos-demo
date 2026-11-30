-- Salón Eventos · plataforma (fase 2). Va en el proyecto de Supabase de AppsYa, en su propio schema "salon".
-- Se puede correr más de una vez (if not exists / create or replace / on conflict).
-- Después de correrla: Settings → API (Data API) → Exposed schemas → sumar "salon".
-- Seguridad: RLS prendido y SIN políticas en todas las tablas → con la clave pública (anon) no se ve nada.
-- Solo el Worker, con la clave secreta (service_role), lee y escribe.
-- ROLLBACK: drop schema salon cascade; delete from storage.objects where bucket_id = 'salon-fotos'; delete from storage.buckets where id = 'salon-fotos';

create schema if not exists salon;

-- Un salón = un cliente de la plataforma (su web, su panel, su plan)
create table if not exists salon.salones (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  nombre text not null check (length(nombre) between 1 and 60),
  email text not null unique check (length(email) <= 120),
  whatsapp text check (whatsapp ~ '^[0-9]{10,15}$'),
  pass_hash text not null,
  datos jsonb not null default '{}'::jsonb,           -- todo lo del panel (misma forma que estadoInicial() de panel-datos.js)
  version integer not null default 1,                  -- sube con cada guardado (evita pisar cambios de otra compu)
  mp_token text,                                       -- Access Token de Mercado Pago DEL SALÓN (para cobrar sus señas)
  estado text not null default 'prueba' check (estado in ('prueba', 'activa', 'vencida', 'pausada')),
  prueba_hasta timestamptz,
  suscripcion_id text,                                 -- suscripción de Mercado Pago a la plataforma
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

-- Señas pedidas desde la web de cada salón (se marcan "pagada" cuando Mercado Pago lo confirma)
create table if not exists salon.senas (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salon.salones(id) on delete cascade,
  seleccion jsonb not null,
  total integer not null check (total >= 0),
  monto integer not null check (monto >= 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'pagada')),
  pago_id text unique,
  creado timestamptz not null default now()
);
create index if not exists senas_salon_idx on salon.senas (salon_id, creado desc);

-- Claves internas del servidor (por ejemplo, la que firma las sesiones si no hay AUTH_SECRET)
create table if not exists salon.ajustes_servidor (
  clave text primary key,
  valor text not null,
  creado timestamptz not null default now()
);

alter table salon.salones enable row level security;
alter table salon.senas enable row level security;
alter table salon.ajustes_servidor enable row level security;

-- Suma el evento de una seña pagada al panel del salón (una sola vez por pago) y sube la versión
create or replace function salon.agregar_evento(p_salon uuid, p_evento jsonb)
returns boolean
language plpgsql
set search_path = salon, pg_temp
as $$
declare
  actual jsonb;
begin
  select datos into actual from salon.salones where id = p_salon for update;
  if not found then
    return false;
  end if;
  if jsonb_typeof(actual) is distinct from 'object' then
    actual := '{}'::jsonb;
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(actual -> 'eventos', '[]'::jsonb)) ev
    where ev ->> 'id' = p_evento ->> 'id'
  ) then
    return false;
  end if;
  update salon.salones
     set datos = jsonb_set(actual, '{eventos}', coalesce(actual -> 'eventos', '[]'::jsonb) || jsonb_build_array(p_evento), true),
         version = version + 1,
         actualizado = now()
   where id = p_salon;
  return true;
end;
$$;

-- Permisos: nadie de afuera; solo service_role (el Worker)
revoke all on schema salon from public, anon, authenticated;
revoke all on all tables in schema salon from public, anon, authenticated;
revoke all on function salon.agregar_evento(uuid, jsonb) from public, anon, authenticated;
grant usage on schema salon to service_role;
grant select, insert, update, delete on all tables in schema salon to service_role;
grant execute on function salon.agregar_evento(uuid, jsonb) to service_role;
alter default privileges in schema salon revoke all on tables from public, anon, authenticated;

-- Fotos de cada salón: públicas para ver (son las de su web), solo el Worker sube (clave secreta)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-fotos', 'salon-fotos', true, 1572864, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
