-- SO DESENVOLVIMENTO. Roda como superuser (postgres) no 1o start do container, depois do
-- 01-roles.sql, para um volume novo (docker compose down -v) nascer endurecido sem passo manual.
-- Mesmo efeito de backend/prisma/bootstrap/endurecer-banco.sql (que serve para uso fora do docker).
-- Idempotente: REVOKE de privilegio ja revogado nao falha.
-- M-11: sem isto, qualquer papel (inclusive praxis_rh_app) cria large objects, que ficam fora
-- de RLS e ocupam disco.
\connect praxis_rh
REVOKE EXECUTE ON FUNCTION lo_create(oid), lo_creat(integer) FROM PUBLIC;
