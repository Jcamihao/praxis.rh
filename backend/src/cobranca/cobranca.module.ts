import { Module } from '@nestjs/common';
import { CacheFatosCobranca } from './cache-fatos-cobranca';
import { relogioDoSistema, RELOGIO } from './relogio';
import { PrismaSituacaoAcessoRepositorio } from './situacao-acesso.prisma.repositorio';
import { SituacaoAcessoRepositorio } from './situacao-acesso.repositorio';
import { SituacaoAcessoService } from './situacao-acesso.service';

@Module({
  providers: [
    { provide: RELOGIO, useValue: relogioDoSistema },
    {
      provide: SituacaoAcessoRepositorio,
      useClass: PrismaSituacaoAcessoRepositorio,
    },
    CacheFatosCobranca,
    SituacaoAcessoService,
  ],
  exports: [SituacaoAcessoService],
})
export class CobrancaModule {}
