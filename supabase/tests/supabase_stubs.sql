-- Minimal Supabase-compatible objects for disposable PostgreSQL CI only.
-- This file is NOT for production. It creates no real Auth, Storage, or Realtime services.
create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false
);
create table storage.objects (
  id bigint generated always as identity primary key,
  bucket_id text not null,
  name text not null
);
create function storage.foldername(object_name text)
returns text[]
language sql immutable
as $$
  select (string_to_array(object_name, '/'))[1:greatest(array_length(string_to_array(object_name, '/'), 1)-1, 0)]
$$;

create schema realtime;
create table realtime.messages (
  id bigint generated always as identity primary key,
  extension text not null default 'broadcast',
  topic text not null
);
create function realtime.topic()
returns text
language sql stable
as $$
  select current_setting('request.jwt.claim.topic', true)
$$;

create publication supabase_realtime;
