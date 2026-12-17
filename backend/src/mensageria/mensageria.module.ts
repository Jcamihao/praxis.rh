import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { MensagensController } from './mensagens.controller';
import { MensagensService } from './mensagens.service';
import { criarTransporteDoEnv } from '../ferramentas/transporte-do-env';
import { TRANSPORTE_EMAIL } from './transporte';

// Mensageria (e-mail transacional via Resend; design 2026-12-07). Transporte decidido por env:
// sem PRAXIS_RH_RESEND_API_KEY nada quebra — as mensagens aguardam em FILA (com erro legivel) e
// POST /mensagens/reenviar recupera quando a chave chegar. ReLOGIO injetado para datas de envio
// e `diaChave` dedupe testaveis.
const relogioDoSistema = (): Date => new Date();

@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [MensagensController],
  providers: [
    MensagensService,
    { provide: 'RELOGIO', useValue: relogioDoSistema },
    {
      provide: TRANSPORTE_EMAIL,
      useFactory: () => criarTransporteDoEnv(process.env),
    },
  ],
  exports: [MensagensService, TRANSPORTE_EMAIL],
})
export class MensageriaModule {}
