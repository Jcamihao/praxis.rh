import { Module } from '@nestjs/common';
import { DocumentosService } from './documentos.service';

@Module({
  providers: [DocumentosService],
  exports: [DocumentosService],
})
export class DocumentosModule {}
