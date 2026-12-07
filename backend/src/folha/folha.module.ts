import { Module } from '@nestjs/common';
import { FolhaController } from './folha.controller';
import { TabelasFolhaService } from './tabelas-folha.service';

// Modulo FOLHA (folha de pagamento). O dominio de calculo nasce puro em regras/ (sem Prisma);
// os servicos orquestram por portas, no padrao do repo. Ver docs/CONTRATO-FOLHA.md e o plano da
// fase A em docs/superpowers/plans/2026-12-07-folha-fase-a.md.
@Module({
  controllers: [FolhaController],
  providers: [TabelasFolhaService],
  exports: [TabelasFolhaService],
})
export class FolhaModule {}
