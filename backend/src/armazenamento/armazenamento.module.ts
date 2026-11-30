import { Module } from '@nestjs/common';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { ARMAZENAMENTO_DOCUMENTO } from './armazenamento-documento';
import { ArmazenamentoPostgres } from './armazenamento-postgres';

@Module({
  imports: [CriptografiaModule],
  providers: [
    { provide: ARMAZENAMENTO_DOCUMENTO, useClass: ArmazenamentoPostgres },
  ],
  exports: [ARMAZENAMENTO_DOCUMENTO],
})
export class ArmazenamentoModule {}
