-- Gestor da mesma empresa-cliente garantido no banco (o app ja devolve 422; isto e a segunda barreira).
-- Trigger e nao FK de 3 colunas: o Prisma nao representa essa FK e a apagaria num migrate dev futuro.
-- empresaClienteId do vinculo nao tem grant de UPDATE, entao basta checar quando o gestor muda.

CREATE FUNCTION "vinculo_gestor_mesma_empresa"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."gestorVinculoId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "Vinculo" g
    WHERE g."id" = NEW."gestorVinculoId"
      AND g."escritorioId" = NEW."escritorioId"
      AND g."empresaClienteId" = NEW."empresaClienteId"
  ) THEN
    RAISE EXCEPTION 'gestor de outra empresa' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Vinculo_gestor_mesma_empresa_trg"
BEFORE INSERT OR UPDATE OF "gestorVinculoId" ON "Vinculo"
FOR EACH ROW EXECUTE FUNCTION "vinculo_gestor_mesma_empresa"();
