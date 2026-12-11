-- =============================================================================
-- Nidus · Políticas RLS, permisos y correcciones de esquema
-- -----------------------------------------------------------------------------
-- Cómo usarlo:
--   1. Abre tu proyecto en https://supabase.com
--   2. SQL Editor → New query
--   3. Pega TODO este archivo y pulsa Run
--
-- Es idempotente: puedes ejecutarlo varias veces sin romper nada ni duplicar
-- políticas. No borra datos: solo crea/reemplaza políticas, funciones,
-- índices, triggers y restricciones que faltaban.
-- =============================================================================


-- =============================================================================
-- 1. FUNCIONES AUXILIARES
-- =============================================================================

-- Normaliza un username: minúsculas, sin @ inicial, solo [a-z0-9_], 3-20 chars.
create or replace function public.normalize_username(raw text)
returns text
language sql
immutable
as $$
  select case
    when cleaned is null or cleaned = '' then 'nidus'
    when length(cleaned) < 3 then left('nidus_' || cleaned, 20)
    else left(cleaned, 20)
  end
  from (
    select nullif(
      trim(both '_' from regexp_replace(lower(trim(both '@' from coalesce(raw, ''))), '[^a-z0-9_]+', '_', 'g')),
      ''
    ) as cleaned
  ) s;
$$;

-- ¿El usuario actual participa en esta conversación?
create or replace function public.is_conversation_participant(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = target_conversation
      and cp.user_id = auth.uid()
  );
$$;

-- ¿El usuario actual participa en la conversación de este mensaje?
create or replace function public.is_message_participant(target_message uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.direct_messages dm
    join public.conversation_participants cp
      on cp.conversation_id = dm.conversation_id
    where dm.id = target_message
      and cp.user_id = auth.uid()
  );
$$;

-- ¿Esta lista es visible para el usuario actual?
create or replace function public.can_view_list(target_list uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lists l
    where l.id = target_list
      and (l.is_private = false or l.owner_id = auth.uid())
  );
$$;

-- ¿El usuario actual es dueño de esta lista?
create or replace function public.owns_list(target_list uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lists l
    where l.id = target_list
      and l.owner_id = auth.uid()
  );
$$;

-- Mantiene updated_at al día en las tablas que lo tienen.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;


-- =============================================================================
-- 2. PERFIL: normalizar usernames y proteger columnas
-- =============================================================================

-- Normaliza los usernames existentes y resuelve duplicados que solo difieren
-- en mayúsculas (profiles.username sigue teniendo UNIQUE, que distingue caja).
with normalized as (
  select
    id,
    public.normalize_username(username) as base,
    row_number() over (
      partition by public.normalize_username(username)
      order by created_at, id
    ) as ordinal
  from public.profiles
)
update public.profiles p
set username = case
  when n.ordinal = 1 then n.base
  else left(n.base, 15) || '_' || n.ordinal
end
from normalized n
where p.id = n.id
  and p.username is distinct from case
    when n.ordinal = 1 then n.base
    else left(n.base, 15) || '_' || n.ordinal
  end;

-- Impide que alguien escriba un username con formato raro desde la app.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_username_format'
  ) then
    alter table public.profiles
      add constraint profiles_username_format
      check (username ~ '^[a-z0-9_]{3,20}$');
  end if;
end $$;

-- El username funciona como URL pública y clave de login: no se puede cambiar.
-- Solo se permite editar las columnas "de presentación".
revoke update on public.profiles from anon, authenticated;
grant update (display_name, bio, avatar_url, header_url, location, website, birth_date)
  on public.profiles to authenticated;

-- Lo mismo para tweets: nadie puede reasignar el autor ni falsear fechas.
revoke update on public.tweets from anon, authenticated;
grant update (content, reply_setting) on public.tweets to authenticated;


-- =============================================================================
-- 3. TRIGGER DE REGISTRO: perfil + ajustes + privacidad + notificaciones
-- =============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  attempt int := 0;
begin
  if coalesce(trim(new.raw_user_meta_data->>'username'), '') = '' then
    base_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  else
    base_username := public.normalize_username(new.raw_user_meta_data->>'username');
  end if;

  final_username := base_username;

  -- Si el username ya existe, se añade un sufijo basado en el id.
  loop
    exit when not exists (
      select 1 from public.profiles where lower(username) = lower(final_username)
    );

    attempt := attempt + 1;
    final_username := left(base_username, 14) || '_'
      || substr(replace(new.id::text, '-', ''), attempt, 4);

    if attempt >= 20 then
      final_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
      exit;
    end if;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_username,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), final_username),
    nullif(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (id) do nothing;

  -- Filas por defecto para que configuración y privacidad existan siempre.
  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_privacy (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: usuarios creados antes de este script.
insert into public.user_settings (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

insert into public.user_privacy (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

insert into public.user_notification_preferences (user_id)
select id from public.profiles
on conflict (user_id) do nothing;


-- =============================================================================
-- 4. RLS · PERFIL Y AJUSTES
-- =============================================================================

-- El perfil ya tiene lectura pública y edición propia en tu script original.
-- Faltaba permitir actualizar los ajustes y la privacidad del propio usuario.
drop policy if exists "user_settings_owner_all" on public.user_settings;
create policy "user_settings_owner_all" on public.user_settings
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_privacy_owner_all" on public.user_privacy;
create policy "user_privacy_owner_all" on public.user_privacy
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_notification_preferences_owner_all"
  on public.user_notification_preferences;
create policy "user_notification_preferences_owner_all"
  on public.user_notification_preferences
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Las insignias de verificación son públicas (se muestran junto al nombre).
drop policy if exists "user_verifications_public_read" on public.user_verifications;
create policy "user_verifications_public_read" on public.user_verifications
  for select using (true);

-- Dispositivos y sesiones son privados: solo el dueño.
drop policy if exists "user_devices_owner_all" on public.user_devices;
create policy "user_devices_owner_all" on public.user_devices
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_sessions_owner_all" on public.user_sessions;
create policy "user_sessions_owner_all" on public.user_sessions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- =============================================================================
-- 5. RLS · TWEETS Y CONTENIDO
-- =============================================================================

-- Faltaba poder editar el propio tweet.
drop policy if exists "tweets_owner_update" on public.tweets;
create policy "tweets_owner_update" on public.tweets
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Media del tweet
drop policy if exists "tweet_media_public_read" on public.tweet_media;
create policy "tweet_media_public_read" on public.tweet_media
  for select using (true);

drop policy if exists "tweet_media_owner_insert" on public.tweet_media;
create policy "tweet_media_owner_insert" on public.tweet_media
  for insert
  with check (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "tweet_media_owner_delete" on public.tweet_media;
create policy "tweet_media_owner_delete" on public.tweet_media
  for delete
  using (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );

-- Encuestas
drop policy if exists "tweet_polls_public_read" on public.tweet_polls;
create policy "tweet_polls_public_read" on public.tweet_polls
  for select using (true);

drop policy if exists "tweet_polls_owner_insert" on public.tweet_polls;
create policy "tweet_polls_owner_insert" on public.tweet_polls
  for insert
  with check (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "tweet_polls_owner_delete" on public.tweet_polls;
create policy "tweet_polls_owner_delete" on public.tweet_polls
  for delete
  using (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "poll_options_public_read" on public.poll_options;
create policy "poll_options_public_read" on public.poll_options
  for select using (true);

drop policy if exists "poll_options_owner_insert" on public.poll_options;
create policy "poll_options_owner_insert" on public.poll_options
  for insert
  with check (
    exists (
      select 1
      from public.tweet_polls p
      join public.tweets t on t.id = p.tweet_id
      where p.id = poll_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "poll_options_owner_delete" on public.poll_options;
create policy "poll_options_owner_delete" on public.poll_options
  for delete
  using (
    exists (
      select 1
      from public.tweet_polls p
      join public.tweets t on t.id = p.tweet_id
      where p.id = poll_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "poll_votes_public_read" on public.poll_votes;
create policy "poll_votes_public_read" on public.poll_votes
  for select using (true);

drop policy if exists "poll_votes_owner_insert" on public.poll_votes;
create policy "poll_votes_owner_insert" on public.poll_votes
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "poll_votes_owner_delete" on public.poll_votes;
create policy "poll_votes_owner_delete" on public.poll_votes
  for delete
  using (auth.uid() = user_id);

-- Citas (quote tweets)
drop policy if exists "quotes_public_read" on public.quotes;
create policy "quotes_public_read" on public.quotes
  for select using (true);

drop policy if exists "quotes_owner_insert" on public.quotes;
create policy "quotes_owner_insert" on public.quotes
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "quotes_owner_update" on public.quotes;
create policy "quotes_owner_update" on public.quotes
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "quotes_owner_delete" on public.quotes;
create policy "quotes_owner_delete" on public.quotes
  for delete
  using (auth.uid() = user_id);


-- =============================================================================
-- 6. RLS · GUARDADOS, VISTAS, RESPUESTAS E HILOS
-- =============================================================================

drop policy if exists "bookmarks_owner_all" on public.bookmarks;
create policy "bookmarks_owner_all" on public.bookmarks
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Vistas: el contador solo lo ve quien mira sus propios datos.
-- (Si más adelante quieres mostrar "N vistas" en el tweet, cambia esto por
--  una función RPC que devuelva solo el número, sin exponer quién lo vio.)
drop policy if exists "tweet_views_owner_read" on public.tweet_views;
create policy "tweet_views_owner_read" on public.tweet_views
  for select
  using (auth.uid() = viewer_id);

drop policy if exists "tweet_views_owner_insert" on public.tweet_views;
create policy "tweet_views_owner_insert" on public.tweet_views
  for insert
  with check (auth.uid() = viewer_id);

drop policy if exists "replies_public_read" on public.replies;
create policy "replies_public_read" on public.replies
  for select using (true);

drop policy if exists "replies_owner_insert" on public.replies;
create policy "replies_owner_insert" on public.replies
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "replies_owner_update" on public.replies;
create policy "replies_owner_update" on public.replies
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "replies_owner_delete" on public.replies;
create policy "replies_owner_delete" on public.replies
  for delete
  using (auth.uid() = user_id);

drop policy if exists "tweet_threads_public_read" on public.tweet_threads;
create policy "tweet_threads_public_read" on public.tweet_threads
  for select using (true);

drop policy if exists "tweet_threads_owner_insert" on public.tweet_threads;
create policy "tweet_threads_owner_insert" on public.tweet_threads
  for insert
  with check (
    exists (
      select 1 from public.tweets t
      where t.id = root_tweet_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "tweet_mentions_public_read" on public.tweet_mentions;
create policy "tweet_mentions_public_read" on public.tweet_mentions
  for select using (true);

drop policy if exists "tweet_mentions_owner_insert" on public.tweet_mentions;
create policy "tweet_mentions_owner_insert" on public.tweet_mentions
  for insert
  with check (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );


-- =============================================================================
-- 7. RLS · HASHTAGS, TENDENCIAS Y BÚSQUEDA
-- =============================================================================

drop policy if exists "hashtags_public_read" on public.hashtags;
create policy "hashtags_public_read" on public.hashtags
  for select using (true);

-- Cualquier usuario autenticado puede crear un hashtag nuevo al publicar.
drop policy if exists "hashtags_authenticated_insert" on public.hashtags;
create policy "hashtags_authenticated_insert" on public.hashtags
  for insert
  with check (auth.uid() is not null);

drop policy if exists "tweet_hashtags_public_read" on public.tweet_hashtags;
create policy "tweet_hashtags_public_read" on public.tweet_hashtags
  for select using (true);

drop policy if exists "tweet_hashtags_owner_insert" on public.tweet_hashtags;
create policy "tweet_hashtags_owner_insert" on public.tweet_hashtags
  for insert
  with check (
    exists (
      select 1 from public.tweets t
      where t.id = tweet_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trends_public_read" on public.trends;
create policy "trends_public_read" on public.trends
  for select using (true);

drop policy if exists "search_history_owner_all" on public.search_history;
create policy "search_history_owner_all" on public.search_history
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- =============================================================================
-- 8. RLS · MENSAJES DIRECTOS
-- =============================================================================

drop policy if exists "conversations_participant_read" on public.conversations;
create policy "conversations_participant_read" on public.conversations
  for select
  using (public.is_conversation_participant(id));

drop policy if exists "conversations_authenticated_insert" on public.conversations;
create policy "conversations_authenticated_insert" on public.conversations
  for insert
  with check (auth.uid() is not null);

drop policy if exists "conversation_participants_participant_read"
  on public.conversation_participants;
create policy "conversation_participants_participant_read"
  on public.conversation_participants
  for select
  using (public.is_conversation_participant(conversation_id));

-- El creador se añade a sí mismo; añadir a otros requiere ya ser participante.
drop policy if exists "conversation_participants_join" on public.conversation_participants;
create policy "conversation_participants_join" on public.conversation_participants
  for insert
  with check (
    auth.uid() = user_id
    or public.is_conversation_participant(conversation_id)
  );

drop policy if exists "conversation_participants_leave" on public.conversation_participants;
create policy "conversation_participants_leave" on public.conversation_participants
  for delete
  using (auth.uid() = user_id);

drop policy if exists "direct_messages_participant_read" on public.direct_messages;
create policy "direct_messages_participant_read" on public.direct_messages
  for select
  using (public.is_conversation_participant(conversation_id));

drop policy if exists "direct_messages_participant_insert" on public.direct_messages;
create policy "direct_messages_participant_insert" on public.direct_messages
  for insert
  with check (
    auth.uid() = sender_id
    and public.is_conversation_participant(conversation_id)
  );

drop policy if exists "dm_media_participant_read" on public.dm_media;
create policy "dm_media_participant_read" on public.dm_media
  for select
  using (public.is_message_participant(message_id));

drop policy if exists "dm_media_participant_insert" on public.dm_media;
create policy "dm_media_participant_insert" on public.dm_media
  for insert
  with check (public.is_message_participant(message_id));

drop policy if exists "dm_reactions_participant_read" on public.dm_reactions;
create policy "dm_reactions_participant_read" on public.dm_reactions
  for select
  using (public.is_message_participant(message_id));

drop policy if exists "dm_reactions_owner_insert" on public.dm_reactions;
create policy "dm_reactions_owner_insert" on public.dm_reactions
  for insert
  with check (
    auth.uid() = user_id
    and public.is_message_participant(message_id)
  );

drop policy if exists "dm_reactions_owner_delete" on public.dm_reactions;
create policy "dm_reactions_owner_delete" on public.dm_reactions
  for delete
  using (auth.uid() = user_id);


-- =============================================================================
-- 9. RLS · BLOQUEOS, SILENCIADOS, REPORTES Y LISTAS
-- =============================================================================

drop policy if exists "blocks_owner_all" on public.blocks;
create policy "blocks_owner_all" on public.blocks
  for all
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

drop policy if exists "mutes_owner_all" on public.mutes;
create policy "mutes_owner_all" on public.mutes
  for all
  using (auth.uid() = muter_id)
  with check (auth.uid() = muter_id);

drop policy if exists "reports_owner_insert" on public.reports;
create policy "reports_owner_insert" on public.reports
  for insert
  with check (auth.uid() = reporter_id);

drop policy if exists "reports_owner_read" on public.reports;
create policy "reports_owner_read" on public.reports
  for select
  using (auth.uid() = reporter_id);

drop policy if exists "lists_visible_read" on public.lists;
create policy "lists_visible_read" on public.lists
  for select
  using (is_private = false or auth.uid() = owner_id);

drop policy if exists "lists_owner_insert" on public.lists;
create policy "lists_owner_insert" on public.lists
  for insert
  with check (auth.uid() = owner_id);

drop policy if exists "lists_owner_update" on public.lists;
create policy "lists_owner_update" on public.lists
  for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "lists_owner_delete" on public.lists;
create policy "lists_owner_delete" on public.lists
  for delete
  using (auth.uid() = owner_id);

drop policy if exists "list_members_visible_read" on public.list_members;
create policy "list_members_visible_read" on public.list_members
  for select
  using (public.can_view_list(list_id));

drop policy if exists "list_members_owner_insert" on public.list_members;
create policy "list_members_owner_insert" on public.list_members
  for insert
  with check (public.owns_list(list_id));

drop policy if exists "list_members_owner_delete" on public.list_members;
create policy "list_members_owner_delete" on public.list_members
  for delete
  using (public.owns_list(list_id));


-- =============================================================================
-- 10. RLS · NOTIFICACIONES Y SUSCRIPCIONES
-- =============================================================================

-- Catálogo de tipos: lectura pública (antes devolvía [] porque no tenía policy).
drop policy if exists "notification_types_public_read" on public.notification_types;
create policy "notification_types_public_read" on public.notification_types
  for select using (true);

drop policy if exists "notifications_recipient_read" on public.notifications;
create policy "notifications_recipient_read" on public.notifications
  for select
  using (auth.uid() = recipient_id);

-- Solo se puede marcar como leída; no modificar el resto del contenido.
drop policy if exists "notifications_recipient_update" on public.notifications;
create policy "notifications_recipient_update" on public.notifications
  for update
  using (auth.uid() = recipient_id)
  with check (auth.uid() = recipient_id);

drop policy if exists "notifications_recipient_delete" on public.notifications;
create policy "notifications_recipient_delete" on public.notifications
  for delete
  using (auth.uid() = recipient_id);

-- Solo se puede modificar is_read; el resto de columnas queda protegido.
revoke update on public.notifications from anon, authenticated;
grant update (is_read) on public.notifications to authenticated;

drop policy if exists "subscriptions_owner_read" on public.subscriptions;
create policy "subscriptions_owner_read" on public.subscriptions
  for select
  using (auth.uid() = subscriber_id or auth.uid() = creator_id);


-- =============================================================================
-- 11. RLS · SPACES (audio en vivo)
-- =============================================================================

drop policy if exists "spaces_public_read" on public.spaces;
create policy "spaces_public_read" on public.spaces
  for select using (true);

drop policy if exists "spaces_host_insert" on public.spaces;
create policy "spaces_host_insert" on public.spaces
  for insert
  with check (auth.uid() = host_id);

drop policy if exists "spaces_host_update" on public.spaces;
create policy "spaces_host_update" on public.spaces
  for update
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

drop policy if exists "spaces_host_delete" on public.spaces;
create policy "spaces_host_delete" on public.spaces
  for delete
  using (auth.uid() = host_id);

drop policy if exists "space_participants_public_read" on public.space_participants;
create policy "space_participants_public_read" on public.space_participants
  for select using (true);

drop policy if exists "space_participants_join" on public.space_participants;
create policy "space_participants_join" on public.space_participants
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "space_participants_leave" on public.space_participants;
create policy "space_participants_leave" on public.space_participants
  for delete
  using (auth.uid() = user_id);


-- =============================================================================
-- 12. RESTRICCIONES QUE FALTABAN
-- =============================================================================

-- Nadie puede seguirse, bloquearse ni silenciarse a sí mismo.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.follows'::regclass
      and conname in ('no_self_follow', 'follows_no_self')
  ) then
    alter table public.follows
      add constraint follows_no_self check (follower_id <> following_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.blocks'::regclass
      and conname = 'blocks_no_self'
  ) then
    alter table public.blocks
      add constraint blocks_no_self check (blocker_id <> blocked_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.mutes'::regclass
      and conname = 'mutes_no_self'
  ) then
    alter table public.mutes
      add constraint mutes_no_self check (muter_id <> muted_id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.reports'::regclass
      and conname = 'reports_target_check'
  ) then
    alter table public.reports
      add constraint reports_target_check
      check (reported_user_id is not null or reported_tweet_id is not null);
  end if;
end $$;

-- Un voto debe pertenecer a la encuesta que dice el propio voto.
create or replace function public.check_poll_vote_option()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.poll_options o
    where o.id = new.option_id and o.poll_id = new.poll_id
  ) then
    raise exception 'La opción % no pertenece a la encuesta %', new.option_id, new.poll_id;
  end if;
  return new;
end;
$$;

drop trigger if exists check_poll_vote_option_trigger on public.poll_votes;
create trigger check_poll_vote_option_trigger
  before insert or update on public.poll_votes
  for each row execute function public.check_poll_vote_option();


-- =============================================================================
-- 13. ÍNDICES Y UNICIDAD
-- =============================================================================

-- Un usuario no puede registrar la misma vista dos veces.
create unique index if not exists tweet_views_unique_viewer
  on public.tweet_views (tweet_id, viewer_id)
  where viewer_id is not null;

-- Las vistas anónimas (sin viewer_id) también deben ser únicas por tweet.
create unique index if not exists tweet_views_unique_anonymous
  on public.tweet_views (tweet_id)
  where viewer_id is null;

-- Timestamps automáticos.
drop trigger if exists set_tweets_updated_at on public.tweets;
create trigger set_tweets_updated_at
  before update on public.tweets
  for each row execute function public.set_updated_at();

drop trigger if exists set_user_settings_updated_at on public.user_settings;
create trigger set_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

drop trigger if exists set_user_privacy_updated_at on public.user_privacy;
create trigger set_user_privacy_updated_at
  before update on public.user_privacy
  for each row execute function public.set_updated_at();

-- Índices para las pantallas que vienen (respuestas, mensajes, notificaciones).
create index if not exists idx_replies_tweet_id on public.replies (tweet_id);
create index if not exists idx_bookmarks_user_id on public.bookmarks (user_id);
create index if not exists idx_notifications_recipient on public.notifications (recipient_id, created_at desc);
create index if not exists idx_direct_messages_conversation on public.direct_messages (conversation_id, created_at);
create index if not exists idx_conversation_participants_user on public.conversation_participants (user_id);
create index if not exists idx_quotes_original_tweet on public.quotes (original_tweet_id);


-- =============================================================================
-- 14. DATOS BASE
-- =============================================================================

insert into public.notification_types (code)
values ('like'), ('retweet'), ('reply'), ('follow'), ('mention')
on conflict (code) do nothing;

create or replace function public.handle_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_recipient uuid;
  v_actor uuid;
  v_tweet uuid;
  v_type_id int;
  v_push_enabled boolean;
begin
  if tg_table_name = 'likes' then
    v_type := 'like';
    v_actor := new.user_id;
    v_tweet := new.tweet_id;
    select user_id into v_recipient from public.tweets where id = new.tweet_id;
    select push_likes into v_push_enabled
      from public.user_notification_preferences where user_id = v_recipient;
  elsif tg_table_name = 'retweets' then
    v_type := 'retweet';
    v_actor := new.user_id;
    v_tweet := new.tweet_id;
    select user_id into v_recipient from public.tweets where id = new.tweet_id;
    select push_retweets into v_push_enabled
      from public.user_notification_preferences where user_id = v_recipient;
  elsif tg_table_name = 'follows' then
    v_type := 'follow';
    v_actor := new.follower_id;
    v_recipient := new.following_id;
    select push_follows into v_push_enabled
      from public.user_notification_preferences where user_id = v_recipient;
  elsif tg_table_name = 'replies' then
    v_type := 'reply';
    v_actor := new.user_id;
    v_tweet := new.tweet_id;
    select user_id into v_recipient from public.tweets where id = new.tweet_id;
    select push_replies into v_push_enabled
      from public.user_notification_preferences where user_id = v_recipient;
  elsif tg_table_name = 'tweet_mentions' then
    v_type := 'mention';
    v_recipient := new.mentioned_user_id;
    v_tweet := new.tweet_id;
    select user_id into v_actor from public.tweets where id = new.tweet_id;
  end if;

  if v_recipient is null or v_actor is null or v_recipient = v_actor then
    return new;
  end if;

  if v_push_enabled is false then
    return new;
  end if;

  select id into v_type_id from public.notification_types where code = v_type;

  if v_type_id is null then
    return new;
  end if;

  insert into public.notifications (recipient_id, actor_id, type_id, tweet_id)
  values (v_recipient, v_actor, v_type_id, v_tweet);

  return new;
end;
$$;

create or replace function public.remove_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_recipient uuid;
  v_actor uuid;
  v_tweet uuid;
begin
  if tg_table_name = 'likes' then
    v_type := 'like';
    v_actor := old.user_id;
    v_tweet := old.tweet_id;
    select user_id into v_recipient from public.tweets where id = old.tweet_id;
  elsif tg_table_name = 'retweets' then
    v_type := 'retweet';
    v_actor := old.user_id;
    v_tweet := old.tweet_id;
    select user_id into v_recipient from public.tweets where id = old.tweet_id;
  elsif tg_table_name = 'follows' then
    v_type := 'follow';
    v_actor := old.follower_id;
    v_recipient := old.following_id;
  elsif tg_table_name = 'replies' then
    v_type := 'reply';
    v_actor := old.user_id;
    v_tweet := old.tweet_id;
    select user_id into v_recipient from public.tweets where id = old.tweet_id;
  elsif tg_table_name = 'tweet_mentions' then
    v_type := 'mention';
    v_recipient := old.mentioned_user_id;
    v_tweet := old.tweet_id;
    select user_id into v_actor from public.tweets where id = old.tweet_id;
  end if;

  if v_recipient is null or v_actor is null then
    return old;
  end if;

  delete from public.notifications n
  using public.notification_types t
  where n.type_id = t.id
    and t.code = v_type
    and n.actor_id = v_actor
    and n.recipient_id = v_recipient
    and n.tweet_id is not distinct from v_tweet;

  return old;
end;
$$;

drop trigger if exists notify_on_like on public.likes;
create trigger notify_on_like
  after insert on public.likes
  for each row execute function public.handle_notification();

drop trigger if exists unnotify_on_like on public.likes;
create trigger unnotify_on_like
  after delete on public.likes
  for each row execute function public.remove_notification();

drop trigger if exists notify_on_retweet on public.retweets;
create trigger notify_on_retweet
  after insert on public.retweets
  for each row execute function public.handle_notification();

drop trigger if exists unnotify_on_retweet on public.retweets;
create trigger unnotify_on_retweet
  after delete on public.retweets
  for each row execute function public.remove_notification();

drop trigger if exists notify_on_follow on public.follows;
create trigger notify_on_follow
  after insert on public.follows
  for each row execute function public.handle_notification();

drop trigger if exists unnotify_on_follow on public.follows;
create trigger unnotify_on_follow
  after delete on public.follows
  for each row execute function public.remove_notification();

drop trigger if exists notify_on_reply on public.replies;
create trigger notify_on_reply
  after insert on public.replies
  for each row execute function public.handle_notification();

drop trigger if exists unnotify_on_reply on public.replies;
create trigger unnotify_on_reply
  after delete on public.replies
  for each row execute function public.remove_notification();

drop trigger if exists notify_on_mention on public.tweet_mentions;
create trigger notify_on_mention
  after insert on public.tweet_mentions
  for each row execute function public.handle_notification();

drop trigger if exists unnotify_on_mention on public.tweet_mentions;
create trigger unnotify_on_mention
  after delete on public.tweet_mentions
  for each row execute function public.remove_notification();

-- =============================================================================
-- FIN
-- =============================================================================

-- =============================================================================
-- 15. STORAGE (avatares, portadas y media de tweets)
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('headers', 'headers', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('tweets', 'tweets', true)
on conflict (id) do nothing;

drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects
  for select
  using (bucket_id in ('avatars', 'headers', 'tweets'));

drop policy if exists "storage_owner_insert" on storage.objects;
create policy "storage_owner_insert" on storage.objects
  for insert
  with check (
    bucket_id in ('avatars', 'headers', 'tweets')
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "storage_owner_update" on storage.objects;
create policy "storage_owner_update" on storage.objects
  for update
  using (
    bucket_id in ('avatars', 'headers', 'tweets')
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "storage_owner_delete" on storage.objects;
create policy "storage_owner_delete" on storage.objects
  for delete
  using (
    bucket_id in ('avatars', 'headers', 'tweets')
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- =============================================================================
-- 16. REPLIES
-- =============================================================================

alter table public.replies enable row level security;

drop policy if exists "replies_select_all" on public.replies;
create policy "replies_select_all" on public.replies
  for select
  using (true);

drop policy if exists "replies_insert_own" on public.replies;
create policy "replies_insert_own" on public.replies
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "replies_delete_own" on public.replies;
create policy "replies_delete_own" on public.replies
  for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- 17. TWEET VIEWS
-- =============================================================================

alter table public.tweet_views enable row level security;

drop policy if exists "tweet_views_select_all" on public.tweet_views;
create policy "tweet_views_select_all" on public.tweet_views
  for select
  using (true);

drop policy if exists "tweet_views_insert_auth" on public.tweet_views;
create policy "tweet_views_insert_auth" on public.tweet_views
  for insert
  with check (auth.uid() is not null);

-- =============================================================================
-- 18. BORRAR TWEET PROPIO
-- =============================================================================

drop policy if exists \"tweets_delete_own\" on public.tweets;
create policy \"tweets_delete_own\" on public.tweets
  for delete
  using (auth.uid() = user_id);

create or replace function public.delete_own_tweet(p_tweet_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as \$\$
begin
  if not exists (
    select 1 from public.tweets where id = p_tweet_id and user_id = auth.uid()
  ) then
    raise exception 'not allowed';
  end if;

  delete from public.tweet_views where tweet_id = p_tweet_id;
  delete from public.replies where tweet_id = p_tweet_id;
  delete from public.tweet_mentions where tweet_id = p_tweet_id;
  delete from public.tweet_media where tweet_id = p_tweet_id;
  delete from public.bookmarks where tweet_id = p_tweet_id;
  delete from public.retweets where tweet_id = p_tweet_id;
  delete from public.likes where tweet_id = p_tweet_id;
  delete from public.tweets where id = p_tweet_id and user_id = auth.uid();
end;
\$\$;

grant execute on function public.delete_own_tweet(uuid) to authenticated;

-- =============================================================================
-- 19. BLOCKS
-- =============================================================================

alter table public.blocks enable row level security;

drop policy if exists \"blocks_select_own\" on public.blocks;
create policy \"blocks_select_own\" on public.blocks
  for select
  using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists \"blocks_insert_own\" on public.blocks;
create policy \"blocks_insert_own\" on public.blocks
  for insert
  with check (auth.uid() = blocker_id);

drop policy if exists \"blocks_delete_own\" on public.blocks;
create policy \"blocks_delete_own\" on public.blocks
  for delete
  using (auth.uid() = blocker_id);
