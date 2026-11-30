-- Imutabilidade da Sessao (so acrescentar e revogar, como no psi). Vale para TODOS os papeis,
-- inclusive o dono da tabela: nao ha bypass. Sessao so muda em dois pontos, e so de NULL para um
-- valor: `revogadaEm` (logout, reuso, sair de todos) e `usadoEm` (rotacao). Nada volta a NULL e
-- nada que ja tem valor muda. Identidade e prazo (id, escritorioId, usuarioId, familia,
-- hashRefresh, expiraEm, criadoEm) nunca mudam.

CREATE FUNCTION sessao_barreira() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id"
     OR NEW."escritorioId" IS DISTINCT FROM OLD."escritorioId"
     OR NEW."usuarioId" IS DISTINCT FROM OLD."usuarioId"
     OR NEW."familia" IS DISTINCT FROM OLD."familia"
     OR NEW."hashRefresh" IS DISTINCT FROM OLD."hashRefresh"
     OR NEW."expiraEm" IS DISTINCT FROM OLD."expiraEm"
     OR NEW."criadoEm" IS DISTINCT FROM OLD."criadoEm" THEN
    RAISE EXCEPTION 'Sessao: identidade e prazo sao imutaveis (UPDATE barrado)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Revogada e final: nao muda nem volta a NULL.
  IF OLD."revogadaEm" IS NOT NULL AND NEW."revogadaEm" IS DISTINCT FROM OLD."revogadaEm" THEN
    RAISE EXCEPTION 'Sessao: revogacao e final (UPDATE barrado)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Geracao usada nao volta a valer.
  IF OLD."usadoEm" IS NOT NULL AND NEW."usadoEm" IS DISTINCT FROM OLD."usadoEm" THEN
    RAISE EXCEPTION 'Sessao: refresh ja usado nao volta a valer (UPDATE barrado)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER sessao_barreira BEFORE UPDATE ON "Sessao"
  FOR EACH ROW EXECUTE FUNCTION sessao_barreira();

-- Insercao ja nasce ativa: nao revogada e nao usada. RESTRICTIVE: combina (AND) com a
-- tenant_isolation, que continua valendo para escritorio.
CREATE POLICY sessao_insercao_ativa ON "Sessao" AS RESTRICTIVE FOR INSERT
  WITH CHECK ("revogadaEm" IS NULL AND "usadoEm" IS NULL);
