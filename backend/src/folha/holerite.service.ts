import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { Ator } from '../comum/ator';
import { PessoasService } from '../pessoas/pessoas.service';
import { VinculosLeituraService } from '../pessoas/vinculos-leitura.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { formatarCnpj, mascararCpf } from './holerite-documentos';
import { montarHolerite } from './holerite-mapa';
import {
  HoleriteInvalidoError,
  MENSAGEM_HOLERITE_INVALIDO,
  validarHolerite,
} from './pdf/holerite-validacao';
import type { HoleriteJson } from './pdf/holerite-tipos';
import { pdfHolerite } from './pdf/holerite-pdf';

type Tx = Prisma.TransactionClient;

const ESTADOS_COM_CALCULO = ['CALCULADA', 'FECHADA'] as const;

// Holerite de uma linha da folha. Leitura e LEU na mesma transacao: se a trilha falhar, nada sai.
@Injectable()
export class HoleriteService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pessoas: PessoasService,
    private readonly vinculos: VinculosLeituraService,
  ) {}

  abrir(ator: Ator, linhaId: string): Promise<HoleriteJson> {
    return this.tenant.run(
      ator.escritorioId,
      async (tx) => {
        const holerite = await this.montar(tx, ator.escritorioId, linhaId);
        await this.auditoria.registrar(tx, ator, 'LEU', 'FolhaLinha', linhaId);
        return holerite;
      },
      { usuarioId: ator.usuarioId },
    );
  }

  async pdf(
    ator: Ator,
    linhaId: string,
  ): Promise<{ bytes: Buffer; nomeArquivo: string }> {
    const holerite = await this.abrir(ator, linhaId);
    return {
      bytes: pdfHolerite(holerite),
      nomeArquivo: `holerite-${holerite.competencia}-${linhaId.slice(0, 8)}.pdf`,
    };
  }

  private async montar(
    tx: Tx,
    escritorioId: string,
    linhaId: string,
  ): Promise<HoleriteJson> {
    const linha = await tx.folhaLinha.findFirst({
      where: { id: linhaId, escritorioId },
      select: {
        vinculoId: true,
        liquido: true,
        baseInss: true,
        baseIrrf: true,
        baseFgts: true,
        competencia: {
          select: {
            ano: true,
            mes: true,
            estado: true,
            empresa: { select: { nome: true, cnpj: true } },
          },
        },
        vinculo: { select: { pessoaId: true } },
        verbas: { select: { codigo: true, evento: true, valor: true } },
      },
    });
    if (!linha) throw new NotFoundException('linha nao encontrada');
    const { competencia } = linha;
    if (
      !(ESTADOS_COM_CALCULO as readonly string[]).includes(competencia.estado)
    ) {
      throw new ConflictException('competencia sem calculo');
    }
    const pessoa = await this.pessoas.dadosParaHolerite(
      tx,
      escritorioId,
      linha.vinculo.pessoaId,
    );
    const cpfMascarado = mascararCpf(pessoa.cpf);
    const cnpj = formatarCnpj(competencia.empresa.cnpj);
    if (cpfMascarado === null || cnpj === null) {
      throw new UnprocessableEntityException(MENSAGEM_HOLERITE_INVALIDO);
    }
    const naData = await this.vinculos.valoresNaData(
      tx,
      escritorioId,
      linha.vinculoId,
      ultimoDiaDoMes(competencia.ano, competencia.mes),
    );
    const holerite = montarHolerite({
      competencia: { ano: competencia.ano, mes: competencia.mes },
      estado: competencia.estado === 'FECHADA' ? 'FECHADA' : 'CALCULADA',
      empresa: { nome: competencia.empresa.nome, cnpj },
      empregado: { nome: pessoa.nome, cpfMascarado, cargo: naData.cargo },
      liquido: linha.liquido,
      bases: {
        inss: linha.baseInss,
        irrf: linha.baseIrrf,
        fgts: linha.baseFgts,
      },
      verbas: linha.verbas,
    });
    return validadoOuRecusado(holerite);
  }
}

function validadoOuRecusado(holerite: HoleriteJson): HoleriteJson {
  try {
    validarHolerite(holerite);
  } catch (erro) {
    if (erro instanceof HoleriteInvalidoError) {
      throw new UnprocessableEntityException(MENSAGEM_HOLERITE_INVALIDO);
    }
    throw erro;
  }
  return holerite;
}

function ultimoDiaDoMes(ano: number, mes: number): string {
  const dia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
