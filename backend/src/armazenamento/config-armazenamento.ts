// Configuracao do armazenamento de documentos, lida do ambiente. Mensagens de erro citam so o NOME
// da variavel, nunca o valor.
export type ModoArmazenamento = 'postgres' | 'minio';

export interface ConfigArmazenamentoPostgres {
  modo: 'postgres';
}

export interface ConfigArmazenamentoMinio {
  modo: 'minio';
  endpoint: string;
  porta: number;
  acessoChave: string;
  segredoChave: string;
  bucket: string;
  ssl: boolean;
}

export type ConfigArmazenamento =
  ConfigArmazenamentoPostgres | ConfigArmazenamentoMinio;

const VARIAVEL_MODO = 'PRAXIS_RH_ARMAZENAMENTO';
const MODOS: readonly string[] = ['postgres', 'minio'];
const PORTA_RE = /^[0-9]{1,5}$/;

export function lerConfigArmazenamento(
  env: NodeJS.ProcessEnv,
): ConfigArmazenamento {
  const modo = lerModo(env);
  if (modo === 'postgres') return { modo };
  return {
    modo,
    endpoint: lerObrigatoria(env, 'MINIO_ENDPOINT'),
    porta: lerPorta(env),
    acessoChave: lerObrigatoria(env, 'MINIO_ACCESS_KEY'),
    segredoChave: lerObrigatoria(env, 'MINIO_SECRET_KEY'),
    bucket: lerObrigatoria(env, 'MINIO_BUCKET'),
    ssl: lerSsl(env),
  };
}

function lerModo(env: NodeJS.ProcessEnv): ModoArmazenamento {
  const valor = env[VARIAVEL_MODO] || 'postgres';
  if (!MODOS.includes(valor)) {
    throw new Error(
      `${VARIAVEL_MODO} invalida: use postgres ou minio (ver backend/.env.example)`,
    );
  }
  return valor as ModoArmazenamento;
}

function lerObrigatoria(env: NodeJS.ProcessEnv, nome: string): string {
  const valor = env[nome];
  if (!valor) {
    throw new Error(`${nome} obrigatoria com ${VARIAVEL_MODO}=minio`);
  }
  return valor;
}

function lerPorta(env: NodeJS.ProcessEnv): number {
  const bruto = lerObrigatoria(env, 'MINIO_PORT');
  const porta = Number(bruto);
  if (!PORTA_RE.test(bruto) || porta < 1 || porta > 65535) {
    throw new Error('MINIO_PORT invalida: use inteiro de 1 a 65535');
  }
  return porta;
}

function lerSsl(env: NodeJS.ProcessEnv): boolean {
  const bruto = lerObrigatoria(env, 'MINIO_USE_SSL');
  if (bruto !== 'true' && bruto !== 'false') {
    throw new Error('MINIO_USE_SSL invalida: use true ou false');
  }
  return bruto === 'true';
}
