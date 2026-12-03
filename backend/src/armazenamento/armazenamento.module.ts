import { Module } from '@nestjs/common';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { CriptografiaService } from '../criptografia/criptografia.service';
import {
  ARMAZENAMENTO_DOCUMENTO,
  ArmazenamentoDocumento,
} from './armazenamento-documento';
import { ArmazenamentoMinio } from './armazenamento-minio';
import { ArmazenamentoPostgres } from './armazenamento-postgres';
import {
  ConfigArmazenamento,
  lerConfigArmazenamento,
} from './config-armazenamento';
import { criarObjetosMinio } from './objetos-minio';
import { REPOSITORIO_OBJETOS, RepositorioObjetos } from './repositorio-objetos';

export const CONFIG_ARMAZENAMENTO = 'CONFIG_ARMAZENAMENTO';

// Modo postgres: o repositorio fica null e o cliente MinIO nunca e criado (nao exige MINIO_*).
// Modo minio: o adaptador e criado aqui e o Nest chama o onModuleInit dele no boot (bucket checado).
function fabricarRepositorioObjetos(
  config: ConfigArmazenamento,
): RepositorioObjetos | null {
  return config.modo === 'minio' ? criarObjetosMinio(config) : null;
}

function fabricarArmazenamento(
  config: ConfigArmazenamento,
  criptografia: CriptografiaService,
  objetos: RepositorioObjetos | null,
): ArmazenamentoDocumento {
  if (config.modo === 'postgres')
    return new ArmazenamentoPostgres(criptografia);
  if (objetos === null) {
    throw new Error('repositorio de objetos ausente no modo minio');
  }
  return new ArmazenamentoMinio(criptografia, objetos);
}

// A escolha e feita por PRAXIS_RH_ARMAZENAMENTO; quem usa o token nao sabe qual implementacao recebe.
@Module({
  imports: [CriptografiaModule],
  providers: [
    {
      provide: CONFIG_ARMAZENAMENTO,
      useFactory: (): ConfigArmazenamento =>
        lerConfigArmazenamento(process.env),
    },
    {
      provide: REPOSITORIO_OBJETOS,
      inject: [CONFIG_ARMAZENAMENTO],
      useFactory: fabricarRepositorioObjetos,
    },
    {
      provide: ARMAZENAMENTO_DOCUMENTO,
      inject: [CONFIG_ARMAZENAMENTO, CriptografiaService, REPOSITORIO_OBJETOS],
      useFactory: fabricarArmazenamento,
    },
  ],
  exports: [ARMAZENAMENTO_DOCUMENTO],
})
export class ArmazenamentoModule {}
