-- Usuarios pelo ADMIN (fatia 3a). Estado DESATIVADO = ativo=false com desativadoEm preenchido.
-- PENDENTE = ativo=false com desativadoEm nulo. So ADD COLUMN; o app ganha UPDATE de papel e desativadoEm.
-- nome e e-mail continuam imutaveis para o app; escritorioId nao muda.

ALTER TABLE "Usuario" ADD COLUMN "desativadoEm" TIMESTAMP(3);

GRANT UPDATE ("papel", "desativadoEm") ON "Usuario" TO praxis_rh_app;
