import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EstadoCompetencia, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
import { lerMestreParaMotor } from './mestre-motor';
import { mesesDoVinculo } from './meses-folha';
import { MestresService } from './mestres.service';
import { RELOGIO } from './relogio';
import { accruedDecimo } from './regras/decimo';
import type { LancarParcelaDecimoDto, ProgressaoDecimoDto } from './decimo-dto';
import { TabelasFolhaService } from './tabelas-folha.service';
import { salarioNaData } from './salario-vigente';
import { arredondarFracao } from './regras/valores';
import { descontosIsolados } from './regras/tributacao-isolada';

type Tx = Prisma.TransactionClient;

// O que cada vínculo tem de 13º no ano, lido das competências FECHADAS (task 13).
type ItemProgressao = {
  vinculoId: string;
  avos: number;
  valor: number;
  pendencias: number[];
  erro: string | null;
};

type ParcelaLancada = {
  id: string;
  vinculoId: string;
  ano: number;
  parcela: number;
  avos: number;
  valorBruto: number;
  valorParcela: number;
  inss: number;
  irrf: number;
  liquido: number;
  criadoEm: Date;
};

// 13º fora da folha do mês. Nada aqui toca competência: avos e médias vêm das linhas gravadas
// e fechadas; a parcela lançada é um evento próprio (EventoDecimoTerceiro), imutável.
@Injectable()
export class DecimoService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly mestres: MestresService,
    private readonly tabelas: TabelasFolhaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: () => Date,
  ) {}

  async progressao(
    tx: Tx,
    ator: Ator,
    dto: ProgressaoDecimoDto,
  ): Promise<{
    empresaClienteId: string;
    ano: number;
    itens: ItemProgressao[];
  }> {
    const { escritorioId } = ator;
    await this.exigirEmpresa(tx, escritorioId, dto.empresaClienteId);
    const vinculos = await tx.vinculo.findMany({
      where: {
        escritorioId,
        empresaClienteId: dto.empresaClienteId,
        dataAdmissao: { lte: new Date(Date.UTC(dto.ano, 11, 31)) },
        OR: [
          { dataDesligamento: null },
          { dataDesligamento: { gte: new Date(Date.UTC(dto.ano, 0, 1)) } },
        ],
      },
      orderBy: { id: 'asc' },
      select: { id: true, dataAdmissao: true, dataDesligamento: true },
    });
    const hoje = diaCivil(this.relogio());
    const itens: ItemProgressao[] = [];
    for (const vinculo of vinculos) {
      const meses = await mesesDoVinculo(tx, {
        escritorioId,
        empresaClienteId: dto.empresaClienteId,
        vinculoId: vinculo.id,
        admissao: diaCivil(vinculo.dataAdmissao),
        desligamento: vinculo.dataDesligamento
          ? diaCivil(vinculo.dataDesligamento)
          : null,
        ano: dto.ano,
        estados: [EstadoCompetencia.FECHADA],
      });
      if (meses.length === 0) continue;
      try {
        const salarioCentavos = await salarioNaData(
          this.mestres,
          tx,
          escritorioId,
          vinculo.id,
          hoje,
        );
        const apurado = accruedDecimo({ salarioCentavos, meses });
        itens.push({
          vinculoId: vinculo.id,
          avos: apurado.avos,
          valor: apurado.valor,
          pendencias: apurado.pendencias,
          erro: null,
        });
      } catch (erro) {
        if (
          erro instanceof NotFoundException ||
          erro instanceof UnprocessableEntityException
        ) {
          itens.push({
            vinculoId: vinculo.id,
            avos: 0,
            valor: 0,
            pendencias: [],
            erro: erro.message,
          });
        } else {
          throw erro;
        }
      }
    }
    await this.auditoria.registrar(tx, ator, 'LEU', 'CompetenciaFolha');
    return { empresaClienteId: dto.empresaClienteId, ano: dto.ano, itens };
  }

  async parcelas(
    tx: Tx,
    ator: Ator,
    dto: ProgressaoDecimoDto,
  ): Promise<{
    empresaClienteId: string;
    ano: number;
    itens: ParcelaLancada[];
  }> {
    const { escritorioId } = ator;
    await this.exigirEmpresa(tx, escritorioId, dto.empresaClienteId);
    const itens = await tx.eventoDecimoTerceiro.findMany({
      where: {
        escritorioId,
        empresaClienteId: dto.empresaClienteId,
        ano: dto.ano,
      },
      orderBy: [{ vinculoId: 'asc' }, { parcela: 'asc' }],
      select: {
        id: true,
        vinculoId: true,
        ano: true,
        parcela: true,
        avos: true,
        valorBruto: true,
        valorParcela: true,
        inss: true,
        irrf: true,
        liquido: true,
        criadoEm: true,
      },
    });
    await this.auditoria.registrar(tx, ator, 'LEU', 'EventoDecimoTerceiro');
    return { empresaClienteId: dto.empresaClienteId, ano: dto.ano, itens };
  }

  async lancar(
    tx: Tx,
    ator: Ator,
    dto: LancarParcelaDecimoDto,
  ): Promise<{
    id: string;
    vinculoId: string;
    ano: number;
    parcela: number;
    avos: number;
    valorBruto: number;
    valorParcela: number;
    inss: number;
    irrf: number;
    liquido: number;
  }> {
    const { escritorioId } = ator;
    const [vinculo] = await tx.$queryRaw<
      {
        id: string;
        empresaClienteId: string;
        dataAdmissao: Date;
        dataDesligamento: Date | null;
      }[]
    >`
      SELECT "id", "empresaClienteId", "dataAdmissao", "dataDesligamento"
      FROM "Vinculo"
      WHERE "id" = ${dto.vinculoId} AND "escritorioId" = ${escritorioId}
      FOR NO KEY UPDATE
    `;
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    const primeira =
      dto.parcela === 2
        ? await tx.eventoDecimoTerceiro.findUnique({
            where: {
              escritorioId_vinculoId_ano_parcela: {
                escritorioId,
                vinculoId: vinculo.id,
                ano: dto.ano,
                parcela: 1,
              },
            },
            select: { valorParcela: true },
          })
        : null;
    if (dto.parcela === 2 && primeira === null) {
      throw new UnprocessableEntityException(
        'primeira parcela do decimo nao lancada',
      );
    }
    const mestre = await lerMestreParaMotor(
      tx,
      this.criptografia,
      escritorioId,
      vinculo.id,
    );
    if (!mestre) throw new NotFoundException('mestre nao encontrado');
    const meses = await mesesDoVinculo(tx, {
      escritorioId,
      empresaClienteId: vinculo.empresaClienteId,
      vinculoId: vinculo.id,
      admissao: diaCivil(vinculo.dataAdmissao),
      desligamento: vinculo.dataDesligamento
        ? diaCivil(vinculo.dataDesligamento)
        : null,
      ano: dto.ano,
      estados: [EstadoCompetencia.FECHADA],
    });
    const hoje = diaCivil(this.relogio());
    try {
      const salarioCentavos = await salarioNaData(
        this.mestres,
        tx,
        escritorioId,
        vinculo.id,
        hoje,
      );
      const apurado = accruedDecimo({ salarioCentavos, meses });
      if (apurado.pendencias.length) {
        throw new UnprocessableEntityException(
          'decimo com meses sem dado de variaveis',
        );
      }
      const tabelas = await this.tabelas.resolver(tx, { ano: dto.ano, mes: 1 });
      const dependentesIrrf = mestre.dependentes.filter(
        (d) => d.tipo === 'IRRF',
      ).length;
      const valorParcela =
        primeira === null
          ? arredondarFracao(BigInt(apurado.valor), 2n)
          : apurado.valor - primeira.valorParcela;
      if (valorParcela < 0) {
        throw new UnprocessableEntityException(
          'primeira parcela do decimo superior ao total apurado',
        );
      }
      const { inss, irrf } =
        dto.parcela === 1
          ? { inss: 0, irrf: 0 }
          : descontosIsolados(apurado.valor, dependentesIrrf, tabelas);
      const criado = await tx.eventoDecimoTerceiro.create({
        data: {
          escritorioId,
          empresaClienteId: vinculo.empresaClienteId,
          vinculoId: vinculo.id,
          ano: dto.ano,
          parcela: dto.parcela,
          avos: apurado.avos,
          valorBruto: apurado.valor,
          valorParcela,
          inss,
          irrf,
          liquido: valorParcela - inss - irrf,
          criadoPorId: ator.usuarioId,
        },
        select: {
          id: true,
          vinculoId: true,
          ano: true,
          parcela: true,
          avos: true,
          valorBruto: true,
          valorParcela: true,
          inss: true,
          irrf: true,
          liquido: true,
        },
      });
      await this.auditoria.registrar(
        tx,
        ator,
        'CRIOU',
        'EventoDecimoTerceiro',
        criado.id,
      );
      return criado;
    } catch (erro) {
      if (
        erro instanceof Prisma.PrismaClientKnownRequestError &&
        erro.code === 'P2002'
      ) {
        throw new ConflictException('decimo ja lancado');
      }
      if (erro instanceof HttpException) throw erro;
      throw new UnprocessableEntityException(
        erro instanceof Error ? erro.message : 'decimo invalido',
      );
    }
  }

  private async exigirEmpresa(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
  ): Promise<void> {
    const empresa = await tx.empresaCliente.findUnique({
      where: { id_escritorioId: { id: empresaClienteId, escritorioId } },
      select: { id: true },
    });
    if (!empresa) throw new NotFoundException('empresa nao encontrada');
  }
}
