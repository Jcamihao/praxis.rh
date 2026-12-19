import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { normalizarParaBusca } from '../comum/normalizar-busca';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CAMPOS_EDITAVEIS } from './campos';
import {
  AtualizarPessoaDto,
  ListarPessoasDto,
  type SituacaoPessoa,
} from './dto';
import {
  type CamposPessoa,
  PessoasService,
  type PessoaResumo,
} from './pessoas.service';
import { diaComoData } from './regras';
import { criterioDeLote, varrerPessoas } from './varrer-pessoas';
import {
  type ContagemVencimento,
  DocumentosVencendoService,
} from './documentos-vencendo.service';
import {
  SELECAO_VINCULO,
  vinculoParaDto,
  type VinculoDto,
} from './vinculo-dto';

type Tx = Prisma.TransactionClient;

export const TAMANHO_PAGINA = 50;

export type ListaPessoas = {
  itens: PessoaResumo[];
  total: number;
  pagina: number;
};

export type AdmissaoResumo = {
  id: string;
  cargo: string;
  status: string;
  dataInicio: string;
};

// Detalhe traz dado pessoal decifrado: nunca vai para log nem para auditoria.
export type DetalhePessoa = {
  id: string;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  endereco: string | null;
  telefone: string | null;
  vinculos: VinculoDto[];
  admissoes: AdmissaoResumo[];
  documentosVencimento: ContagemVencimento;
};

const SELECAO_ADMISSAO = {
  id: true,
  cargo: true,
  status: true,
  dataInicio: true,
} as const;

// Filtro de situacao sobre os vinculos (a situacao e da pessoa, no escopo da empresa, se houver).
// ATIVO: tem vinculo ativo. DESLIGADO: tem vinculo e nenhum ativo. TODOS: sem filtro (com empresa, quem tem vinculo nela).
export function filtroSituacao(
  situacao: SituacaoPessoa,
  empresaClienteId: string | undefined,
  agora: Date,
): Prisma.PessoaWhereInput {
  const naEmpresa = empresaClienteId ? { empresaClienteId } : {};
  const hoje = diaComoData(hojeEmSaoPaulo(agora));
  const ativo = {
    ...naEmpresa,
    OR: [{ dataDesligamento: null }, { dataDesligamento: { gte: hoje } }],
  };
  if (situacao === 'ATIVO') return { vinculos: { some: ativo } };
  if (situacao === 'DESLIGADO') {
    return {
      AND: [{ vinculos: { some: naEmpresa } }, { vinculos: { none: ativo } }],
    };
  }
  return empresaClienteId ? { vinculos: { some: naEmpresa } } : {};
}

// Campos de texto enviados no PATCH. Ausente = nao mexe; null explicito limpa; texto troca.
function camposEnviados(dto: AtualizarPessoaDto): CamposPessoa {
  const campos: CamposPessoa = {};
  for (const campo of CAMPOS_EDITAVEIS) {
    if (dto[campo] !== undefined) campos[campo] = dto[campo] ?? null;
  }
  return campos;
}

// Cadastro da pessoa: listar, consultar (com LEU na auditoria) e corrigir. Escritorio sempre do token.
@Injectable()
export class PessoasCadastroService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pessoas: PessoasService,
    private readonly vencimentos: DocumentosVencendoService,
  ) {}

  // So o nome sai decifrado. Filtra pela busca depois de decifrar (cifra nao permite filtrar no banco).
  // Varre ate o teto de leitura (varrer-pessoas.ts): sem limite de resultados, porque o total e a
  // paginacao dependem de todos os casos.
  async listar(
    escritorioId: string,
    consulta: ListarPessoasDto,
  ): Promise<ListaPessoas> {
    const agora = new Date();
    const situacao = consulta.situacao ?? 'TODOS';
    const pagina = consulta.pagina ?? 1;
    const alvo = normalizarParaBusca(consulta.busca ?? '');
    const casados = await this.tenant.run(escritorioId, (tx) =>
      varrerPessoas<PessoaResumo>({
        lerLote: (cursor, tamanho) =>
          tx.pessoa.findMany({
            where: {
              escritorioId,
              ...filtroSituacao(situacao, consulta.empresaClienteId, agora),
            },
            ...criterioDeLote(cursor, tamanho),
            select: { id: true, nome: true },
          }),
        casa: (linha) => {
          const nome = this.pessoas.decifrarNome(
            escritorioId,
            linha.id,
            linha.nome,
          );
          return normalizarParaBusca(nome).includes(alvo)
            ? { id: linha.id, nome }
            : null;
        },
      }),
    );
    const achados = casados.sort(
      (a, b) =>
        normalizarParaBusca(a.nome).localeCompare(
          normalizarParaBusca(b.nome),
        ) || a.id.localeCompare(b.id),
    );
    const inicio = (pagina - 1) * TAMANHO_PAGINA;
    return {
      itens: achados.slice(inicio, inicio + TAMANHO_PAGINA),
      total: achados.length,
      pagina,
    };
  }

  // Leitura de dado pessoal: grava LEU na mesma transacao. Sem a pessoa do escritorio = 404.
  obter(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<DetalhePessoa> {
    const agora = new Date();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const detalhe = await this.detalhe(tx, escritorioId, id, agora);
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'LEU',
          'Pessoa',
          id,
        );
        return detalhe;
      },
      { usuarioId },
    );
  }

  // Idempotente: o mesmo corpo aplicado de novo devolve o mesmo resultado.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: AtualizarPessoaDto,
  ): Promise<DetalhePessoa> {
    const campos = camposEnviados(dto);
    if (Object.keys(campos).length === 0) {
      throw new BadRequestException('nada para alterar');
    }
    const agora = new Date();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await this.pessoas.atualizarCampos(tx, escritorioId, id, campos);
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'Pessoa',
          id,
        );
        return this.detalhe(tx, escritorioId, id, agora);
      },
      { usuarioId },
    );
  }

  // Dados decifrados + vinculos + admissoes da pessoa, dentro da transacao de quem chama.
  private async detalhe(
    tx: Tx,
    escritorioId: string,
    id: string,
    agora: Date,
  ): Promise<DetalhePessoa> {
    const dados = await this.pessoas.ler(tx, escritorioId, id);
    const vinculos = await tx.vinculo.findMany({
      where: { escritorioId, pessoaId: id },
      orderBy: [{ dataAdmissao: 'desc' }, { id: 'asc' }],
      select: SELECAO_VINCULO,
    });
    const admissoes = await tx.admissao.findMany({
      where: { escritorioId, pessoaId: id },
      orderBy: [{ criadoEm: 'desc' }, { id: 'asc' }],
      select: SELECAO_ADMISSAO,
    });
    const documentosVencimento = await this.vencimentos.contagemDaPessoa(
      tx,
      escritorioId,
      id,
      agora,
    );
    return {
      id: dados.id,
      nome: dados.nome,
      cpf: dados.cpf ?? null,
      rg: dados.rg ?? null,
      nascimento: dados.nascimento ?? null,
      endereco: dados.endereco ?? null,
      telefone: dados.telefone ?? null,
      vinculos: vinculos.map((v) => vinculoParaDto(v, agora)),
      admissoes: admissoes.map((a) => ({
        id: a.id,
        cargo: a.cargo,
        status: a.status,
        dataInicio: diaCivil(a.dataInicio),
      })),
      documentosVencimento,
    };
  }
}
