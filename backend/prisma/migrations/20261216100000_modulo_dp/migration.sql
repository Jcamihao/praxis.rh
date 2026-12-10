-- Modulo DP (departamento pessoal): entra na lista fechada de ModuloEscritorio.
-- O CHECK espelha MODULOS em src/modulos/modulos.service.ts (mudar os dois juntos).
ALTER TABLE "ModuloEscritorio" DROP CONSTRAINT "ModuloEscritorio_modulo_check";
ALTER TABLE "ModuloEscritorio" ADD CONSTRAINT "ModuloEscritorio_modulo_check" CHECK ("modulo" IN ('PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO', 'FOLHA', 'DP'));
