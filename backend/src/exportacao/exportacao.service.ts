import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { type StatusAdmissao } from '../admissoes/estado-admissao';
import { travarAdmissao } from '../admissoes/trava-admissao';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PessoasService, type DadosPessoa } from '../pessoas/pessoas.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { gerarCsvAdmissao, type LinhaExportacao } from './csv-admissao';
import { LimiteExportacao } from './limite-exportacao';

type Tx = Prisma.TransactionClient;
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
type AdmissaoComEmpresa = {
  cargo: string;
  dataInicio: Date;
  pessoaId: string;
  empresa: { nome: string };
};

export type ExportacaoAdmissao = { csv: string; nomeArquivo: string };

const STATUS_EXPORTAVEIS: readonly StatusAdmissao[] = ['COMPLETA', 'EXPORTADA'];
const MENSAGEM_NAO_COMPLETA = 'admissao nao esta completa';

const SELECAO_ADMISSAO = {
  cargo: true,
  dataInicio: true,
  pessoaId: true,
  empresa: { select: { nome: true } },
} as const;

function montarLinha(
  admissao: AdmissaoComEmpresa,
  pessoa: DadosPessoa,
): LinhaExportacao {
  return {
    empresa: admissao.empresa.nome,
    nome: pessoa.nome,
    cpf: pessoa.cpf ?? '',
    rg: pessoa.rg ?? '',
    nascimento: pessoa.nascimento ?? '',
    endereco: pessoa.endereco ?? '',
    telefone: pessoa.telefone ?? '',
    cargo: admissao.cargo,
    dataInicio: diaCivil(admissao.dataInicio),
  };
}

@Injectable()
export class ExportacaoService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pessoas: PessoasService,
    private readonly limite: LimiteExportacao,
  ) {}

  // O arquivo so sai depois do COMMIT: a marca e a auditoria estao na mesma transacao da leitura.
  async exportar(ator: Ator, admissaoId: string): Promise<ExportacaoAdmissao> {
    this.limite.contar(ator.usuarioId);
    const csv = await this.tenant.run(
      ator.escritorioId,
      (tx) => this.exportarNaTransacao(tx, ator, admissaoId),
      { usuarioId: ator.usuarioId },
    );
    return { csv, nomeArquivo: `admissao-${admissaoId}.csv` };
  }

  private async exportarNaTransacao(
    tx: Tx,
    ator: Ator,
    admissaoId: string,
  ): Promise<string> {
    const status = await travarAdmissao(tx, ator.escritorioId, admissaoId);
    if (!STATUS_EXPORTAVEIS.includes(status)) {
      throw new ConflictException(MENSAGEM_NAO_COMPLETA);
    }
    const admissao = await this.lerAdmissao(tx, ator.escritorioId, admissaoId);
    const pessoa = await this.pessoas.ler(
      tx,
      ator.escritorioId,
      admissao.pessoaId,
    );
    const csv = gerarCsvAdmissao(montarLinha(admissao, pessoa));
    if (status === 'COMPLETA') {
      await this.marcarExportada(tx, ator, admissaoId);
    }
    await this.auditoria.registrar(tx, ator, 'EXPOROU', 'Admissao', admissaoId);
    return csv;
  }

  private async lerAdmissao(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
  ): Promise<AdmissaoComEmpresa> {
    const linha = await tx.admissao.findFirst({
      where: { id: admissaoId, escritorioId },
      select: SELECAO_ADMISSAO,
    });
    if (!linha?.empresa) throw new NotFoundException('nao encontrado');
    return linha;
  }

  // So transita a partir de COMPLETA. Se a condicao nao casar (outra exportacao ganhou), 409 sem segunda marca.
  private async marcarExportada(
    tx: Tx,
    ator: Ator,
    admissaoId: string,
  ): Promise<void> {
    const { count } = await tx.admissao.updateMany({
      where: {
        id: admissaoId,
        escritorioId: ator.escritorioId,
        status: 'COMPLETA',
      },
      data: {
        status: 'EXPORTADA',
        exportadoEm: new Date(),
        exportadoPorId: ator.usuarioId,
      },
    });
    if (count !== 1) throw new ConflictException(MENSAGEM_NAO_COMPLETA);
  }
}
