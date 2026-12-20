import { Prisma, PrismaClient } from '@prisma/client';
import {
  type AcaoAuditoria,
  AuditoriaService,
  type RecursoAuditado,
} from '../auditoria/auditoria.service';
import {
  competenciaParaData,
  decidirPagamento,
  diaCivilParaData,
  ErroDeRegraFatura,
  inicioDoDiaCivilSP,
  meioDiaDoDiaCivil,
  podeCancelarAssinatura,
  podeCancelarFatura,
  podeEstenderVencimento,
  validarCompetencia,
  validarDiaCivil,
  validarMotivo,
  validarPlano,
  validarSituacaoInicial,
  validarUrlHttps,
  validarValorCentavos,
} from '../cobranca/dominio/regras-fatura';
import { descreverErro, ErroDeUso } from './criar-escritorio';

// Recusa de estado (ja existe, transicao nao permitida): codigo de saida 3, nada alterado.
export class ErroDeEstado extends Error {}

type Valores = Map<string, string>;
type Cliente = Pick<PrismaClient, '$transaction' | '$disconnect'>;
type Tx = Prisma.TransactionClient;

export type Comando =
  | { tipo: 'criar'; escritorioId: string; plano: string; situacao: string }
  | {
      tipo: 'fatura';
      escritorioId: string;
      competencia: string;
      valorCentavos: number;
      vencimento: string;
      urlPagamento?: string;
    }
  | {
      tipo: 'paga';
      escritorioId: string;
      competencia: string;
      em?: string;
    }
  | {
      tipo: 'cancelar-fatura';
      escritorioId: string;
      competencia: string;
      motivo: string;
    }
  | {
      tipo: 'cancelar-assinatura';
      escritorioId: string;
      motivo: string;
      ate?: string;
    }
  | {
      tipo: 'cortesia';
      escritorioId: string;
      competencia: string;
      novoVencimento: string;
      motivo: string;
    };

const USO =
  'uso: npm run escritorio:assinatura -- <criar|fatura|paga|cancelar-fatura|cancelar-assinatura|cortesia> --escritorio "<uuid>" [opcoes]';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERMITIDOS = new Map<string, string[]>([
  ['criar', ['--plano', '--situacao']],
  [
    'fatura',
    ['--competencia', '--valor-centavos', '--vencimento', '--url-pagamento'],
  ],
  ['paga', ['--competencia', '--em']],
  ['cancelar-fatura', ['--competencia', '--motivo']],
  ['cancelar-assinatura', ['--motivo', '--ate']],
  ['cortesia', ['--competencia', '--novo-vencimento', '--motivo']],
]);

const auditoria = new AuditoriaService();

function lerPares(pares: string[], permitidos: string[]): Valores {
  const valores: Valores = new Map();
  for (let i = 0; i < pares.length; i += 2) {
    const campo = pares[i] ?? '';
    const valor = pares[i + 1];
    const repetido = valores.has(campo);
    if (!permitidos.includes(campo) || valor === undefined || repetido) {
      throw new ErroDeUso(USO);
    }
    if (valor.startsWith('--')) throw new ErroDeUso(USO);
    valores.set(campo, valor);
  }
  return valores;
}

function obrigatorio(valores: Valores, campo: string): string {
  const valor = valores.get(campo);
  if (valor === undefined) throw new ErroDeUso(USO);
  return valor;
}

function opcional<T>(
  valores: Valores,
  campo: string,
  validar: (texto: string) => T,
): T | undefined {
  const texto = valores.get(campo);
  return texto === undefined ? undefined : validar(texto);
}

function lerEscritorioId(valores: Valores): string {
  const escritorioId = obrigatorio(valores, '--escritorio');
  if (!UUID.test(escritorioId)) {
    throw new ErroDeUso('escritorio invalido: use o uuid do escritorio');
  }
  return escritorioId;
}

function montarComando(subcomando: string, valores: Valores): Comando {
  const escritorioId = lerEscritorioId(valores);
  switch (subcomando) {
    case 'criar':
      return {
        tipo: 'criar',
        escritorioId,
        plano: validarPlano(obrigatorio(valores, '--plano')),
        situacao: validarSituacaoInicial(valores.get('--situacao') ?? 'ATIVA'),
      };
    case 'fatura':
      return {
        tipo: 'fatura',
        escritorioId,
        competencia: validarCompetencia(obrigatorio(valores, '--competencia')),
        valorCentavos: validarValorCentavos(
          obrigatorio(valores, '--valor-centavos'),
        ),
        vencimento: validarDiaCivil(
          obrigatorio(valores, '--vencimento'),
          'vencimento',
        ),
        urlPagamento: opcional(valores, '--url-pagamento', validarUrlHttps),
      };
    case 'paga':
      return {
        tipo: 'paga',
        escritorioId,
        competencia: validarCompetencia(obrigatorio(valores, '--competencia')),
        em: opcional(valores, '--em', (t) => validarDiaCivil(t, 'em')),
      };
    case 'cancelar-fatura':
      return {
        tipo: 'cancelar-fatura',
        escritorioId,
        competencia: validarCompetencia(obrigatorio(valores, '--competencia')),
        motivo: validarMotivo(obrigatorio(valores, '--motivo')),
      };
    case 'cancelar-assinatura':
      return {
        tipo: 'cancelar-assinatura',
        escritorioId,
        motivo: validarMotivo(obrigatorio(valores, '--motivo')),
        ate: opcional(valores, '--ate', (t) => validarDiaCivil(t, 'ate')),
      };
    case 'cortesia':
      return {
        tipo: 'cortesia',
        escritorioId,
        competencia: validarCompetencia(obrigatorio(valores, '--competencia')),
        novoVencimento: validarDiaCivil(
          obrigatorio(valores, '--novo-vencimento'),
          'novo-vencimento',
        ),
        motivo: validarMotivo(obrigatorio(valores, '--motivo')),
      };
    default:
      throw new ErroDeUso(USO);
  }
}

// Primeiro argumento = subcomando; o resto e par --campo valor. Nunca ecoa o valor digitado.
export function lerArgumentos(argv: string[]): Comando {
  const [subcomando, ...pares] = argv;
  const permitidos =
    subcomando === undefined ? undefined : PERMITIDOS.get(subcomando);
  if (subcomando === undefined || permitidos === undefined) {
    throw new ErroDeUso(USO);
  }
  const valores = lerPares(pares, ['--escritorio', ...permitidos]);
  return montarComando(subcomando, valores);
}

async function entrarNoEscritorio(tx: Tx, escritorioId: string): Promise<void> {
  await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
  const existe = await tx.escritorio.findUnique({
    where: { id: escritorioId },
    select: { id: true },
  });
  if (!existe) throw new ErroDeUso('escritorio nao encontrado');
}

// Trava a linha da assinatura: escritores da mesma conta se serializam.
async function travarAssinatura(
  tx: Tx,
  escritorioId: string,
): Promise<{ id: string; situacao: string }> {
  const linhas = await tx.$queryRaw<{ id: string; situacao: string }[]>`
    SELECT id, situacao FROM "Assinatura"
    WHERE "escritorioId" = ${escritorioId} FOR NO KEY UPDATE`;
  const assinatura = linhas[0];
  if (!assinatura) {
    throw new ErroDeEstado('assinatura nao encontrada: crie com criar antes');
  }
  return assinatura;
}

async function faturaDaCompetencia(
  tx: Tx,
  escritorioId: string,
  competencia: string,
): Promise<{ id: string; situacao: string; vencimentoEm: Date }> {
  const fatura = await tx.fatura.findFirst({
    where: { escritorioId, competencia: competenciaParaData(competencia) },
    select: { id: true, situacao: true, vencimentoEm: true },
  });
  if (!fatura) {
    throw new ErroDeEstado(
      'fatura da competencia nao encontrada: crie com fatura antes',
    );
  }
  return fatura;
}

function registrar(
  tx: Tx,
  escritorioId: string,
  acao: AcaoAuditoria,
  recurso: RecursoAuditado,
  recursoId: string,
): Promise<void> {
  return auditoria.registrar(
    tx,
    { escritorioId, usuarioId: null },
    acao,
    recurso,
    recursoId,
  );
}

async function criarAssinatura(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'criar' }>,
): Promise<string> {
  const existente = await tx.assinatura.findUnique({
    where: { escritorioId: comando.escritorioId },
    select: { id: true },
  });
  if (existente)
    throw new ErroDeEstado('assinatura ja existe: nada foi alterado');
  const criada = await tx.assinatura.create({
    data: {
      escritorioId: comando.escritorioId,
      plano: comando.plano,
      situacao: comando.situacao,
    },
    select: { id: true, situacao: true },
  });
  await registrar(tx, comando.escritorioId, 'CRIOU', 'Assinatura', criada.id);
  return `assinatura criada: id=${criada.id} situacao=${criada.situacao}`;
}

async function criarFatura(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'fatura' }>,
): Promise<string> {
  const assinatura = await travarAssinatura(tx, comando.escritorioId);
  const existente = await tx.fatura.findFirst({
    where: {
      escritorioId: comando.escritorioId,
      competencia: competenciaParaData(comando.competencia),
    },
    select: { id: true },
  });
  if (existente) {
    throw new ErroDeEstado(
      'fatura desta competencia ja existe: nada foi alterado',
    );
  }
  const criada = await tx.fatura.create({
    data: {
      assinaturaId: assinatura.id,
      escritorioId: comando.escritorioId,
      competencia: competenciaParaData(comando.competencia),
      valorCentavos: comando.valorCentavos,
      vencimentoEm: diaCivilParaData(comando.vencimento),
      situacao: 'ABERTA',
      urlPagamento: comando.urlPagamento ?? null,
    },
    select: { id: true },
  });
  await registrar(tx, comando.escritorioId, 'CRIOU', 'Fatura', criada.id);
  return `fatura criada: id=${criada.id} competencia=${comando.competencia} vencimento=${comando.vencimento} situacao=ABERTA`;
}

async function pagarFatura(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'paga' }>,
  agora: Date,
): Promise<string> {
  await travarAssinatura(tx, comando.escritorioId);
  const fatura = await faturaDaCompetencia(
    tx,
    comando.escritorioId,
    comando.competencia,
  );
  const decisao = decidirPagamento(fatura.situacao);
  if (decisao === 'JA_PAGA') {
    return `fatura ja paga: id=${fatura.id} competencia=${comando.competencia}`;
  }
  if (decisao === 'RECUSAR') {
    throw new ErroDeEstado('fatura nao esta em aberto: nada foi alterado');
  }
  const pagaEm =
    comando.em === undefined ? agora : meioDiaDoDiaCivil(comando.em);
  await tx.fatura.update({
    where: { id: fatura.id },
    data: { situacao: 'PAGA', pagaEm },
  });
  await registrar(tx, comando.escritorioId, 'ALTEROU', 'Fatura', fatura.id);
  return `fatura paga: id=${fatura.id} competencia=${comando.competencia} pagaEm=${pagaEm.toISOString()}`;
}

async function cancelarFatura(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'cancelar-fatura' }>,
): Promise<string> {
  await travarAssinatura(tx, comando.escritorioId);
  const fatura = await faturaDaCompetencia(
    tx,
    comando.escritorioId,
    comando.competencia,
  );
  if (!podeCancelarFatura(fatura.situacao)) {
    throw new ErroDeEstado('fatura nao esta em aberto: nada foi alterado');
  }
  await tx.fatura.update({
    where: { id: fatura.id },
    data: { situacao: 'CANCELADA' },
  });
  await registrar(tx, comando.escritorioId, 'CANCELOU', 'Fatura', fatura.id);
  return `fatura cancelada: id=${fatura.id} competencia=${comando.competencia}`;
}

async function cancelarAssinatura(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'cancelar-assinatura' }>,
  agora: Date,
): Promise<string> {
  const assinatura = await travarAssinatura(tx, comando.escritorioId);
  if (!podeCancelarAssinatura(assinatura.situacao)) {
    throw new ErroDeEstado('assinatura ja cancelada: nada foi alterado');
  }
  const canceladaEm =
    comando.ate === undefined ? agora : inicioDoDiaCivilSP(comando.ate);
  await tx.assinatura.update({
    where: { id: assinatura.id },
    data: { situacao: 'CANCELADA', canceladaEm },
  });
  await registrar(
    tx,
    comando.escritorioId,
    'CANCELOU',
    'Assinatura',
    assinatura.id,
  );
  return `assinatura cancelada: id=${assinatura.id} canceladaEm=${canceladaEm.toISOString()}`;
}

async function estenderVencimento(
  tx: Tx,
  comando: Extract<Comando, { tipo: 'cortesia' }>,
): Promise<string> {
  await travarAssinatura(tx, comando.escritorioId);
  const fatura = await faturaDaCompetencia(
    tx,
    comando.escritorioId,
    comando.competencia,
  );
  const novo = diaCivilParaData(comando.novoVencimento);
  if (!podeEstenderVencimento(fatura.situacao, fatura.vencimentoEm, novo)) {
    throw new ErroDeEstado(
      'cortesia so estende fatura em aberto, para data posterior ao vencimento atual: nada foi alterado',
    );
  }
  await tx.fatura.update({
    where: { id: fatura.id },
    data: { vencimentoEm: novo },
  });
  await registrar(tx, comando.escritorioId, 'ALTEROU', 'Fatura', fatura.id);
  return `vencimento estendido: id=${fatura.id} competencia=${comando.competencia} vencimento=${comando.novoVencimento}`;
}

async function despachar(
  tx: Tx,
  comando: Comando,
  agora: Date,
): Promise<string> {
  await entrarNoEscritorio(tx, comando.escritorioId);
  switch (comando.tipo) {
    case 'criar':
      return criarAssinatura(tx, comando);
    case 'fatura':
      return criarFatura(tx, comando);
    case 'paga':
      return pagarFatura(tx, comando, agora);
    case 'cancelar-fatura':
      return cancelarFatura(tx, comando);
    case 'cancelar-assinatura':
      return cancelarAssinatura(tx, comando, agora);
    case 'cortesia':
      return estenderVencimento(tx, comando);
  }
}

function clienteDoOwner(env: NodeJS.ProcessEnv): Cliente {
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  return new PrismaClient({ datasources: { db: { url } } });
}

// Le os argumentos, executa numa transacao e devolve a linha de saida (so fatos: ids, competencia, situacao).
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
  cliente?: Cliente,
  agora: Date = new Date(),
): Promise<string> {
  const comando = lerArgumentos(argv);
  const prisma = cliente ?? clienteDoOwner(env);
  try {
    return await prisma.$transaction((tx) => despachar(tx, comando, agora));
  } catch (erro) {
    if (
      erro instanceof Prisma.PrismaClientKnownRequestError &&
      erro.code === 'P2002'
    ) {
      throw new ErroDeEstado(
        'ja existe (outra execucao venceu): nada foi alterado',
      );
    }
    throw erro;
  } finally {
    await prisma.$disconnect();
  }
}

export function codigoDeSaida(erro: unknown): number {
  if (erro instanceof ErroDeUso || erro instanceof ErroDeRegraFatura) return 2;
  if (erro instanceof ErroDeEstado) return 3;
  return 1;
}

function mensagemDoErro(erro: unknown): string {
  if (erro instanceof ErroDeEstado || erro instanceof ErroDeRegraFatura) {
    return erro.message;
  }
  return descreverErro(erro);
}

if (require.main === module) {
  executar(process.argv.slice(2), process.env)
    .then((linha) => console.log(linha))
    .catch((erro: unknown) => {
      console.error(mensagemDoErro(erro));
      process.exitCode = codigoDeSaida(erro);
    });
}
