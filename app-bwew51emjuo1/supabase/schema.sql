-- ============================================================
-- SECTION: SCHEMA
-- ============================================================

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS "public";


--
-- Name: SCHEMA "public"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA "public" IS 'standard public schema';


--
-- Name: pg_cron; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "public";


--
-- Name: EXTENSION "pg_cron"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "pg_cron" IS 'Job scheduler for PostgreSQL';


--
-- Name: pg_graphql; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";


--
-- Name: EXTENSION "pg_graphql"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "pg_graphql" IS 'pg_graphql: GraphQL support';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";


--
-- Name: EXTENSION "pgcrypto"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "pgcrypto" IS 'cryptographic functions';


--
-- Name: supabase_vault; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";


--
-- Name: EXTENSION "supabase_vault"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "supabase_vault" IS 'Supabase Vault Extension';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: process_scheduled_homework(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."process_scheduled_homework"() RETURNS "void"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  UPDATE homework
  SET published = true, updated_at = now()
  WHERE published = false
    AND scheduled_at IS NOT NULL
    AND scheduled_at <= now();
END;
$$;


--
-- Name: refresh_classroom_online_status(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."refresh_classroom_online_status"() RETURNS "void"
    LANGUAGE "sql"
    AS $$
  update classrooms
  set is_online = false
  where is_online = true
    and (last_heartbeat is null or last_heartbeat < now() - interval '90 seconds');
$$;


SET default_tablespace = '';

SET default_table_access_method = "heap";

--
-- Name: announcements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."announcements" (
    "id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "content" "text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "published_at" timestamp with time zone,
    "created_by" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: classroom_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."classroom_groups" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "classroom_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "created_by" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: classroom_teachers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."classroom_teachers" (
    "id" "text" NOT NULL,
    "classroom_id" "text" NOT NULL,
    "teacher_id" "text" NOT NULL,
    "subject" "text" DEFAULT ''::"text" NOT NULL,
    "bound_by" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: classrooms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."classrooms" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "device_token" "text" NOT NULL,
    "is_online" boolean DEFAULT false NOT NULL,
    "last_heartbeat" timestamp with time zone,
    "client_version" "text" DEFAULT '1.0.0'::"text" NOT NULL,
    "created_by" "text" NOT NULL,
    "group_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "school" "text" DEFAULT ''::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "grade" "text" DEFAULT ''::"text" NOT NULL
);


--
-- Name: client_download; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."client_download" (
    "id" integer DEFAULT 1 NOT NULL,
    "download_url" "text" DEFAULT ''::"text" NOT NULL,
    "file_name" "text" DEFAULT 'electron-client.zip'::"text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "version" "text" DEFAULT ''::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: delete_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."delete_audit_logs" (
    "id" "text" NOT NULL,
    "operator_id" "text" NOT NULL,
    "operator_name" "text" NOT NULL,
    "deleted_count" integer DEFAULT 0 NOT NULL,
    "message_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "scope" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: homework; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."homework" (
    "id" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "content" "text" NOT NULL,
    "classroom_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "classroom_names" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "teacher_id" "text" NOT NULL,
    "teacher_name" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deadline" timestamp with time zone,
    "publish_mode" "text" DEFAULT 'immediate'::"text" NOT NULL,
    "scheduled_at" timestamp with time zone,
    "published" boolean DEFAULT true NOT NULL
);


--
-- Name: inbox_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."inbox_messages" (
    "id" "text" NOT NULL,
    "sender_id" "text" NOT NULL,
    "sender_name" "text" NOT NULL,
    "receiver_id" "text" NOT NULL,
    "receiver_name" "text" NOT NULL,
    "title" "text" DEFAULT ''::"text" NOT NULL,
    "content" "text" NOT NULL,
    "is_read" boolean DEFAULT false NOT NULL,
    "parent_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: message_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."message_groups" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "created_by" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: message_templates; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."message_templates" (
    "id" "text" NOT NULL,
    "title" "text" NOT NULL,
    "content" "text" NOT NULL,
    "priority" "text" DEFAULT 'normal'::"text" NOT NULL,
    "created_by" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "text" NOT NULL,
    "sender_id" "text" NOT NULL,
    "sender_name" "text" NOT NULL,
    "classroom_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "classroom_names" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "content" "text" NOT NULL,
    "type" "text" DEFAULT 'text'::"text" NOT NULL,
    "priority" "text" DEFAULT 'normal'::"text" NOT NULL,
    "status" "text" DEFAULT 'sent'::"text" NOT NULL,
    "scheduled_at" timestamp with time zone,
    "sent_at" timestamp with time zone,
    "read_by" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "group_id" "text",
    "media_url" "text",
    "encrypted" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tts_enabled" boolean DEFAULT true NOT NULL,
    "deleted_at" timestamp with time zone,
    "deleted_by" "text"
);


--
-- Name: operation_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."operation_logs" (
    "id" "text" NOT NULL,
    "user_id" "text" NOT NULL,
    "username" "text" NOT NULL,
    "action" "text" NOT NULL,
    "detail" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: remote_commands; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."remote_commands" (
    "id" "text" NOT NULL,
    "classroom_id" "text" NOT NULL,
    "command" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_by" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: schedule; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."schedule" (
    "id" "text" NOT NULL,
    "classroom_id" "text" NOT NULL,
    "period" "text" NOT NULL,
    "subject" "text" NOT NULL,
    "teacher_name" "text" DEFAULT ''::"text" NOT NULL,
    "time_slot" "text" DEFAULT ''::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "week_type" "text" DEFAULT 'all'::"text" NOT NULL,
    "weekday" integer DEFAULT 1 NOT NULL,
    "room" "text" DEFAULT ''::"text" NOT NULL
);


--
-- Name: schedule_adjustments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."schedule_adjustments" (
    "id" "text" NOT NULL,
    "classroom_id" "text" NOT NULL,
    "weekday" integer NOT NULL,
    "period" "text" NOT NULL,
    "type" "text" NOT NULL,
    "subject" "text" DEFAULT ''::"text" NOT NULL,
    "original_teacher" "text" DEFAULT ''::"text" NOT NULL,
    "original_room" "text" DEFAULT ''::"text" NOT NULL,
    "new_teacher" "text" DEFAULT ''::"text" NOT NULL,
    "new_room" "text" DEFAULT ''::"text" NOT NULL,
    "new_time" "text" DEFAULT ''::"text" NOT NULL,
    "reason" "text" DEFAULT ''::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_by" "text" DEFAULT ''::"text" NOT NULL,
    "created_by_name" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: system_config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."system_config" (
    "id" integer DEFAULT 1 NOT NULL,
    "encryption_enabled" boolean DEFAULT false NOT NULL,
    "message_retention_days" integer DEFAULT 90 NOT NULL,
    "heartbeat_interval_seconds" integer DEFAULT 30 NOT NULL,
    "audit_mode_enabled" boolean DEFAULT false NOT NULL,
    "rate_limit_per_minute" integer DEFAULT 10 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "auto_clean_enabled" boolean DEFAULT false NOT NULL,
    "donation_qrcode_url" "text" DEFAULT ''::"text" NOT NULL,
    "donation_description" "text" DEFAULT ''::"text" NOT NULL,
    "donation_visible" boolean DEFAULT true NOT NULL,
    "current_week" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "single_row" CHECK (("id" = 1))
);


--
-- Name: user_group_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."user_group_members" (
    "group_id" "text" NOT NULL,
    "user_id" "text" NOT NULL
);


--
-- Name: user_groups; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."user_groups" (
    "id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text" DEFAULT ''::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "text" DEFAULT ''::"text" NOT NULL
);


--
-- Name: user_terms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."user_terms" (
    "id" integer DEFAULT 1 NOT NULL,
    "content" "text" DEFAULT ''::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "text" DEFAULT ''::"text" NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "text" NOT NULL,
    "username" "text" NOT NULL,
    "password_hash" "text" NOT NULL,
    "display_name" "text" NOT NULL,
    "role" "text" DEFAULT 'teacher'::"text" NOT NULL,
    "permissions" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "classroom_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "school" "text" DEFAULT ''::"text" NOT NULL,
    "notes" "text" DEFAULT ''::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "disable_reason" "text" DEFAULT ''::"text" NOT NULL,
    "last_login_at" timestamp with time zone,
    "managed_grade" "text" DEFAULT ''::"text" NOT NULL,
    "subject" "text" DEFAULT ''::"text" NOT NULL,
    "grade" "text" DEFAULT ''::"text" NOT NULL
);


--
-- Name: announcements announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'announcements_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'announcements'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."announcements"
    ADD CONSTRAINT "announcements_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_groups classroom_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classroom_groups_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classroom_groups"
    ADD CONSTRAINT "classroom_groups_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers classroom_teachers_classroom_id_teacher_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classroom_teachers_classroom_id_teacher_id_key'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classroom_teachers"
    ADD CONSTRAINT "classroom_teachers_classroom_id_teacher_id_key" UNIQUE ("classroom_id", "teacher_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers classroom_teachers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classroom_teachers_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classroom_teachers"
    ADD CONSTRAINT "classroom_teachers_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classrooms classrooms_device_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classrooms_device_token_key'
      AND n.nspname = 'public'
      AND c.relname = 'classrooms'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classrooms"
    ADD CONSTRAINT "classrooms_device_token_key" UNIQUE ("device_token");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classrooms classrooms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classrooms_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'classrooms'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classrooms"
    ADD CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: client_download client_download_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'client_download_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'client_download'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."client_download"
    ADD CONSTRAINT "client_download_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: delete_audit_logs delete_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'delete_audit_logs_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'delete_audit_logs'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."delete_audit_logs"
    ADD CONSTRAINT "delete_audit_logs_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework homework_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'homework_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."homework"
    ADD CONSTRAINT "homework_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages inbox_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'inbox_messages_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."inbox_messages"
    ADD CONSTRAINT "inbox_messages_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: message_groups message_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'message_groups_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'message_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."message_groups"
    ADD CONSTRAINT "message_groups_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: message_templates message_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'message_templates_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'message_templates'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."message_templates"
    ADD CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'messages_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'messages'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: operation_logs operation_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'operation_logs_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'operation_logs'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."operation_logs"
    ADD CONSTRAINT "operation_logs_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: remote_commands remote_commands_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'remote_commands_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'remote_commands'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."remote_commands"
    ADD CONSTRAINT "remote_commands_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments schedule_adjustments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'schedule_adjustments_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."schedule_adjustments"
    ADD CONSTRAINT "schedule_adjustments_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule schedule_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'schedule_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."schedule"
    ADD CONSTRAINT "schedule_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: system_config system_config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'system_config_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'system_config'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."system_config"
    ADD CONSTRAINT "system_config_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_group_members user_group_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_group_members_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_group_members'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_group_members"
    ADD CONSTRAINT "user_group_members_pkey" PRIMARY KEY ("group_id", "user_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_groups user_groups_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_groups_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_groups"
    ADD CONSTRAINT "user_groups_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_terms user_terms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_terms_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_terms'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_terms"
    ADD CONSTRAINT "user_terms_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'users_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'users'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'users_username_key'
      AND n.nspname = 'public'
      AND c.relname = 'users'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_username_key" UNIQUE ("username");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: idx_classroom_teachers_classroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_classroom_teachers_classroom" ON "public"."classroom_teachers" USING "btree" ("classroom_id");


--
-- Name: idx_classroom_teachers_teacher; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_classroom_teachers_teacher" ON "public"."classroom_teachers" USING "btree" ("teacher_id");


--
-- Name: idx_homework_classroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_homework_classroom" ON "public"."homework" USING "gin" ("classroom_ids");


--
-- Name: idx_homework_published; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_homework_published" ON "public"."homework" USING "btree" ("published", "scheduled_at");


--
-- Name: idx_homework_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_homework_status" ON "public"."homework" USING "btree" ("status");


--
-- Name: idx_schedule_classroom; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_schedule_classroom" ON "public"."schedule" USING "btree" ("classroom_id");


--
-- Name: classroom_teachers classroom_teachers_classroom_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classroom_teachers_classroom_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classroom_teachers"
    ADD CONSTRAINT "classroom_teachers_classroom_id_fkey" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers classroom_teachers_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'classroom_teachers_teacher_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."classroom_teachers"
    ADD CONSTRAINT "classroom_teachers_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages inbox_messages_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'inbox_messages_parent_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."inbox_messages"
    ADD CONSTRAINT "inbox_messages_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."inbox_messages"("id") ON DELETE SET NULL;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_group_members user_group_members_group_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_group_members_group_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_group_members'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_group_members"
    ADD CONSTRAINT "user_group_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "public"."user_groups"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: client_download allow all client_download; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow all client_download'
      AND n.nspname = 'public'
      AND c.relname = 'client_download'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow all client_download" ON "public"."client_download" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: announcements allow_all_announcements; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_announcements'
      AND n.nspname = 'public'
      AND c.relname = 'announcements'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_announcements" ON "public"."announcements" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_groups allow_all_classroom_groups; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_classroom_groups'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_classroom_groups" ON "public"."classroom_groups" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classrooms allow_all_classrooms; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_classrooms'
      AND n.nspname = 'public'
      AND c.relname = 'classrooms'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_classrooms" ON "public"."classrooms" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: delete_audit_logs allow_all_delete_audit_logs; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_delete_audit_logs'
      AND n.nspname = 'public'
      AND c.relname = 'delete_audit_logs'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_delete_audit_logs" ON "public"."delete_audit_logs" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: message_groups allow_all_message_groups; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_message_groups'
      AND n.nspname = 'public'
      AND c.relname = 'message_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_message_groups" ON "public"."message_groups" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: message_templates allow_all_message_templates; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_message_templates'
      AND n.nspname = 'public'
      AND c.relname = 'message_templates'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_message_templates" ON "public"."message_templates" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: messages allow_all_messages; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_messages'
      AND n.nspname = 'public'
      AND c.relname = 'messages'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_messages" ON "public"."messages" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: operation_logs allow_all_operation_logs; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_operation_logs'
      AND n.nspname = 'public'
      AND c.relname = 'operation_logs'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_operation_logs" ON "public"."operation_logs" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: remote_commands allow_all_remote_commands; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_remote_commands'
      AND n.nspname = 'public'
      AND c.relname = 'remote_commands'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_remote_commands" ON "public"."remote_commands" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: system_config allow_all_system_config; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_system_config'
      AND n.nspname = 'public'
      AND c.relname = 'system_config'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_system_config" ON "public"."system_config" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: users allow_all_users; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'allow_all_users'
      AND n.nspname = 'public'
      AND c.relname = 'users'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "allow_all_users" ON "public"."users" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: announcements; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."announcements" ENABLE ROW LEVEL SECURITY;

--
-- Name: client_download anyone can read client_download; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'anyone can read client_download'
      AND n.nspname = 'public'
      AND c.relname = 'client_download'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "anyone can read client_download" ON "public"."client_download" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."classroom_groups" ENABLE ROW LEVEL SECURITY;

--
-- Name: classroom_teachers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."classroom_teachers" ENABLE ROW LEVEL SECURITY;

--
-- Name: classrooms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."classrooms" ENABLE ROW LEVEL SECURITY;

--
-- Name: client_download; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."client_download" ENABLE ROW LEVEL SECURITY;

--
-- Name: classroom_teachers ct_anon_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_anon_delete'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_anon_delete" ON "public"."classroom_teachers" FOR DELETE TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_anon_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_anon_insert'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_anon_insert" ON "public"."classroom_teachers" FOR INSERT TO "anon" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_anon_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_anon_select'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_anon_select" ON "public"."classroom_teachers" FOR SELECT TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_anon_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_anon_update'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_anon_update" ON "public"."classroom_teachers" FOR UPDATE TO "anon" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_auth_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_auth_delete'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_auth_delete" ON "public"."classroom_teachers" FOR DELETE TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_auth_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_auth_insert'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_auth_insert" ON "public"."classroom_teachers" FOR INSERT TO "authenticated" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_auth_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_auth_select'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_auth_select" ON "public"."classroom_teachers" FOR SELECT TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: classroom_teachers ct_auth_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'ct_auth_update'
      AND n.nspname = 'public'
      AND c.relname = 'classroom_teachers'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "ct_auth_update" ON "public"."classroom_teachers" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: delete_audit_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."delete_audit_logs" ENABLE ROW LEVEL SECURITY;

--
-- Name: homework; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."homework" ENABLE ROW LEVEL SECURITY;

--
-- Name: homework hw_anon_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_anon_delete'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_anon_delete" ON "public"."homework" FOR DELETE TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_anon_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_anon_insert'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_anon_insert" ON "public"."homework" FOR INSERT TO "anon" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_anon_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_anon_select'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_anon_select" ON "public"."homework" FOR SELECT TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_anon_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_anon_update'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_anon_update" ON "public"."homework" FOR UPDATE TO "anon" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_auth_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_auth_delete'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_auth_delete" ON "public"."homework" FOR DELETE TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_auth_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_auth_insert'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_auth_insert" ON "public"."homework" FOR INSERT TO "authenticated" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_auth_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_auth_select'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_auth_select" ON "public"."homework" FOR SELECT TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: homework hw_auth_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'hw_auth_update'
      AND n.nspname = 'public'
      AND c.relname = 'homework'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "hw_auth_update" ON "public"."homework" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages inbox_delete_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'inbox_delete_all'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "inbox_delete_all" ON "public"."inbox_messages" FOR DELETE USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages inbox_insert_auth; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'inbox_insert_auth'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "inbox_insert_auth" ON "public"."inbox_messages" FOR INSERT WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."inbox_messages" ENABLE ROW LEVEL SECURITY;

--
-- Name: inbox_messages inbox_select_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'inbox_select_all'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "inbox_select_all" ON "public"."inbox_messages" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: inbox_messages inbox_update_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'inbox_update_all'
      AND n.nspname = 'public'
      AND c.relname = 'inbox_messages'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "inbox_update_all" ON "public"."inbox_messages" FOR UPDATE USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: message_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."message_groups" ENABLE ROW LEVEL SECURITY;

--
-- Name: message_templates; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."message_templates" ENABLE ROW LEVEL SECURITY;

--
-- Name: messages; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;

--
-- Name: operation_logs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."operation_logs" ENABLE ROW LEVEL SECURITY;

--
-- Name: remote_commands; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."remote_commands" ENABLE ROW LEVEL SECURITY;

--
-- Name: schedule_adjustments sa_anon_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_anon_delete'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_anon_delete" ON "public"."schedule_adjustments" FOR DELETE TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_anon_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_anon_insert'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_anon_insert" ON "public"."schedule_adjustments" FOR INSERT TO "anon" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_anon_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_anon_select'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_anon_select" ON "public"."schedule_adjustments" FOR SELECT TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_anon_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_anon_update'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_anon_update" ON "public"."schedule_adjustments" FOR UPDATE TO "anon" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_auth_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_auth_delete'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_auth_delete" ON "public"."schedule_adjustments" FOR DELETE TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_auth_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_auth_insert'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_auth_insert" ON "public"."schedule_adjustments" FOR INSERT TO "authenticated" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_auth_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_auth_select'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_auth_select" ON "public"."schedule_adjustments" FOR SELECT TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule_adjustments sa_auth_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sa_auth_update'
      AND n.nspname = 'public'
      AND c.relname = 'schedule_adjustments'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sa_auth_update" ON "public"."schedule_adjustments" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_anon_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_anon_delete'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_anon_delete" ON "public"."schedule" FOR DELETE TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_anon_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_anon_insert'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_anon_insert" ON "public"."schedule" FOR INSERT TO "anon" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_anon_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_anon_select'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_anon_select" ON "public"."schedule" FOR SELECT TO "anon" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_anon_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_anon_update'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_anon_update" ON "public"."schedule" FOR UPDATE TO "anon" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_auth_delete; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_auth_delete'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_auth_delete" ON "public"."schedule" FOR DELETE TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_auth_insert; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_auth_insert'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_auth_insert" ON "public"."schedule" FOR INSERT TO "authenticated" WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_auth_select; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_auth_select'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_auth_select" ON "public"."schedule" FOR SELECT TO "authenticated" USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule sc_auth_update; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'sc_auth_update'
      AND n.nspname = 'public'
      AND c.relname = 'schedule'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "sc_auth_update" ON "public"."schedule" FOR UPDATE TO "authenticated" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: schedule; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."schedule" ENABLE ROW LEVEL SECURITY;

--
-- Name: schedule_adjustments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."schedule_adjustments" ENABLE ROW LEVEL SECURITY;

--
-- Name: system_config; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."system_config" ENABLE ROW LEVEL SECURITY;

--
-- Name: user_terms terms_insert_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'terms_insert_all'
      AND n.nspname = 'public'
      AND c.relname = 'user_terms'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "terms_insert_all" ON "public"."user_terms" FOR INSERT WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_terms terms_select_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'terms_select_all'
      AND n.nspname = 'public'
      AND c.relname = 'user_terms'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "terms_select_all" ON "public"."user_terms" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_terms terms_update_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'terms_update_all'
      AND n.nspname = 'public'
      AND c.relname = 'user_terms'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "terms_update_all" ON "public"."user_terms" FOR UPDATE USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_group_members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."user_group_members" ENABLE ROW LEVEL SECURITY;

--
-- Name: user_group_members user_group_members_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'user_group_members_all'
      AND n.nspname = 'public'
      AND c.relname = 'user_group_members'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "user_group_members_all" ON "public"."user_group_members" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_groups; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."user_groups" ENABLE ROW LEVEL SECURITY;

--
-- Name: user_groups user_groups_all; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'user_groups_all'
      AND n.nspname = 'public'
      AND c.relname = 'user_groups'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "user_groups_all" ON "public"."user_groups" USING (true) WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_terms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."user_terms" ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--




-- ============================================================
-- SECTION: DIFF FILTER OBJECTS
-- ============================================================
-- Objects that match diff-filter.json but cannot be represented
-- precisely by pg_dump --filter.

-- policy: "auth update downloads" on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'auth update downloads'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY "auth update downloads" ON storage.objects AS PERMISSIVE FOR UPDATE TO PUBLIC USING ((bucket_id = ''downloads''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: "auth upload downloads" on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'auth upload downloads'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY "auth upload downloads" ON storage.objects AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK ((bucket_id = ''downloads''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: "public read downloads" on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'public read downloads'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY "public read downloads" ON storage.objects AS PERMISSIVE FOR SELECT TO PUBLIC USING ((bucket_id = ''downloads''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: downloads_public_read on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'downloads_public_read'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY downloads_public_read ON storage.objects AS PERMISSIVE FOR SELECT TO PUBLIC USING ((bucket_id = ''downloads''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: downloads_service_insert on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'downloads_service_insert'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY downloads_service_insert ON storage.objects AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK ((bucket_id = ''downloads''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: images_anon_delete on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'images_anon_delete'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY images_anon_delete ON storage.objects AS PERMISSIVE FOR DELETE TO PUBLIC USING ((bucket_id = ''images''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: images_anon_insert on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'images_anon_insert'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY images_anon_insert ON storage.objects AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK ((bucket_id = ''images''::text));';
  END IF;
END
$pg_schema_restore$;
-- policy: images_public_read on storage.objects
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'images_public_read'
      AND n.nspname = 'storage'
      AND c.relname = 'objects'
  ) THEN
    EXECUTE 'CREATE POLICY images_public_read ON storage.objects AS PERMISSIVE FOR SELECT TO PUBLIC USING ((bucket_id = ''images''::text));';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.announcements
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.announcements')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.classroom_teachers
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.classroom_teachers')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.classroom_teachers;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.homework
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.homework')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.homework;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.messages
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.messages')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.remote_commands
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.remote_commands')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.remote_commands;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.schedule
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.schedule')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.schedule_adjustments
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.schedule_adjustments')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_adjustments;';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.system_config
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.system_config')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.system_config;';
  END IF;
END
$pg_schema_restore$;

-- ============================================================
-- SECTION: STORAGE BUCKETS DATA
-- ============================================================

INSERT INTO "storage"."buckets" ("id", "name", "owner", "created_at", "updated_at", "public", "avif_autodetection", "file_size_limit", "allowed_mime_types", "owner_id", "type") VALUES ('downloads', 'downloads', NULL, '2026-06-26 00:59:09.076066+00', '2026-06-26 00:59:09.076066+00', 'true', 'false', '209715200', '{application/zip,application/octet-stream}', NULL, 'STANDARD') ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "owner" = EXCLUDED."owner", "created_at" = EXCLUDED."created_at", "updated_at" = EXCLUDED."updated_at", "public" = EXCLUDED."public", "avif_autodetection" = EXCLUDED."avif_autodetection", "file_size_limit" = EXCLUDED."file_size_limit", "allowed_mime_types" = EXCLUDED."allowed_mime_types", "owner_id" = EXCLUDED."owner_id", "type" = EXCLUDED."type";
INSERT INTO "storage"."buckets" ("id", "name", "owner", "created_at", "updated_at", "public", "avif_autodetection", "file_size_limit", "allowed_mime_types", "owner_id", "type") VALUES ('images', 'images', NULL, '2026-06-26 06:26:21.998127+00', '2026-06-26 06:26:21.998127+00', 'true', 'false', '5242880', '{image/jpeg,image/png,image/webp,image/gif,image/avif}', NULL, 'STANDARD') ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name", "owner" = EXCLUDED."owner", "created_at" = EXCLUDED."created_at", "updated_at" = EXCLUDED."updated_at", "public" = EXCLUDED."public", "avif_autodetection" = EXCLUDED."avif_autodetection", "file_size_limit" = EXCLUDED."file_size_limit", "allowed_mime_types" = EXCLUDED."allowed_mime_types", "owner_id" = EXCLUDED."owner_id", "type" = EXCLUDED."type";

-- ============================================================
-- SECTION: CRON JOBS
-- ============================================================
-- 用户自定义 pg_cron 任务。

DO $pg_cron_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'process-scheduled-homework') THEN
    PERFORM cron.alter_job(
      job_id := (SELECT jobid FROM cron.job WHERE jobname = 'process-scheduled-homework'),
      schedule := '* * * * *',
      command := 'SELECT process_scheduled_homework();',
      active := true
    );
  ELSE
    PERFORM cron.schedule('process-scheduled-homework', '* * * * *', 'SELECT process_scheduled_homework();');
  END IF;
END
$pg_cron_restore$;
DO $pg_cron_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-classroom-online-status') THEN
    PERFORM cron.alter_job(
      job_id := (SELECT jobid FROM cron.job WHERE jobname = 'refresh-classroom-online-status'),
      schedule := '* * * * *',
      command := 'select refresh_classroom_online_status();',
      active := true
    );
  ELSE
    PERFORM cron.schedule('refresh-classroom-online-status', '* * * * *', 'select refresh_classroom_online_status();');
  END IF;
END
$pg_cron_restore$;
