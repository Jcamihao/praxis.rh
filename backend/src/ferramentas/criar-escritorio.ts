import { randomUUID } from 'node:crypto';
import { HttpException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { CUSTO_BCRYPT } from '../auth/auth.service';
import { validarSenha } from '../auth/politica-senha';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EMAIL_FORMATO, normalizarEmail } from '../comum/validacao';
import { MODULOS_NA_CRIACAO } from '../modulos/modulos.service';

export type EntradaEscritorio = {
  nome: string;
  email: string;
  nomeAdmin: string;
  senha: string;
  escritorioId?: string;
};

export type EscritorioCriado = { escritorioId: string; usuarioId: string };

// Erro de uso (argumento ou variavel faltando). A mensagem cita so o NOME, nunca um valor.
export class ErroDeUso extends Error {}

const USO =
  'uso: npm run escritorio:criar -- --nome "<nome>" --email "<email>" --nome-admin "<nome>" (senha em PRAXIS_RH_ADMIN_SENHA)';
const CAMPOS = {
  '--nome': 'nome',
  '--email': 'email',
  '--nome-admin': 'nomeAdmin',
} as const;

const auditoria = new AuditoriaService();

// Argumentos so com os tres campos. Senha nunca passa por aqui (ficaria no historico do shell).
export function lerArgumentos(
  argv: string[],
): Omit<EntradaEscritorio, 'senha'> {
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
  return { nome, email, nomeAdmin };
}

// Uma transacao so: escritorio, admin, modulos e a trilha. Qualquer erro desfaz tudo.
export async function criarEscritorio(
  entrada: EntradaEscritorio,
  prisma: PrismaClient,
): Promise<EscritorioCriado> {
  const email = normalizarEmail(entrada.email);
  if (!EMAIL_FORMATO.test(email)) throw new ErroDeUso('e-mail invalido');
  if (!entrada.nome.trim() || !entrada.nomeAdmin.trim()) {
    throw new ErroDeUso('nome do escritorio e nome do admin sao obrigatorios');
  }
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
    }),
  );
  return { escritorioId, usuarioId };
}

type DadosNovos = {
  escritorioId: string;
  usuarioId: string;
  nome: string;
  nomeAdmin: string;
  email: string;
  senhaHash: string;
};

async function gravarNovoEscritorio(
  tx: Prisma.TransactionClient,
  dados: DadosNovos,
): Promise<void> {
  const { escritorioId, usuarioId } = dados;
  await tx.$queryRaw`SELECT set_config('app.current_escritorio_id', ${escritorioId}, true)`;
  await tx.escritorio.create({ data: { id: escritorioId, nome: dados.nome } });
  await tx.usuario.create({
    data: {
      id: usuarioId,
      escritorioId,
      nome: dados.nomeAdmin,
      email: dados.email,
      senhaHash: dados.senhaHash,
      papel: 'ADMIN',
    },
  });
  await tx.moduloEscritorio.createMany({
    data: MODULOS_NA_CRIACAO.map((modulo) => ({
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

// Le as variaveis, cria o escritorio e devolve os ids. Senha so vem de PRAXIS_RH_ADMIN_SENHA.
export async function executar(
  argv: string[],
  env: NodeJS.ProcessEnv,
): Promise<EscritorioCriado> {
  const entrada = lerArgumentos(argv);
  const senha = env.PRAXIS_RH_ADMIN_SENHA;
  if (!senha) {
    throw new ErroDeUso(
      'PRAXIS_RH_ADMIN_SENHA ausente: defina a senha do primeiro admin na variavel de ambiente',
    );
  }
  const url = env.DATABASE_URL_OWNER;
  if (!url) {
    throw new ErroDeUso('DATABASE_URL_OWNER ausente (papel praxis_rh_owner)');
  }
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    return await criarEscritorio({ ...entrada, senha }, prisma);
  } finally {
    await prisma.$disconnect();
  }
}

export const formatarSaida = (criado: EscritorioCriado) =>
  `escritorioId=${criado.escritorioId} usuarioId=${criado.usuarioId}`;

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
    .then((criado) => console.log(formatarSaida(criado)))
    .catch((erro: unknown) => {
      console.error(descreverErro(erro));
      process.exitCode = 1;
    });
}
