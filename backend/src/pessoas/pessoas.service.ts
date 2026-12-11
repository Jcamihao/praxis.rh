import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { normalizarParaBusca } from '../comum/normalizar-busca';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  aadDaPessoa,
  CAMPOS_CANDIDATO,
  type CampoCandidato,
  type CampoCifrado,
} from './campos';
import { validarCampo } from './validacao';

type Tx = Prisma.TransactionClient;

export type DadosCandidato = Record<CampoCandidato, string>;
export type DadosPessoa = {
  id: string;
  nome: string;
} & Partial<DadosCandidato>;
export type PessoaResumo = { id: string; nome: string };
export type DadosParaHolerite = { nome: string; cpf: string | null };
// Campos enviados num PATCH: so os presentes entram. Texto troca, null explicito limpa (menos nome).
// Cada texto e validado e cifrado; o service nunca deixa null no nome.
export type CamposPessoa = Partial<Record<CampoCifrado, string | null>>;

const LIMITE_LIDAS = 500;
const LIMITE_RESULTADOS = 50;
const SELECAO_LEITURA = {
  id: true,
  nome: true,
  cpf: true,
  rg: true,
  nascimento: true,
  endereco: true,
  telefone: true,
} as const;

@Injectable()
export class PessoasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
  ) {}

  // O id e gerado antes de cifrar: ele entra no AAD do nome.
  criar(
    escritorioId: string,
    usuarioId: string,
    nome: string,
  ): Promise<PessoaResumo> {
    const id = randomUUID();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await tx.pessoa.create({
          data: {
            id,
            escritorioId,
            nome: this.cifrar(escritorioId, id, 'nome', nome),
          },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'Pessoa',
          id,
        );
        return { id, nome };
      },
      { usuarioId },
    );
  }

  // Valida, cifra e grava so os campos do candidato, na transacao de quem chama.
  async salvarDados(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
    dados: DadosCandidato,
  ): Promise<void> {
    const campos: CamposPessoa = {};
    for (const campo of CAMPOS_CANDIDATO) campos[campo] = dados[campo];
    await this.atualizarCampos(tx, escritorioId, pessoaId, campos);
  }

  // Corrige so os campos enviados (PATCH do cadastro e o PUT do candidato usam este caminho).
  // null explicito limpa a coluna cifrada. Nome nao limpa: null aqui e 400 (o DTO ja recusa; defesa extra).
  async atualizarCampos(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
    campos: CamposPessoa,
  ): Promise<void> {
    const novos: CamposPessoa = {};
    for (const campo of Object.keys(campos) as CampoCifrado[]) {
      const valor = campos[campo];
      if (valor === undefined) continue;
      if (valor === null) {
        if (campo === 'nome') throw new BadRequestException('nome invalido');
        novos[campo] = null;
        continue;
      }
      novos[campo] = this.cifrar(
        escritorioId,
        pessoaId,
        campo,
        validarCampo(campo, valor),
      );
    }
    const { count } = await tx.pessoa.updateMany({
      where: { id: pessoaId, escritorioId },
      // O cast vale porque o guard acima garante que nome nunca chega null aqui.
      data: novos as Prisma.PessoaUpdateManyMutationInput,
    });
    if (count !== 1) throw new NotFoundException('nao encontrado');
  }

  async ler(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
  ): Promise<DadosPessoa> {
    const linha = await tx.pessoa.findFirst({
      where: { id: pessoaId, escritorioId },
      select: SELECAO_LEITURA,
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    const dados: DadosPessoa = {
      id: linha.id,
      nome: this.decifrar(escritorioId, linha.id, 'nome', linha.nome),
    };
    for (const campo of CAMPOS_CANDIDATO) {
      const valor = linha[campo];
      if (valor !== null) {
        dados[campo] = this.decifrar(escritorioId, linha.id, campo, valor);
      }
    }
    return dados;
  }

  // So o nome, de varias pessoas, numa consulta. A busca usa este caminho: nao decifra os outros campos.
  async lerNomes(
    tx: Tx,
    escritorioId: string,
    pessoaIds: string[],
  ): Promise<Map<string, string>> {
    const linhas = await tx.pessoa.findMany({
      where: { escritorioId, id: { in: pessoaIds } },
      select: { id: true, nome: true },
    });
    return new Map(
      linhas.map((l) => [
        l.id,
        this.decifrar(escritorioId, l.id, 'nome', l.nome),
      ]),
    );
  }

  // Nome e CPF em claro para o holerite. So essas duas colunas saem do banco; o resto nao e lido.
  async dadosParaHolerite(
    tx: Tx,
    escritorioId: string,
    pessoaId: string,
  ): Promise<DadosParaHolerite> {
    const linha = await tx.pessoa.findFirst({
      where: { id: pessoaId, escritorioId },
      select: { id: true, nome: true, cpf: true },
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    return {
      nome: this.decifrar(escritorioId, linha.id, 'nome', linha.nome),
      cpf:
        linha.cpf === null
          ? null
          : this.decifrar(escritorioId, linha.id, 'cpf', linha.cpf),
    };
  }

  // Decifra so o nome de uma pessoa (listagens que nao precisam dos outros campos).
  decifrarNome(escritorioId: string, pessoaId: string, valor: string): string {
    return this.decifrar(escritorioId, pessoaId, 'nome', valor);
  }

  // Le as mais recentes (teto de LIMITE_LIDAS), decifra o nome e filtra. Termo vazio acha todas.
  buscar(escritorioId: string, termo: string): Promise<PessoaResumo[]> {
    const alvo = normalizarParaBusca(termo);
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.pessoa.findMany({
        where: { escritorioId },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: LIMITE_LIDAS,
        select: { id: true, nome: true },
      });
      const achados: PessoaResumo[] = [];
      for (const linha of linhas) {
        if (achados.length === LIMITE_RESULTADOS) break;
        const nome = this.decifrar(escritorioId, linha.id, 'nome', linha.nome);
        if (normalizarParaBusca(nome).includes(alvo)) {
          achados.push({ id: linha.id, nome });
        }
      }
      return achados;
    });
  }

  private cifrar(
    escritorioId: string,
    pessoaId: string,
    campo: CampoCifrado,
    valor: string,
  ): string {
    return this.criptografia.cifrar(
      escritorioId,
      valor,
      aadDaPessoa(campo, pessoaId, escritorioId),
    );
  }

  private decifrar(
    escritorioId: string,
    pessoaId: string,
    campo: CampoCifrado,
    valor: string,
  ): string {
    return this.criptografia.decifrar(
      escritorioId,
      valor,
      aadDaPessoa(campo, pessoaId, escritorioId),
    );
  }
}

// Dados do candidato completos: os cinco campos preenchidos (o nome e sempre gravado).
export function dadosPreenchidos(dados: DadosPessoa): boolean {
  return CAMPOS_CANDIDATO.every((campo) => (dados[campo] ?? '') !== '');
}
