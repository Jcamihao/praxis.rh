import { DynamicModule, Module, Provider } from '@nestjs/common';
import { CriptografiaModule } from '../criptografia/criptografia.module';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { ARMAZENAMENTO_DOCUMENTO } from './armazenamento-documento';
import { ArmazenamentoMinio } from './armazenamento-minio';
import { ArmazenamentoPostgres } from './armazenamento-postgres';
import {
  ConfigArmazenamento,
  lerConfigArmazenamento,
} from './config-armazenamento';
import { criarObjetosMinio } from './objetos-minio';
import { REPOSITORIO_OBJETOS, RepositorioObjetos } from './repositorio-objetos';

// Uma unica escolha, pelo modo. No modo minio o adaptador entra como provider registrado: so assim
// o Nest chama o onModuleInit dele no boot (checagem do bucket). No modo postgres ele nao existe.
function provedoresDe(config: ConfigArmazenamento): Provider[] {
  if (config.modo === 'postgres') {
    return [
      { provide: ARMAZENAMENTO_DOCUMENTO, useClass: ArmazenamentoPostgres },
    ];
  }
  return [
    {
      provide: REPOSITORIO_OBJETOS,
      useFactory: () => criarObjetosMinio(config),
    },
    {
      provide: ARMAZENAMENTO_DOCUMENTO,
      inject: [CriptografiaService, REPOSITORIO_OBJETOS],
      useFactory: (
        criptografia: CriptografiaService,
        objetos: RepositorioObjetos,
      ) => new ArmazenamentoMinio(criptografia, objetos),
    },
  ];
}

// Uso: ArmazenamentoModule.register() UMA vez, no AppModule. Global: os consumidores injetam
// ARMAZENAMENTO_DOCUMENTO sem importar nada. Nest nao deduplica modulos dinamicos, por isso um so
// registro (um so adaptador de objetos). A config e lida na chamada (process.env).
@Module({})
export class ArmazenamentoModule {
  static register(
    config: ConfigArmazenamento = lerConfigArmazenamento(process.env),
  ): DynamicModule {
    return {
      module: ArmazenamentoModule,
      global: true,
      imports: [CriptografiaModule],
      providers: provedoresDe(config),
      exports: [ARMAZENAMENTO_DOCUMENTO],
    };
  }
}
