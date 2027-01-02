-- =====================================================================
-- FROZEN PROJECT: base de datos de Supabase (biblioteca en la nube, perfil, listas para compartir y reseñas de los lectores)
-- Se pega en Supabase → SQL Editor → Run. Ya está aplicado en el proyecto
-- "frozen-project" (jbujqndemyxxnxznhvqe); este archivo es la copia de referencia.
--
-- Cada fila es una obra de la biblioteca de un usuario. Cuando alguien quita una obra,
-- la fila se queda marcada como "borrada" para que sus otros dispositivos también la
-- quiten (si no, al sincronizar volvería a aparecer). Si la misma obra cambió en dos
-- dispositivos, gana el cambio más reciente ("cambiada").
-- Cada usuario solo puede ver y cambiar sus propias filas (Row Level Security).
-- Las columnas capitulo y nota llegaron después, con la migración "capitulo_y_nota"
-- (alter table ... add column y el trigger de abajo con "create or replace").
-- =====================================================================

create table public.biblioteca (
    usuario   uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    obra      text        not null check (char_length(obra) between 1 and 200 and obra ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    estado    text        check (estado in ('leyendo', 'por-leer', 'leido', 'en-pausa', 'abandonado')),
    favorito  boolean     not null default false,
    capitulo  integer     check (capitulo between 0 and 99999),   -- por qué capítulo vas (opcional)
    nota      smallint    check (nota between 1 and 10),          -- tu nota del 1 al 10 (opcional)
    borrada   boolean     not null default false,
    agregada  timestamptz not null default now(),
    cambiada  timestamptz not null default now(),
    primary key (usuario, obra),
    -- una obra que sigue en la biblioteca tiene etiqueta o es favorita
    constraint biblioteca_con_algo check (borrada or estado is not null or favorito)
);

comment on table public.biblioteca is
    'Biblioteca personal de cada usuario de Frozen Project: una fila por obra (borrada = la quitó).';

-- Seguridad: nadie sin sesión entra, y cada usuario solo toca lo suyo
alter table public.biblioteca enable row level security;

revoke all on table public.biblioteca from anon, authenticated;
grant select, insert, update, delete on table public.biblioteca to authenticated;

create policy "ver mi biblioteca" on public.biblioteca
    for select to authenticated using ((select auth.uid()) = usuario);

create policy "agregar a mi biblioteca" on public.biblioteca
    for insert to authenticated with check ((select auth.uid()) = usuario);

create policy "cambiar mi biblioteca" on public.biblioteca
    for update to authenticated
    using ((select auth.uid()) = usuario)
    with check ((select auth.uid()) = usuario);

create policy "borrar de mi biblioteca" on public.biblioteca
    for delete to authenticated using ((select auth.uid()) = usuario);

-- Antes de guardar: gana el cambio más reciente, fechas sensatas, un tope de obras por usuario
-- y una obra quitada no guarda ni capítulo ni nota
create function public.biblioteca_revisar() returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.borrada then
        new.capitulo := null;
        new.nota := null;
    end if;

    -- un reloj mal puesto (fecha del futuro) no puede ganarles para siempre a los demás cambios
    if new.cambiada > now() + interval '1 day' then
        new.cambiada := now();
    end if;
    if new.agregada > new.cambiada then
        new.agregada := new.cambiada;
    end if;

    if tg_op = 'UPDATE' then
        new.usuario := old.usuario;
        if new.cambiada < old.cambiada then
            return null;    -- ya hay un cambio más reciente guardado: se deja como está
        end if;
    elsif not exists (select 1 from public.biblioteca where usuario = new.usuario and obra = new.obra)
          and (select count(*) from public.biblioteca where usuario = new.usuario) >= 5000 then
        raise exception 'Tu biblioteca llegó al máximo de 5000 obras' using errcode = 'P0001';
    end if;

    return new;
end;
$$;

create trigger biblioteca_revisar
    before insert or update on public.biblioteca
    for each row execute function public.biblioteca_revisar();

-- "Borrar mi cuenta": borra el usuario y, en cascada, toda su biblioteca
create function public.borrar_mi_cuenta() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'Necesitas iniciar sesión' using errcode = '42501';
    end if;
    delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- (migración "latido_y_permisos")
-- La función interna de Supabase que activa RLS en tablas nuevas no se llama desde la API
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- "Latido": Supabase pausa los proyectos gratis con poca actividad en una semana.
-- Una tarea diaria de GitHub la llama (ver .github/workflows/mantener-supabase.yml)
create function public.ping() returns text
language sql
stable
set search_path = ''
as $$ select 'ok'::text $$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- =====================================================================
-- LISTAS PARA COMPARTIR («Mi top 10 de manhwa»)
-- Una lista es pública (sale en el apartado Listas) o privada: no sale en ninguna parte
-- y solo la abre quien tenga su enlace. El enlace es el código de la lista, al azar y
-- imposible de adivinar, y las privadas solo se pueden pedir con él (ver_lista): nadie
-- puede sacar un listado de ellas. Nunca se muestra quién es el usuario, solo el nombre
-- público (apodo) que eligió para firmar.
-- (migraciones "listas" y "listas_buscar_y_gustadas")
--
-- PARA REVISARLAS: en Supabase → Table Editor → listas, ordenar por «reportes».
--   · oculta = true    la quita para todos menos para su autor
--   · revisada = true  está bien: vuelve a salir y los reportes ya no la esconden
-- =====================================================================

-- Un texto que escribe la gente: largo permitido, sin caracteres invisibles ni enlaces
create function public.texto_sano(texto text, minimo integer, maximo integer, renglones boolean default false) returns boolean
language sql immutable
set search_path = ''
as $$
    select texto is not null
        and char_length(texto) between minimo and maximo
        and texto = btrim(texto, E' \t\n\r')
        and texto !~ (case when renglones then '[\u0001-\u0009\u000B-\u001F\u007F-\u009F]' else '[\u0001-\u001F\u007F-\u009F]' end)
        and texto !~ '[\u200B\u200C\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]'
        and texto !~ '[\u0300-\u036F]{4}'
        and texto !~* '(https?:|www\.|[[:alnum:]_.+-]+@[[:alnum:]-]+\.[[:alpha:]]{2,}|\m[[:alnum:]-]{2,}\.(com|net|org|info|io|gg|me|tv|xyz|link|shop|store|ru|cc|co|ly|app|site|online|top|club)\M)'
$$;

-- Las obras de una lista: [{"obra": "berserk", "nota": "por qué está aquí"}], hasta 100 y sin repetir
create function public.obras_de_lista_validas(obras jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
    select case when jsonb_typeof(obras) is distinct from 'array' then false
        when jsonb_array_length(obras) > 100 then false
        else not exists (
                select 1 from jsonb_array_elements(obras) x
                where jsonb_typeof(x) <> 'object'
                   or x - 'obra' - 'nota' <> '{}'::jsonb
                   or jsonb_typeof(x -> 'obra') is distinct from 'string'
                   or char_length(x ->> 'obra') > 200
                   or x ->> 'obra' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
                   or (x ? 'nota' and (jsonb_typeof(x -> 'nota') <> 'string' or not public.texto_sano(x ->> 'nota', 1, 240)))
            )
            and (select count(distinct x ->> 'obra') = count(*) from jsonb_array_elements(obras) x)
        end
$$;

-- 12 letras y números al azar (sin los que se confunden: 0 O, 1 l I): unas 10^21 posibilidades
create function public.codigo_de_lista() returns text
language sql volatile
set search_path = ''
as $$
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', 1 + get_byte(b.azar, i) % 57, 1), '')
    from (select extensions.gen_random_bytes(12) as azar) b, generate_series(0, 11) i
$$;

-- Buscar sin fijarse en tildes ni mayúsculas: «acción», «Accion» y «ACCIÓN» son lo mismo
create function public.sin_tildes(texto text) returns text
language sql immutable
set search_path = ''
as $$ select translate(lower(texto), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc') $$;

-- El nombre con el que cada quien firma sus listas y sus reseñas
create table public.perfiles (
    usuario  uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
    apodo    text        not null,
    creado   timestamptz not null default now(),
    cambiado timestamptz not null default now(),
    bloqueado boolean    not null default false,         -- (migración "resenas") no puede publicar nada más
    constraint perfiles_apodo_valido check (public.texto_sano(apodo, 2, 24) and apodo !~ '[@#/\\<>"]' and apodo ~ '[[:alnum:]]'),
    constraint perfiles_apodo_libre check (apodo !~* '(frozen|admin|moderador|soporte|oficial)')
);
create unique index perfiles_apodo_unico on public.perfiles (lower(apodo));
comment on table public.perfiles is 'Nombre público de cada usuario de Frozen Project (con él firma sus listas).';

-- =====================================================================
-- LA FOTO DEL PERFIL
-- Quien quiere que los demás vean su foto deja aquí una copia chiquita (hasta 256 × 256 y 20 KB). Sale junto a su
-- nombre público en lo que publica, y se pide por su código: /foto/<código> (api/foto.mjs la pide con ver_foto y la
-- vuelve a dibujar, así que nadie recibe el archivo tal como lo subió otro). Cada foto tiene un código nuevo y al azar;
-- la de antes se borra en ese momento, y todo se va con la cuenta.
-- (migración "fotos")
--
-- PARA REVISARLAS: en Supabase → SQL Editor:
--   select p.apodo, f.reportes, f.oculta, f.revisada, 'data:' || f.tipo || ';base64,' || encode(f.datos, 'base64') as ver
--   from public.fotos f join public.perfiles p using (usuario) where f.reportes > 0 or f.oculta order by f.reportes desc;
--   Lo de «ver» se pega en la barra del navegador y muestra la foto. Luego, en Table Editor → fotos:
--   · oculta = true    la quita para todos
--   · revisada = true  está bien: vuelve a salir y los reportes ya no la esconden
-- =====================================================================
create table public.fotos (
    usuario  uuid        primary key references public.perfiles (usuario) on delete cascade,
    codigo   text        unique,                         -- vacío: la quitó (la fila se queda por las cuentas de abajo)
    tipo     text        check (tipo in ('image/webp', 'image/jpeg')),
    datos    bytea,
    puesta   timestamptz not null default now(),
    dia      timestamptz not null default now(),         -- desde cuándo se cuentan las del último día…
    puestas  smallint    not null default 1,             -- …y cuántas puso
    faltas   smallint    not null default 0,             -- cuántas dejaron de salir por los reportes o porque Sorry las quitó…
    falta    timestamptz,                                -- …y cuándo fue la última (fotos_contar_faltas)
    reportes integer     not null default 0,
    revisada boolean     not null default false,         -- Sorry la vio y está bien: los reportes no la esconden
    oculta   boolean     not null default false,         -- Sorry la quitó: no la ve nadie
    constraint fotos_entera check ((codigo is null) = (datos is null) and (datos is null) = (tipo is null))
);
comment on table public.fotos is 'La foto de perfil que cada usuario de Frozen Project escogió mostrar a los demás.';

-- Quién reportó cada foto. «codigo» es la que reportó: si su dueño la cambia, la nueva empieza de cero
create table public.fotos_reportes (
    codigo text        not null,
    de     uuid        not null references public.fotos (usuario) on delete cascade,
    quien  uuid        not null references auth.users (id) on delete cascade,
    cuando timestamptz not null default now(),
    primary key (codigo, quien)
);
create index fotos_reportes_de_quien on public.fotos_reportes (quien, cuando desc);
create index fotos_reportes_de_dueno on public.fotos_reportes (de);

-- Nadie lee ni escribe estas tablas: todo pasa por las funciones de aquí
alter table public.fotos enable row level security;
alter table public.fotos_reportes enable row level security;
revoke all on table public.fotos, public.fotos_reportes from anon, authenticated;

-- De qué tipo es una imagen, mirando sus bytes; nada, si no es un WebP quieto o un JPEG cuadrado de 64 a 256 px.
-- El tamaño importa: un archivo de pocos KB puede decir que mide 16.000 × 16.000 y ahogar a quien lo abra. Ante la
-- duda dice que no: lo que genera un navegador al achicar una foto es un archivo simple, completo y sin nada de más
create function public.tipo_de_foto(imagen bytea) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
    largo integer := octet_length(imagen);
    i integer;
    trozo text;
    marca integer;
    cuanto bigint;
    ancho integer;
    alto integer;
    lienzo integer;
    entera boolean := false;
begin
    if largo is null or largo < 64 or largo > 20000 then
        return null;
    end if;

    -- WebP: RIFF, lo que pesa, WEBP y los trozos. VP8X (si está) va primero y dice lo que mide el lienzo
    if substring(imagen from 1 for 4) = '\x52494646'::bytea and substring(imagen from 9 for 4) = '\x57454250'::bytea then
        cuanto := get_byte(imagen, 4) + get_byte(imagen, 5) * 256::bigint + get_byte(imagen, 6) * 65536::bigint + get_byte(imagen, 7) * 16777216::bigint;
        if cuanto + 8 <> largo then
            return null;
        end if;
        i := 12;
        for vuelta in 1..8 loop
            exit when i + 18 > largo;
            trozo := encode(substring(imagen from i + 1 for 4), 'hex');
            cuanto := get_byte(imagen, i + 4) + get_byte(imagen, i + 5) * 256::bigint + get_byte(imagen, i + 6) * 65536::bigint + get_byte(imagen, i + 7) * 16777216::bigint;
            exit when i + 8 + cuanto > largo;
            entera := i + 8 + cuanto + (cuanto & 1) = largo and cuanto >= 10;      -- la imagen va de última
            if trozo = '56503858' then                                         -- VP8X, sin animación
                if vuelta > 1 or cuanto <> 10 or get_byte(imagen, i + 8) & 2 <> 0 then
                    return null;
                end if;
                lienzo := 1 + get_byte(imagen, i + 12) + get_byte(imagen, i + 13) * 256 + get_byte(imagen, i + 14) * 65536;
                if lienzo <> 1 + get_byte(imagen, i + 15) + get_byte(imagen, i + 16) * 256 + get_byte(imagen, i + 17) * 65536 then
                    return null;
                end if;
            elsif trozo = '56503820' then                                      -- VP8: con pérdida
                if get_byte(imagen, i + 8) & 1 <> 0 or substring(imagen from i + 12 for 3) is distinct from '\x9d012a'::bytea then
                    return null;
                end if;
                ancho := (get_byte(imagen, i + 14) + get_byte(imagen, i + 15) * 256) & 16383;
                alto := (get_byte(imagen, i + 16) + get_byte(imagen, i + 17) * 256) & 16383;
                exit;
            elsif trozo = '5650384c' then                                      -- VP8L: sin pérdida
                if get_byte(imagen, i + 8) <> 47 or get_byte(imagen, i + 12) >> 5 <> 0 then
                    return null;
                end if;
                ancho := 1 + get_byte(imagen, i + 9) + (get_byte(imagen, i + 10) & 63) * 256;
                alto := 1 + (get_byte(imagen, i + 10) >> 6) + get_byte(imagen, i + 11) * 4 + (get_byte(imagen, i + 12) & 15) * 1024;
                exit;
            elsif lienzo is null or trozo not in ('49434350', '414c5048') then -- antes de la imagen solo va el color (ICCP) o la transparencia (ALPH)
                return null;
            end if;
            i := i + 8 + cuanto::integer + (cuanto::integer & 1);
        end loop;
        return case when entera and ancho between 64 and 256 and alto = ancho and coalesce(lienzo, ancho) = ancho then 'image/webp' end;
    end if;

    -- JPEG: entero (termina en FFD9), y antes de la imagen solo los trozos de siempre, con el que dice cuánto mide
    if substring(imagen from 1 for 2) = '\xffd8'::bytea and substring(imagen from largo - 1 for 2) = '\xffd9'::bytea then
        i := 2;
        for vuelta in 1..40 loop
            exit when i + 10 > largo or get_byte(imagen, i) <> 255;
            marca := get_byte(imagen, i + 1);
            cuanto := get_byte(imagen, i + 2) * 256 + get_byte(imagen, i + 3);
            entera := marca = 218;                                             -- SOS: de aquí en adelante está la imagen
            exit when entera or cuanto < 2;
            if marca in (192, 193, 194) and ancho is null and get_byte(imagen, i + 4) = 8                    -- SOF: una sola, de 8 bits…
                and get_byte(imagen, i + 9) in (1, 3) and cuanto = 8 + 3 * get_byte(imagen, i + 9) then      -- …en grises o en color
                alto := get_byte(imagen, i + 5) * 256 + get_byte(imagen, i + 6);
                ancho := get_byte(imagen, i + 7) * 256 + get_byte(imagen, i + 8);
            elsif marca not in (196, 219, 221, 254) and marca not between 224 and 239 then                   -- DHT, DQT, DRI, COM y APPn
                exit;
            end if;
            i := i + 2 + cuanto::integer;
        end loop;
        return case when entera and ancho between 64 and 256 and alto = ancho then 'image/jpeg' end;
    end if;
    return null;
end;
$$;

-- Cuando una foto deja de salir se anota como falta, y si Sorry después la aprueba, se le quita. Las de hace más de un
-- mes ya no cuentan
create function public.fotos_contar_faltas() returns trigger
language plpgsql
set search_path = ''
as $$
declare
    salia boolean := not old.oculta and (old.revisada or old.reportes < 2);
    sale boolean := not new.oculta and (new.revisada or new.reportes < 2);
begin
    if old.codigo is null or new.codigo is distinct from old.codigo then return new; end if;       -- es otra: empieza de cero
    if salia and not sale then
        new.faltas := case when old.falta > now() - interval '30 days' then old.faltas else 0 end + 1;
        new.falta := now();
    elsif sale and not salia then
        new.faltas := greatest(old.faltas - 1, 0);
    end if;
    return new;
end;
$$;
create trigger fotos_contar_faltas before update on public.fotos
    for each row execute function public.fotos_contar_faltas();

-- El código de la foto de alguien, si los demás la pueden ver. Con 2 reportes de personas distintas deja de salir
-- hasta que Sorry la revise, y la de quien está bloqueado no sale
create function public.foto_de(persona uuid) returns text
language sql stable security definer
set search_path = ''
as $$
    select f.codigo from public.fotos f join public.perfiles p on p.usuario = f.usuario
    where f.usuario = persona and not f.oculta and (f.revisada or f.reportes < 2) and not p.bloqueado
$$;

-- Una foto, por su código: { tipo, datos } (la pide api/foto.mjs)
create function public.ver_foto(cual text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
    select jsonb_build_object('tipo', f.tipo, 'datos', translate(encode(f.datos, 'base64'), E'\n', ''))
    from public.fotos f where f.codigo = cual and public.foto_de(f.usuario) = cual
$$;

-- Tu perfil: tu nombre público, el código de la foto que muestras y si los demás la ven (sale)
create function public.mi_perfil() returns jsonb
language sql stable security definer
set search_path = ''
as $$
    select jsonb_build_object('apodo', p.apodo, 'foto', f.codigo, 'sale', f.codigo is not null and public.foto_de(p.usuario) is not null)
    from public.perfiles p left join public.fotos f on f.usuario = p.usuario
    where p.usuario = (select auth.uid())
$$;

-- Mostrar una foto (en base64), en lugar de la que había. Devuelve su código. Si en un mes dejaron de salir dos, toca
-- esperar: así nadie pone una tras otra, y dos malas cuentas tampoco dejan a alguien sin foto para siempre
create function public.poner_foto(imagen text) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
    firma public.perfiles%rowtype;
    antes public.fotos%rowtype;
    bytes bytea;
    clase text;
    nuevo text;
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    -- (con su nombre y su foto reservados hasta terminar: ni dos envíos ni un reporte a la vez se saltan las cuentas)
    select * into firma from public.perfiles where usuario = yo for update;
    if not found then raise exception 'Falta tu nombre público' using errcode = 'P0001'; end if;
    if firma.bloqueado then raise exception 'Tu cuenta no puede publicar' using errcode = 'P0001'; end if;
    select * into antes from public.fotos where usuario = yo for update;
    if antes.faltas >= 2 and antes.falta > now() - interval '30 days' then
        raise exception 'Por ahora no puedes mostrar fotos: otros lectores reportaron las de antes' using errcode = 'P0001';
    end if;
    if antes.puestas >= 10 and antes.dia > now() - interval '1 day' then
        raise exception 'Cambiaste tu foto muchas veces hoy: espera hasta mañana' using errcode = 'P0001';
    end if;

    if char_length(imagen) <= 27000 then
        begin
            bytes := decode(imagen, 'base64');
        exception when others then
            bytes := null;
        end;
    end if;
    clase := public.tipo_de_foto(bytes);
    if clase is null then raise exception 'Esa foto no se puede usar: prueba con otra' using errcode = 'P0001'; end if;

    nuevo := public.codigo_de_lista();
    insert into public.fotos as f (usuario, codigo, tipo, datos) values (yo, nuevo, clase, bytes)
    on conflict (usuario) do update set
        codigo = nuevo, tipo = clase, datos = bytes, puesta = now(),
        puestas = case when f.dia > now() - interval '1 day' then f.puestas + 1 else 1 end,
        dia = case when f.dia > now() - interval '1 day' then f.dia else now() end,
        reportes = 0, revisada = false, oculta = false;
    return nuevo;
end;
$$;

-- Dejar de mostrarla: se borra en ese momento
create function public.quitar_foto() returns void
language sql security definer
set search_path = ''
as $$
    update public.fotos set codigo = null, tipo = null, datos = null, reportes = 0, revisada = false, oculta = false
    where usuario = (select auth.uid()) and codigo is not null
$$;

create function public.reportar_foto(cual text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
    dueno uuid;
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    if public.esta_bloqueado(yo) then return; end if;
    perform pg_advisory_xact_lock(hashtextextended('reportar_foto ' || yo, 0));        -- de a uno: muchos a la vez no se saltan el tope
    if (select count(*) from public.fotos_reportes r where r.quien = yo and r.cuando > now() - interval '1 hour') >= 20 then
        raise exception 'Reportaste muchas en poco tiempo: espera un rato' using errcode = 'P0001';
    end if;
    select f.usuario into dueno from public.fotos f where f.codigo = cual and not f.oculta for no key update;      -- dos reportes a la vez se cuentan uno detrás del otro
    if dueno is null or dueno = yo then return; end if;
    insert into public.fotos_reportes (codigo, de, quien) values (cual, dueno, yo) on conflict do nothing;
    if not found then return; end if;
    update public.fotos set reportes = (select count(*) from public.fotos_reportes r where r.codigo = cual) where usuario = dueno;
    -- De paso, se van los de fotos que ya no existen (los de la última hora no: cuentan para el tope de arriba)
    delete from public.fotos_reportes r where r.cuando < now() - interval '1 hour' and not exists (select 1 from public.fotos f where f.codigo = r.codigo);
end;
$$;

revoke execute on function public.tipo_de_foto(bytea), public.fotos_contar_faltas(), public.foto_de(uuid), public.ver_foto(text), public.mi_perfil(),
    public.poner_foto(text), public.quitar_foto(), public.reportar_foto(text)
    from public, anon, authenticated;
grant execute on function public.ver_foto(text) to anon, authenticated;
grant execute on function public.mi_perfil(), public.poner_foto(text), public.quitar_foto(), public.reportar_foto(text) to authenticated;

-- ---------- Las listas ----------
create table public.listas (
    id          text        primary key default public.codigo_de_lista() check (id ~ '^[A-Za-z0-9]{12}$'),
    usuario     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    autor       text        not null,                       -- copia de su apodo (la pone listas_revisar)
    titulo      text        not null check (public.texto_sano(titulo, 3, 80)),
    descripcion text        not null default '' check (public.texto_sano(descripcion, 0, 400, true)),
    publica     boolean     not null default false,
    numerada    boolean     not null default true,          -- un ranking (1, 2, 3…) o solo un grupo
    obras       jsonb       not null default '[]' check (public.obras_de_lista_validas(obras)),
    cuantas     integer     not null generated always as (jsonb_array_length(obras)) stored,
    gustos      integer     not null default 0,
    reportes    integer     not null default 0,
    revisada    boolean     not null default false,         -- Sorry la vio y está bien: los reportes no la esconden
    oculta      boolean     not null default false,         -- Sorry la quitó: solo la ve su autor
    creada      timestamptz not null default now(),
    cambiada    timestamptz not null default now(),
    publicada   timestamptz,                                -- la primera vez que fue pública
    constraint listas_publica_con_algo check (not publica or jsonb_array_length(obras) >= 3)
);
comment on table public.listas is 'Listas de obras que hace cada usuario. Las privadas solo se abren con su enlace (ver_lista).';
create index listas_de_usuario on public.listas (usuario, cambiada desc);
create index listas_gustadas on public.listas (gustos desc, publicada desc) where publica and not oculta;
create index listas_recientes on public.listas (publicada desc) where publica and not oculta;
create index listas_con_obra on public.listas using gin (obras jsonb_path_ops) where publica and not oculta;

create table public.listas_gustos (
    lista   text        not null references public.listas (id) on delete cascade on update cascade,
    usuario uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    cuando  timestamptz not null default now(),
    primary key (lista, usuario)
);
create index listas_gustos_de_usuario on public.listas_gustos (usuario);

create table public.listas_reportes (
    lista   text        not null references public.listas (id) on delete cascade on update cascade,
    usuario uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    motivo  text        not null check (motivo in ('ofensiva', 'spam', 'mas18', 'otra')),
    cuando  timestamptz not null default now(),
    primary key (lista, usuario)
);
create index listas_reportes_de_usuario on public.listas_reportes (usuario);

-- Seguridad: cada quien ve y cambia lo suyo. Lo de los demás solo sale por las funciones de abajo
alter table public.perfiles enable row level security;
alter table public.listas enable row level security;
alter table public.listas_gustos enable row level security;
alter table public.listas_reportes enable row level security;
revoke all on table public.perfiles, public.listas, public.listas_gustos, public.listas_reportes from anon, authenticated;

grant select (usuario, apodo), insert (apodo), update (apodo) on table public.perfiles to authenticated;
create policy "ver mi nombre" on public.perfiles for select to authenticated using ((select auth.uid()) = usuario);
create policy "poner mi nombre" on public.perfiles for insert to authenticated with check ((select auth.uid()) = usuario);
create policy "cambiar mi nombre" on public.perfiles for update to authenticated
    using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);

grant select (id, autor, titulo, descripcion, publica, numerada, obras, cuantas, gustos, oculta, creada, cambiada, publicada),
      insert (titulo, descripcion, publica, numerada, obras),
      update (titulo, descripcion, publica, numerada, obras),
      delete on table public.listas to authenticated;
create policy "ver mis listas" on public.listas for select to authenticated using ((select auth.uid()) = usuario);
create policy "hacer listas" on public.listas for insert to authenticated with check ((select auth.uid()) = usuario);
create policy "cambiar mis listas" on public.listas for update to authenticated
    using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
create policy "borrar mis listas" on public.listas for delete to authenticated using ((select auth.uid()) = usuario);

-- Antes de guardar una lista: la firma, un tope por usuario y las fechas
create function public.listas_revisar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    if tg_op = 'UPDATE' then
        new.usuario := old.usuario;
        new.creada := old.creada;
        -- solo cambió un contador, la firma o el enlace: la lista sigue como estaba
        if (new.titulo, new.descripcion, new.publica, new.numerada, new.obras)
           is not distinct from (old.titulo, old.descripcion, old.publica, old.numerada, old.obras) then
            return new;
        end if;
    elsif (select count(*) from public.listas where usuario = new.usuario) >= 50 then
        raise exception 'Llegaste al máximo de 50 listas' using errcode = 'P0001';
    elsif (select count(*) from public.listas where usuario = new.usuario and creada > now() - interval '1 hour') >= 15 then
        raise exception 'Hiciste muchas listas en poco tiempo: espera un rato' using errcode = 'P0001';
    end if;

    select apodo into new.autor from public.perfiles where usuario = new.usuario;
    if new.autor is null then
        raise exception 'Falta tu nombre público' using errcode = 'P0001';
    end if;
    if new.publica and new.publicada is null then
        new.publicada := now();
    end if;
    new.cambiada := now();
    return new;
end;
$$;
create trigger listas_revisar before insert or update on public.listas
    for each row execute function public.listas_revisar();

-- Si cambias tu nombre, cambia la firma de tus listas
create function public.perfiles_firmar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    new.cambiado := now();
    if new.apodo is distinct from old.apodo then
        update public.listas set autor = new.apodo where usuario = new.usuario;
    end if;
    return new;
end;
$$;
create trigger perfiles_firmar before update on public.perfiles
    for each row execute function public.perfiles_firmar();

create function public.listas_contar_gustos() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    update public.listas l set gustos = (select count(*) from public.listas_gustos g where g.lista = l.id)
    where l.id = coalesce(new.lista, old.lista);
    return null;
end;
$$;
create trigger listas_contar_gustos after insert or delete on public.listas_gustos
    for each row execute function public.listas_contar_gustos();

-- ---------- Lo que se puede pedir desde la página ----------
-- Las públicas: «gustadas» o «recientes», buscando por título o autor, las de un autor o las que traen una obra.
-- Con 3 reportes de personas distintas deja de salir hasta que Sorry la revise
create function public.listas_publicas(orden text default 'gustadas', buscar text default '', de text default null, con text default null, desde integer default 0, limite integer default 24)
returns table (id text, titulo text, descripcion text, autor text, foto text, numerada boolean, cuantas integer, primeras jsonb, gustos integer, publicada timestamptz)
language sql stable security definer
set search_path = ''
as $$
    with q as (select '%' || replace(replace(replace(public.sin_tildes(left(btrim(coalesce(buscar, '')), 60)), '\', '\\'), '%', '\%'), '_', '\_') || '%' as patron)
    select l.id, l.titulo, left(l.descripcion, 180), l.autor, public.foto_de(l.usuario), l.numerada, l.cuantas,
           (select jsonb_agg(x.o -> 'obra' order by x.i) from jsonb_array_elements(l.obras) with ordinality as x(o, i) where x.i <= 5),
           l.gustos, l.publicada
    from public.listas l, q
    where l.publica and not l.oculta and (l.revisada or l.reportes < 3)
      and (q.patron = '%%' or public.sin_tildes(l.titulo) like q.patron or public.sin_tildes(l.autor) like q.patron)
      and (de is null or lower(l.autor) = lower(de))
      and (con is null or l.obras @> jsonb_build_array(jsonb_build_object('obra', con)))
    order by case when orden = 'recientes' then 0 else l.gustos end desc, l.publicada desc, l.id
    offset least(greatest(coalesce(desde, 0), 0), 5000) limit least(greatest(coalesce(limite, 24), 1), 48)
$$;

-- Las que te gustaron (solo mientras sigan siendo públicas)
create function public.listas_que_me_gustan()
returns table (id text, titulo text, descripcion text, autor text, foto text, numerada boolean, cuantas integer, primeras jsonb, gustos integer, publicada timestamptz)
language sql stable security definer
set search_path = ''
as $$
    select l.id, l.titulo, left(l.descripcion, 180), l.autor, public.foto_de(l.usuario), l.numerada, l.cuantas,
           (select jsonb_agg(x.o -> 'obra' order by x.i) from jsonb_array_elements(l.obras) with ordinality as x(o, i) where x.i <= 5),
           l.gustos, l.publicada
    from public.listas_gustos g join public.listas l on l.id = g.lista
    where g.usuario = (select auth.uid()) and l.publica and not l.oculta and (l.revisada or l.reportes < 3)
    order by g.cuando desc limit 100
$$;

-- Una lista entera, con su código (así se abren las privadas)
create function public.ver_lista(codigo text) returns jsonb
language sql stable security definer
set search_path = ''
as $$
    select jsonb_build_object(
        'id', l.id, 'titulo', l.titulo, 'descripcion', l.descripcion, 'autor', l.autor, 'foto', public.foto_de(l.usuario), 'publica', l.publica,
        'numerada', l.numerada, 'obras', l.obras, 'gustos', l.gustos, 'creada', l.creada, 'cambiada', l.cambiada,
        'oculta', l.oculta, 'mia', coalesce(l.usuario = (select auth.uid()), false),
        'megusta', exists (select 1 from public.listas_gustos g where g.lista = l.id and g.usuario = (select auth.uid())))
    from public.listas l
    where l.id = codigo and (not l.oculta or l.usuario = (select auth.uid()))
$$;

create function public.gustar_lista(codigo text, gusta boolean) returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
    total integer;
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    if gusta then
        insert into public.listas_gustos (lista, usuario)
        select l.id, yo from public.listas l where l.id = codigo and not l.oculta and l.usuario <> yo
        on conflict do nothing;
    else
        delete from public.listas_gustos where lista = codigo and usuario = yo;
    end if;
    select l.gustos into total from public.listas l where l.id = codigo;
    return total;
end;
$$;

create function public.reportar_lista(codigo text, motivo text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    insert into public.listas_reportes (lista, usuario, motivo)
    select l.id, yo, reportar_lista.motivo from public.listas l where l.id = codigo and l.usuario <> yo
    on conflict do nothing;
    update public.listas l set reportes = (select count(*) from public.listas_reportes r where r.lista = l.id) where l.id = codigo;
end;
$$;

-- Un enlace nuevo para una lista: el de antes deja de servir
create function public.cambiar_enlace_lista(codigo text) returns text
language plpgsql security definer
set search_path = ''
as $$
declare
    nuevo text := public.codigo_de_lista();
begin
    update public.listas set id = nuevo where id = codigo and usuario = auth.uid();
    if not found then raise exception 'Esa lista no es tuya' using errcode = '42501'; end if;
    return nuevo;
end;
$$;

revoke execute on function public.texto_sano(text, integer, integer, boolean), public.obras_de_lista_validas(jsonb),
    public.codigo_de_lista(), public.sin_tildes(text), public.listas_revisar(), public.perfiles_firmar(), public.listas_contar_gustos(),
    public.listas_publicas(text, text, text, text, integer, integer), public.ver_lista(text), public.listas_que_me_gustan(),
    public.gustar_lista(text, boolean), public.reportar_lista(text, text), public.cambiar_enlace_lista(text)
    from public, anon, authenticated;
-- las comprobaciones de las tablas corren con los permisos de quien guarda
grant execute on function public.texto_sano(text, integer, integer, boolean), public.obras_de_lista_validas(jsonb), public.codigo_de_lista() to authenticated;
grant execute on function public.listas_publicas(text, text, text, text, integer, integer), public.ver_lista(text) to anon, authenticated;
grant execute on function public.listas_que_me_gustan(), public.gustar_lista(text, boolean), public.reportar_lista(text, text), public.cambiar_enlace_lista(text) to authenticated;

-- =====================================================================
-- RESEÑAS DE LOS LECTORES
-- Lo que opina la gente de Frozen Project de cada obra: una reseña por persona y obra (con su nota,
-- si quiere ponerla) y respuestas a las de los demás. Las lee cualquiera; para escribir hay que entrar,
-- y se firman con el mismo nombre público de las listas. Sirve igual para la página y para la app.
-- (migración "resenas")
--
-- PARA REVISARLAS: en Supabase → Table Editor → resenas, ordenar por «reportes».
--   · oculta = true    la quita para todos menos para quien la escribió
--   · revisada = true  está bien: vuelve a salir y los reportes ya no la esconden
-- Y en perfiles, bloqueado = true no deja que esa persona publique nada más (ni reseñas ni listas).
-- =====================================================================

-- El texto de una reseña: algo que se vea, sin caracteres invisibles, sin enlaces y con un renglón en blanco
-- seguido como mucho. Es más permisivo que texto_sano con los puntos: «muy buena.me encantó» no es un enlace,
-- pero «t.co/abc» sí. (resenas_revisar lo deja antes con saltos de línea normales y las tildes juntas a su letra)
create function public.texto_de_resena(texto text, maximo integer) returns boolean
language sql immutable
set search_path = ''
as $$
    select texto is not null
        and char_length(texto) between 2 and least(maximo, 3000)
        and texto = btrim(texto, E' \t\n\r')
        and texto !~ '[\u0001-\u0009\u000B-\u001F\u007F-\u00A0\u00AD\u034F\u115F\u1160\u2800\u3164\uFFA0]'
        and texto !~ '[\u2000-\u200C\u200E\u200F\u2028-\u202F\u205F-\u2069\u3000\uFEFF]'
        and texto !~ '[\u0300-\u036F]{4}'
        and texto !~ '\n[ ]*\n[ ]*\n'
        and replace(texto, U&'\200D', '') !~* '([a-z]{2,}://|www\.|[[:alnum:]_.+-]+@[[:alnum:]-]+\.[[:alpha:]]{2,}|\m[[:alnum:]-]{2,}\.(com|net|org|info|io|gg|tv|xyz|link|shop|store|ru|cc|ly|app|site|online|club)\M|\m(t|wa|discord|telegram|linktr|paypal)\.(me|ee)\M|\m[[:alnum:]-]+\.[a-z]{2,}/[[:alnum:]])'
$$;

-- Insultos de odio, invitaciones a hacerse daño y abuso de menores: eso no se publica (tampoco en un nombre).
-- Lo demás que esté fuera de lugar lo reportan los lectores
create function public.texto_amable(texto text) returns boolean
language sql immutable
set search_path = ''
as $$
    select public.sin_tildes(replace(left(texto, 3000), U&'\200D', '')) !~ '\m(maricon(es|a|as|azo)?|sudacas?|travelos?|sidos[oa]s?|retrasad[oa]s? mental(es)?|n[i1]gg(er|a)s?|fagg?ots?|kys|kill yourself|matate|suicidate|ahorcate|cortate las venas|ojala te mueras|porno infantil|child porn)\M'
$$;

alter table public.perfiles drop constraint perfiles_apodo_libre;
alter table public.perfiles add constraint perfiles_apodo_libre check (public.sin_tildes(apodo) !~ '(frozen|admin|moderador|soporte|oficial)');
alter table public.perfiles add constraint perfiles_apodo_amable check (public.texto_amable(apodo));

create table public.resenas (
    id          bigint      primary key generated always as identity,
    obra        text        not null check (char_length(obra) between 1 and 200 and obra ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    responde_a  bigint      references public.resenas (id) on delete cascade,      -- vacío: es una reseña; si no, a cuál responde
    usuario     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    autor       text        not null,                       -- copia de su nombre público (la pone resenas_revisar)
    nota        smallint    check (nota between 1 and 10),  -- opcional
    texto       text        not null,
    spoiler     boolean     not null default false,         -- cuenta partes de la historia
    utiles      integer     not null default 0,
    reportes    integer     not null default 0,
    revisada    boolean     not null default false,         -- Sorry la vio y está bien: los reportes no la esconden
    oculta      boolean     not null default false,         -- Sorry la quitó: solo la ve quien la escribió
    creada      timestamptz not null default now(),
    editada     timestamptz,                                -- la última vez que cambió el texto
    constraint resenas_texto check (public.texto_de_resena(texto, case when responde_a is null then 3000 else 600 end)),
    constraint resenas_amable check (public.texto_amable(texto)),
    constraint resenas_respuesta_sin_nota check (responde_a is null or nota is null)
);
comment on table public.resenas is 'Reseñas de las obras que escriben los lectores de Frozen Project, y las respuestas (responde_a).';
create unique index resenas_una_por_obra on public.resenas (obra, usuario) where responde_a is null;
create index resenas_hilo on public.resenas (responde_a, creada) where responde_a is not null;
create index resenas_de_usuario on public.resenas (usuario, creada desc);
create index resenas_nuevas on public.resenas (creada desc) where responde_a is null and not oculta;

create table public.resenas_utiles (
    resena  bigint      not null references public.resenas (id) on delete cascade,
    usuario uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    cuando  timestamptz not null default now(),
    primary key (resena, usuario)
);
create index resenas_utiles_de_usuario on public.resenas_utiles (usuario);

create table public.resenas_reportes (
    resena  bigint      not null references public.resenas (id) on delete cascade,
    usuario uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    motivo  text        not null check (motivo in ('ofensiva', 'spoiler', 'spam', 'mas18', 'otra')),
    cuando  timestamptz not null default now(),
    primary key (resena, usuario)
);
create index resenas_reportes_de_usuario on public.resenas_reportes (usuario, cuando desc);

-- Quien borró una reseña que ya no salía (la quitó Sorry o la reportaron) no puede reseñar otra vez esa obra:
-- si no, bastaría con borrarla y volver a escribir lo mismo
create table public.resenas_vetos (
    usuario uuid not null references auth.users (id) on delete cascade,
    obra    text not null,
    primary key (usuario, obra)
);

-- Seguridad: cada quien ve y cambia lo suyo. Lo de los demás solo sale por las funciones de abajo
alter table public.resenas enable row level security;
alter table public.resenas_utiles enable row level security;
alter table public.resenas_reportes enable row level security;
alter table public.resenas_vetos enable row level security;
revoke all on table public.resenas, public.resenas_utiles, public.resenas_reportes, public.resenas_vetos from anon, authenticated;

grant select (id, obra, responde_a, autor, nota, texto, spoiler, utiles, oculta, creada, editada),
      insert (obra, responde_a, nota, texto, spoiler),
      update (nota, texto, spoiler),
      delete on table public.resenas to authenticated;
create policy "ver mis reseñas" on public.resenas for select to authenticated using ((select auth.uid()) = usuario);
create policy "escribir reseñas" on public.resenas for insert to authenticated with check ((select auth.uid()) = usuario);
create policy "cambiar mis reseñas" on public.resenas for update to authenticated
    using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
create policy "borrar mis reseñas" on public.resenas for delete to authenticated using ((select auth.uid()) = usuario);

-- Antes de guardar: el texto en orden, la firma, a qué se responde y los topes contra el spam
create function public.resenas_revisar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
    padre public.resenas%rowtype;
    firma public.perfiles%rowtype;
begin
    new.texto := btrim(normalize(regexp_replace(new.texto, E'\r\n?', E'\n', 'g'), NFC), E' \t\n\r');
    if tg_op = 'UPDATE' then
        new.usuario := old.usuario;
        new.obra := old.obra;
        new.responde_a := old.responde_a;
        new.creada := old.creada;
        -- solo cambió un contador, la firma o la revisión: la reseña sigue como estaba
        if (new.nota, new.texto, new.spoiler) is not distinct from (old.nota, old.texto, old.spoiler) then
            return new;
        end if;
    end if;

    if tg_op = 'INSERT' then
        -- (con su nombre reservado hasta terminar: dos envíos a la vez no se saltan los topes)
        select * into firma from public.perfiles where usuario = new.usuario for update;
    else
        select * into firma from public.perfiles where usuario = new.usuario;
    end if;
    if firma.bloqueado and new.usuario = auth.uid() then
        raise exception 'Tu cuenta no puede publicar' using errcode = 'P0001';
    end if;

    if tg_op = 'UPDATE' then
        if new.texto is distinct from old.texto then
            new.editada := now();
            new.revisada := false;          -- es otro texto: los reportes vuelven a contar
        end if;
        -- si dos lectores avisaron que tiene spoilers, quien la escribió no puede quitar el aviso
        if not new.spoiler and new.usuario = auth.uid() and (select count(*) from public.resenas_reportes where resena = new.id and motivo = 'spoiler') >= 2 then
            new.spoiler := true;
        end if;
        return new;
    end if;

    if firma.apodo is null then
        raise exception 'Falta tu nombre público' using errcode = 'P0001';
    end if;
    new.autor := firma.apodo;

    if new.responde_a is not null then
        select * into padre from public.resenas where id = new.responde_a;
        if not found or padre.oculta or (padre.reportes >= 3 and not padre.revisada) then
            raise exception 'Esa reseña ya no está' using errcode = 'P0001';
        end if;
        if padre.responde_a is not null then
            raise exception 'Solo se puede responder a una reseña' using errcode = 'P0001';
        end if;
        new.obra := padre.obra;
        if (select count(*) from public.resenas where usuario = new.usuario and responde_a is not null and creada > now() - interval '1 hour') >= 30 then
            raise exception 'Escribiste muchas respuestas en poco tiempo: espera un rato' using errcode = 'P0001';
        end if;
    elsif exists (select 1 from public.resenas_vetos where usuario = new.usuario and obra = new.obra) then
        raise exception 'Ya no puedes reseñar esta obra: la que tenías se quitó por los reportes de otros lectores' using errcode = 'P0001';
    elsif (select count(*) from public.resenas where usuario = new.usuario and responde_a is null and creada > now() - interval '1 hour') >= 20 then
        raise exception 'Escribiste muchas reseñas en poco tiempo: espera un rato' using errcode = 'P0001';
    end if;
    if (select count(*) from public.resenas where usuario = new.usuario) >= 3000 then
        raise exception 'Llegaste al máximo de reseñas' using errcode = 'P0001';
    end if;
    return new;
end;
$$;
create trigger resenas_revisar before insert or update on public.resenas
    for each row execute function public.resenas_revisar();

create function public.resenas_vetar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    -- (si se está borrando la cuenta entera, no queda nada que anotar)
    if old.responde_a is null and (old.oculta or (old.reportes >= 3 and not old.revisada))
       and exists (select 1 from auth.users where id = old.usuario) then
        insert into public.resenas_vetos (usuario, obra) values (old.usuario, old.obra) on conflict do nothing;
    end if;
    return null;
end;
$$;
create trigger resenas_vetar after delete on public.resenas
    for each row execute function public.resenas_vetar();

create function public.resenas_contar_utiles() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    -- primero se reserva la reseña: así dos votos a la vez se cuentan uno detrás del otro y no se pierde ninguno
    perform 1 from public.resenas where id = coalesce(new.resena, old.resena) for no key update;
    update public.resenas r set utiles = (select count(*) from public.resenas_utiles u where u.resena = r.id)
    where r.id = coalesce(new.resena, old.resena);
    return null;
end;
$$;
create trigger resenas_contar_utiles after insert or delete on public.resenas_utiles
    for each row execute function public.resenas_contar_utiles();

-- Si cambias tu nombre, cambia la firma de tus listas y de tus reseñas
create or replace function public.perfiles_firmar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
    new.cambiado := now();
    if new.apodo is distinct from old.apodo then
        if old.bloqueado and new.usuario = auth.uid() then
            raise exception 'Tu cuenta no puede cambiar de nombre' using errcode = 'P0001';
        end if;
        update public.listas set autor = new.apodo where usuario = new.usuario;
        update public.resenas set autor = new.apodo where usuario = new.usuario;
    end if;
    return new;
end;
$$;

-- Quien está bloqueado tampoco publica listas
create or replace function public.listas_revisar() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
    firma public.perfiles%rowtype;
begin
    if tg_op = 'UPDATE' then
        new.usuario := old.usuario;
        new.creada := old.creada;
        -- solo cambió un contador, la firma o el enlace: la lista sigue como estaba
        if (new.titulo, new.descripcion, new.publica, new.numerada, new.obras)
           is not distinct from (old.titulo, old.descripcion, old.publica, old.numerada, old.obras) then
            return new;
        end if;
    elsif (select count(*) from public.listas where usuario = new.usuario) >= 50 then
        raise exception 'Llegaste al máximo de 50 listas' using errcode = 'P0001';
    elsif (select count(*) from public.listas where usuario = new.usuario and creada > now() - interval '1 hour') >= 15 then
        raise exception 'Hiciste muchas listas en poco tiempo: espera un rato' using errcode = 'P0001';
    end if;

    select * into firma from public.perfiles where usuario = new.usuario;
    if firma.apodo is null then
        raise exception 'Falta tu nombre público' using errcode = 'P0001';
    end if;
    if firma.bloqueado and new.publica and new.usuario = auth.uid() then
        raise exception 'Tu cuenta no puede publicar' using errcode = 'P0001';
    end if;
    new.autor := firma.apodo;
    if new.publica and new.publicada is null then
        new.publicada := now();
    end if;
    new.cambiada := now();
    return new;
end;
$$;

-- ---------- Lo que se puede pedir desde la página y desde la app ----------
-- Las reseñas de una obra: cuántas hay, el promedio de sus notas, la tuya y una tanda de las demás («utiles» o
-- «recientes»). Con 3 reportes de personas distintas, una reseña deja de salir hasta que Sorry la revise
create function public.resenas_de(de_obra text, orden text default 'utiles', desde integer default 0, limite integer default 5)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
    with yo as (select auth.uid() as id),
    escogidas as (
        (select r.*, true as mia, (not r.oculta and (r.revisada or r.reportes < 3)) as sale
         from public.resenas r, yo where r.obra = de_obra and r.responde_a is null and r.usuario = yo.id)
        union all
        (select r.*, false as mia, true as sale
         from public.resenas r, yo
         where r.obra = de_obra and r.responde_a is null and not r.oculta and (r.revisada or r.reportes < 3) and r.usuario is distinct from yo.id
         order by case when orden = 'recientes' then 0 else r.utiles end desc, r.creada desc, r.id desc
         offset least(greatest(coalesce(desde, 0), 0), 5000) limit least(greatest(coalesce(limite, 5), 1), 50))
    ),
    listas as (
        select e.mia, e.utiles, e.creada, e.id, jsonb_build_object(
            'id', e.id, 'autor', e.autor, 'foto', public.foto_de(e.usuario), 'nota', e.nota, 'texto', e.texto, 'spoiler', e.spoiler, 'utiles', e.utiles,
            'creada', e.creada, 'editada', e.editada, 'sale', e.sale,
            'util', exists (select 1 from public.resenas_utiles u where u.resena = e.id and u.usuario = yo.id),
            'respuestas', (select count(*) from public.resenas h
                where h.responde_a = e.id and ((not h.oculta and (h.revisada or h.reportes < 3)) or h.usuario = yo.id))
        ) as dato
        from escogidas e, yo
    )
    select jsonb_build_object('total', c.total, 'notas', c.notas, 'promedio', c.promedio,
        'mia', (select dato from listas where mia),
        'resenas', coalesce((select jsonb_agg(dato order by case when orden = 'recientes' then 0 else utiles end desc, creada desc, id desc) from listas where not mia), '[]'::jsonb))
    from (select count(*) as total, count(nota) as notas, round(avg(nota), 1) as promedio
          from public.resenas where obra = de_obra and responde_a is null and not oculta and (revisada or reportes < 3)) c
$$;

-- Las respuestas a una reseña, de la primera a la última (hasta 200)
create function public.respuestas_de(de_resena bigint) returns jsonb
language sql stable security definer
set search_path = ''
as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'autor', h.autor, 'foto', public.foto_de(h.usuario), 'texto', h.texto, 'spoiler', h.spoiler,
        'creada', h.creada, 'editada', h.editada, 'mia', h.mia, 'sale', h.sale) order by h.creada, h.id), '[]'::jsonb)
    from (
        select r.*, (not r.oculta and (r.revisada or r.reportes < 3)) as sale, coalesce(r.usuario = yo.id, false) as mia
        from (select auth.uid() as id) yo, public.resenas r join public.resenas p on p.id = r.responde_a
        where r.responde_a = de_resena
          and ((not p.oculta and (p.revisada or p.reportes < 3)) or p.usuario = yo.id)
          and ((not r.oculta and (r.revisada or r.reportes < 3)) or r.usuario = yo.id)
        order by r.creada, r.id limit 200
    ) h
$$;

-- Lo último que escribió la gente, una por persona y sin spoilers (para Inicio). Mira hasta 500, de la más nueva
-- hacia atrás: así nadie llena Inicio por escribir muchas seguidas
create function public.resenas_recientes(limite integer default 6) returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
    tope integer := least(greatest(coalesce(limite, 6), 1), 12);
    vistos uuid[] := '{}';
    salida jsonb := '[]'::jsonb;
    r record;
begin
    for r in
        select x.id, x.obra, x.usuario, x.autor, x.nota, x.texto, x.creada from public.resenas x
        where x.responde_a is null and not x.oculta and (x.revisada or x.reportes < 3) and not x.spoiler and char_length(x.texto) >= 40
        order by x.creada desc, x.id desc limit 500
    loop
        continue when r.usuario = any (vistos);
        vistos := vistos || r.usuario;
        salida := salida || jsonb_build_object('id', r.id, 'obra', r.obra, 'autor', r.autor, 'foto', public.foto_de(r.usuario), 'nota', r.nota, 'texto', left(r.texto, 260), 'creada', r.creada);
        exit when cardinality(vistos) >= tope;
    end loop;
    return salida;
end;
$$;

-- Si a esa persona la bloqueó Sorry (no publica, no marca y no reporta)
create function public.esta_bloqueado(quien uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$ select coalesce((select p.bloqueado from public.perfiles p where p.usuario = quien), false) $$;

-- Marcar una reseña como útil (o quitar la marca). Devuelve cuántas marcas tiene, o nada si ya no sale
create function public.marcar_util(cual bigint, util boolean) returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    if util and not public.esta_bloqueado(yo) then
        insert into public.resenas_utiles (resena, usuario)
        select r.id, yo from public.resenas r
        where r.id = cual and r.responde_a is null and not r.oculta and (r.revisada or r.reportes < 3) and r.usuario <> yo
        on conflict do nothing;
    elsif not util then
        delete from public.resenas_utiles where resena = cual and usuario = yo;
    end if;
    return (select r.utiles from public.resenas r where r.id = cual and r.responde_a is null and not r.oculta and (r.revisada or r.reportes < 3));
end;
$$;

-- Reportar: con dos avisos de «spoiler» queda marcada como spoiler; con tres de lo demás, deja de salir. Si Sorry
-- ya la revisó, los reportes se anotan pero no le cambian nada
create function public.reportar_resena(cual bigint, motivo text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
    yo uuid := auth.uid();
begin
    if yo is null then raise exception 'Necesitas iniciar sesión' using errcode = '42501'; end if;
    if public.esta_bloqueado(yo) then return; end if;
    perform pg_advisory_xact_lock(hashtextextended('reportar_resena ' || yo, 0));        -- (migración "fotos") de a uno: muchos a la vez no se saltan el tope
    if (select count(*) from public.resenas_reportes x where x.usuario = yo and x.cuando > now() - interval '1 hour') >= 20 then
        raise exception 'Reportaste muchas en poco tiempo: espera un rato' using errcode = 'P0001';
    end if;
    perform 1 from public.resenas where id = cual for no key update;      -- dos reportes a la vez se cuentan uno detrás del otro
    insert into public.resenas_reportes (resena, usuario, motivo)
    select r.id, yo, reportar_resena.motivo from public.resenas r where r.id = cual and not r.oculta and r.usuario <> yo
    on conflict do nothing;
    if not found then return; end if;
    update public.resenas r set
        reportes = (select count(*) from public.resenas_reportes x where x.resena = r.id and x.motivo <> 'spoiler'),
        spoiler = r.spoiler or (not r.revisada and (select count(*) from public.resenas_reportes x where x.resena = r.id and x.motivo = 'spoiler') >= 2)
    where r.id = cual;
end;
$$;

revoke execute on function public.texto_de_resena(text, integer), public.texto_amable(text), public.resenas_revisar(), public.resenas_vetar(),
    public.resenas_contar_utiles(), public.esta_bloqueado(uuid),
    public.resenas_de(text, text, integer, integer), public.respuestas_de(bigint), public.resenas_recientes(integer),
    public.marcar_util(bigint, boolean), public.reportar_resena(bigint, text)
    from public, anon, authenticated;
-- las comprobaciones de la tabla corren con los permisos de quien guarda
grant execute on function public.texto_de_resena(text, integer), public.texto_amable(text), public.sin_tildes(text) to authenticated;
grant execute on function public.resenas_de(text, text, integer, integer), public.respuestas_de(bigint), public.resenas_recientes(integer) to anon, authenticated;
grant execute on function public.marcar_util(bigint, boolean), public.reportar_resena(bigint, text) to authenticated;
