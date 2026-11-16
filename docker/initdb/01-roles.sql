-- SO DESENVOLVIMENTO: senhas fixas e publicas. Em producao use outras credenciais.
-- Executado pelo postgres:16-alpine no 1o start (docker-entrypoint-initdb.d).
-- Papel dono (migrations) e papel do app (runtime, sujeito a RLS).
CREATE ROLE praxis_rh_owner LOGIN PASSWORD 'praxis_rh_owner' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE ROLE praxis_rh_app LOGIN PASSWORD 'praxis_rh_app' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
CREATE DATABASE praxis_rh OWNER praxis_rh_owner;
GRANT CONNECT ON DATABASE praxis_rh TO praxis_rh_app;
