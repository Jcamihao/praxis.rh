-- Rodar UMA vez por banco, como SUPERUSER (nao e migration: lo_create e lo_creat sao do
-- superuser e o praxis_rh_owner nao consegue revogar o EXECUTE de PUBLIC; o comando "funciona"
-- e nao muda nada). Idempotente.
--   docker compose exec -T postgres psql -U postgres -d praxis_rh -v ON_ERROR_STOP=1 < backend/prisma/bootstrap/endurecer-banco.sql
-- Sem isto, qualquer papel (inclusive praxis_rh_app) cria large objects, que ficam fora de RLS
-- e ocupam disco.
REVOKE EXECUTE ON FUNCTION lo_create(oid), lo_creat(integer) FROM PUBLIC;
