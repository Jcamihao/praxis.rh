import { Module } from '@nestjs/common';
import { AuditoriaModule } from '../auditoria/auditoria.module';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { PessoasController } from './pessoas.controller';
import { PessoasCadastroService } from './pessoas-cadastro.service';
import { PessoasService } from './pessoas.service';
import { VinculosController } from './vinculos.controller';
import { VinculosService } from './vinculos.service';

@Module({
  imports: [AuditoriaModule, CriptografiaModule],
  controllers: [PessoasController, VinculosController],
  providers: [PessoasService, PessoasCadastroService, VinculosService],
  exports: [PessoasService],
})
export class PessoasModule {}
