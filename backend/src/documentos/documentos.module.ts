import { Module } from '@nestjs/common';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { DocumentosService } from './documentos.service';

@Module({
  imports: [ArmazenamentoModule],
  providers: [DocumentosService],
  exports: [DocumentosService],
})
export class DocumentosModule {}
