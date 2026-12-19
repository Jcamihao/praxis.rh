import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { CUSTO_BCRYPT } from '../auth/auth.service';
import { validarSenha } from '../auth/politica-senha';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EMAIL_FORMATO, normalizarEmail } from '../comum/validacao';
import { enviarConvite, type ResultadoEnvio } from '../convite/enviar-convite';
import { criarTransporteDoEnv } from './transporte-do-env';
import { linkDoConvite } from '../convite/link-convite';
import { calcularTesteAte } from '../teste/teste-encerrado';
import { lerDiasDoTeste } from './dias-do-teste';
import { senhaInutilizavel } from '../usuarios/senha-inutilizavel';
import { type ConviteEmitido, gravarConvite } from '../convite/grava-convite';
import type { TransporteEmail } from '../mensageria/transporte';
import {
  EXTRAS,
  type Extra,
  MODULOS_NA_CRIACAO,
  type Modulo,
} from '../modulos/modulos.service';

export type EntradaEscritorio = {
  nome: string;
  email: string;
  nomeAdmin: string;
  senha: string;
  escritorioId?: string;
};

export type EntradaComConvite = Omit<
  EntradaEscritorio,
  'senha' | 'escritorioId'
> & { extras?: readonly Extra[]; testeDias?: number };
export type EscritorioCriado = { escritorioId: string; usuarioId: string };
export type EscritorioComConvite = EscritorioCriado &
  ConviteEmitido & { modulos: readonly Modulo[]; testeAte: Date | null };
export type ResultadoCriacao = EscritorioComConvite & {
  envio?: ResultadoEnvio;
};

// Erro de uso (argumento ou variavel faltando). A mensagem cita so o NOME, nunca um valor.
export class ErroDeUso extends Error {}

// Sem a base do app o link do e-mail ficaria relativo (inutil): recusa antes de gravar qualquer coisa.
export function exigirUrlAppParaEnviar(env: NodeJS.ProcessEnv): string {
  const urlApp = env.PRAXIS_RH_URL_APP;
  if (!urlApp) {
    throw new ErroDeUso('PRAXIS_RH_URL_APP ausente (necessaria para --enviar)');
  }
  return urlApp;
}

const USO =
  'uso: npm run escritorio:criar -- --nome "<nome>" --email "<email>" --nome-admin "<nome>" [--extras "FOLHA,DP"] [--teste-dias N] [--enviar]';
const FLAG_ENVIAR = '--enviar';
const CAMPOS = {
  '--nome': 'nome',
  '--email': 'email',
  '--nome-admin': 'nomeAdmin',
  '--extras': 'extras',
  '--teste-dias': 'testeDias',
} as const;

const isExtra = (valor: string): valor is Extra =>
  (EXTRAS as readonly string[]).includes(valor);

// --enviar e flag sem valor: sai antes do parse de pares campo/valor.
export function lerOpcoesCriar(argv: string[]): {
  entrada: ReturnType<typeof lerArgumentos>;
  enviar: boolean;
} {
  const enviar = argv.includes(FLAG_ENVIAR);
  const entrada = lerArgumentos(argv.filter((a) => a !== FLAG_ENVIAR));
  return { entrada, enviar };
}

// Lista separada por virgula, sem duplicata. Vazio = nenhum extra. Nunca ecoa o valor digitado.
export function lerExtras(texto: string | undefined): Extra[] {
  if (texto === undefined || texto.trim() === '') return [];
  const extras: Extra[] = [];
  for (const item of texto.split(',').map((p) => p.trim().toUpperCase())) {
    if (!isExtra(item)) throw new ErroDeUso('extra invalido: use FOLHA ou DP');
    if (!extras.includes(item)) extras.push(item);
  }
  return extras;
}

// Starter Pack sempre, mais os extras pedidos (sem duplicata: o Starter nunca repete).
export const modulosDaCriacao = (extras: readonly Extra[]): Modulo[] => [
  ...MODULOS_NA_CRIACAO,
  ...extras,
];

const auditoria = new AuditoriaService();

// Argumentos so com os tres campos. Senha nunca passa por aqui (ficaria no historico do shell).
export function lerArgumentos(argv: string[]): Omit<
  EntradaEscritorio,
  'senha' | 'escritorioId'
> & {
  extras: Extra[];
  testeDias?: number;
} {
  const valores = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 2) {
    const campo = CAMPOS[argv[i] as keyof typeof CAMPOS];
    const valor = argv[i + 1];
    if (!campo || valor === undefined || valor.startsWith('--')) {
      throw new ErroDeUso(USO);
    }
    valores.set(campo, valor);
  }
  const nome = valores.get('nome');
  const email = valores.get('email');
  const nomeAdmin = valores.get('nomeAdmin');
  if (!nome || !email || !nomeAdmin) throw new ErroDeUso(USO);
  const extras = lerExtras(valores.get('extras'));
  const testeTexto = valores.get('testeDias');
  if (testeTexto === undefined) return { nome, email, nomeAdmin, extras };
  if (extras.length > 0) {
    throw new ErroDeUso('teste so vale para o Essencial: remova --extras');
  }
  return {
    nome,
    email,
    nomeAdmin,
    extras,
    testeDias: lerDiasDoTeste(testeTexto),
  };
}

// Usos: teste e seed (com senha definida pelo chamador). O terminal de producao usa criarEscritorioComConvite.
// Mantido com a mesma assinatura: ~10 specs e2e o usam como helper.
export async function criarEscritorio(
  entrada: EntradaEscritorio,
  prisma: PrismaClient,
): Promise<EscritorioCriado> {
  const email = validarCadastro(entrada);
  validarSenha(entrada.senha, { email, nome: entrada.nomeAdmin });
  const senhaHash = await bcrypt.hash(entrada.senha, CUSTO_BCRYPT);
  const escritorioId = entrada.escritorioId ?? randomUUID();
  const usuarioId = randomUUID();
  await prisma.$transaction((tx) =>
    gravarNovoEscritorio(tx, {
      escritorioId,
      usuarioId,
      nome: entrada.nome,
      nomeAdmin: entrada.nomeAdmin,
      email,
      senhaHash,
      ativo: true,
      modulos: MODULOS_NA_CRIACAO,
      testeAte: null,
    }),
  );
  return { escritorioId, usuarioId };
}

// Escritorio, admin PENDENTE (ativo=false, senha aleatoria que ninguem conhece) e convite de uso unico.
// Uma transacao so: qualquer erro desfaz tudo.
export async function criarEscritorioComConvite(
  entrada: EntradaComConvite,
  prisma: PrismaClient,
): Promise<EscritorioComConvite> {
  const email = validarCadastro(entrada);
  const senhaHash = await senhaInutilizavel();
  const escritorioId = randomUUID();
  const usuarioId = randomUUID();
  const modulos = modulosDaCriacao(entrada.extras ?? []);
  const agora = new Date();
  const testeAte =
    entrada.testeDias === undefined
      ? null
      : calcularTesteAte(agora, entrada.testeDias);
  return prisma.$transaction(async (tx) => {
    await gravarNovoEscritorio(tx, {
      escritorioId,
      usuarioId,
      nome: entrada.nome,
      nomeAdmin: entrada.nomeAdmin,
      email,
      senhaHash,
      ativo: false,
      modulos,
      testeAte,
    });
    const convite = await gravarConvite(tx, { escritorioId, usuarioId }, agora);
    return { escritorioId, usuarioId, modulos, testeAte, ...convite };
  });
}

function validarCadastro(entrada: EntradaComConvite): string {
  const email = normalizarEmail(entrada.email);
  if (!EMAIL_FORMATO.test(email)) throw new ErroDeUso('e-mail invalido');
  if (!entrada.nome.trim() || !entrada.nomeAdmin.trim()) {
    throw new ErroDeUso('nome do escritorio e nome do admin sao obrigatorios');
  }
  return email;
}

type DadosNovos = {
  escritorioId: string;
  usuarioId: string;
  nome: string;
  nomeAdmin: string;
  email: string;
  senhaHash: string;
  ativo: boolean;
  modulos: readonly Modulo[];
  testeAte: Date | null;
};

async function gravarNovoEscritorio(
  tx: Prisma.TransactionClient,
  dados: DadosNovos,
): Promise<void> {
  const { escritorioId, usuarioId } = dados;
  await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
  await tx.escritorio.create({
    data: { id: escritorioId, nome: dados.nome, testeAte: dados.testeAte },
  });
  await tx.usuario.create({
    data: {
      id: usuarioId,
      escritorioId,
      nome: dados.nomeAdmin,
      email: dados.email,
      senhaHash: dados.senhaHash,
      papel: 'ADMIN',
      ativo: dados.ativo,
    },
  });
  await tx.moduloEscritorio.createMany({
    data: dados.modulos.map((modulo) => ({
      escritorioId,
      modulo,
      ativo: true,
    })),
  });
  await auditoria.registrar(
    tx,
    { escritorioId, usuarioId: null },
    'CRIOU',
    'Escritorio',
    escritorioId,
  );
}

// Le os argumentos e DATABASE_URL_OWNER, cria o escritorio com convite e devolve tudo.
// Nenhuma senha: o admin define a propria senha ao aceitar o convite.
// Envio depois do commit: falha de e-mail nao desfaz a conta. Sem --enviar, nada e enviado.
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
  transporte: TransporteEmail = criarTransporteDoEnv(env),
): Promise<ResultadoCriacao> {
  const { entrada, enviar } = lerOpcoesCriar(argv);
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const urlApp = enviar ? exigirUrlAppParaEnviar(env) : '';
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  let criado: EscritorioComConvite;
  try {
    criado = await criarEscritorioComConvite(entrada, prisma);
  } finally {
    await prisma.$disconnect();
  }
  if (!enviar) return criado;
  const envio = await enviarConvite(transporte, {
    destinatario: normalizarEmail(entrada.email),
    nome: entrada.nomeAdmin,
    token: criado.token,
    urlApp,
  });
  return { ...criado, envio };
}

// O token aparece so aqui, uma vez: o link e impresso para o operador (o e-mail e opcional).
export const formatarSaida = (
  criado: ResultadoCriacao,
  urlApp?: string,
): string =>
  [
    `escritorioId=${criado.escritorioId} usuarioId=${criado.usuarioId}`,
    `modulos=${criado.modulos.join(',')}`,
    ...(criado.testeAte ? [`teste ate ${criado.testeAte.toISOString()}`] : []),
    `convite=${linkDoConvite(criado.token, urlApp ?? '')}`,
    `expira em ${criado.expiraEm.toISOString()}`,
    ...(criado.envio ? [`email=${criado.envio}`] : []),
  ].join('\n');

// Mensagem segura para o terminal: nunca o erro bruto do Prisma (ele pode trazer valores).
export function descreverErro(erro: unknown): string {
  if (erro instanceof ErroDeUso) return erro.message;
  if (erro instanceof HttpException) {
    const corpo = erro.getResponse() as { message?: unknown };
    return typeof corpo.message === 'string' ? corpo.message : erro.message;
  }
  if (
    erro instanceof Prisma.PrismaClientKnownRequestError &&
    erro.code === 'P2002'
  ) {
    return 'e-mail ja cadastrado: nada foi criado';
  }
  return 'erro inesperado: confira com SELECT antes de repetir';
}

if (require.main === module) {
  executar(process.argv.slice(2), process.env)
    .then((criado) =>
      console.log(formatarSaida(criado, process.env.PRAXIS_RH_URL_APP)),
    )
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
