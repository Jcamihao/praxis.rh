import { Module } from '@nestjs/common';
import {
  LimiteLoginGuard,
  LimiteTentativasService,
} from './limite-tentativas.guard';

@Module({
  providers: [LimiteTentativasService, LimiteLoginGuard],
  exports: [LimiteTentativasService, LimiteLoginGuard],
})
export class LimiteTentativasModule {}
