import {
  HttpException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EstadoCompetencia, Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { type Ator } from '../comum/ator';
import { diaCivil } from '../comum/datas';
import type { RescisaoDto } from './rescisoes-dto';
import { lerMestreParaMotor } from './mestre-motor';
import { anosCompletosDe, mesesDoVinculo } from './meses-folha';
import { MestresService } from './mestres.service';
import {
  calcularRescisao,
  type EntradaRescisaoCompleta,
  type ResultadoRescisao,
} from './regras/rescisao';
import { TabelasFolhaService } from './tabelas-folha.service';
import { salarioNaData } from './salario-vigente';

type Tx = Prisma.TransactionClient;

type Montagem = {
  entrada: EntradaRescisaoCompleta;
  empresaClienteId: string;
};

// Rescisão calculada pela folha (task 13). Simular não grava; gravar grava o snapshot e NAO
// desliga ninguém — dataDesligamento do vínculo continua sendo cuidado pelo módulo Pessoas.
// Meses do ano: linhas CALCULADAS ou FECHADAS dão as variáveis; mês do desligamento sem linha
// entra sem dado e a regra bloqueia — obriga a fechar a folha do mês antes de rescindir.
@Injectable()
export class RescisoesService {
  constructor(
    private readonly auditoria: AuditoriaService,
    private readonly mestres: MestresService,
    private readonly tabelas: TabelasFolhaService,
    private readonly criptografia: CriptografiaService,
  ) {}

  async simular(
    tx: Tx,
    ator: Ator,
    dto: RescisaoDto,
  ): Promise<ResultadoRescisao> {
    const { entrada } = await this.montar(tx, ator, dto);
    return this.calcular(entrada);
  }

  async criar(
    tx: Tx,
    ator: Ator,
    dto: RescisaoDto,
  ): Promise<{
    id: string;
    tipo: string;
    dataDesligamento: string;
    resultado: ResultadoRescisao;
  }> {
    const { escritorioId } = ator;
    const { entrada, empresaClienteId } = await this.montar(tx, ator, dto);
    const resultado = this.calcular(entrada);
    // O snapshot guarda a entrada aberta (sem mestre/tabelas/dependentes, que são peso e
    // dado alheio no JSON): é o que permite auditar depois o que foi calculado com quê.
    const {
      salarioCentavos,
      saldoSalariosDias,
      anosCompletosDeVinculo,
      feriasVencidasDias,
      feriasVencidasForaDoConcessivo,
      avosFeriasProporcionais,
      saldoFgtsCentavos,
      meses,
    } = entrada;
    const entradaAberta = {
      salarioCentavos,
      saldoSalariosDias,
      anosCompletosDeVinculo,
      feriasVencidasDias,
      feriasVencidasForaDoConcessivo,
      avosFeriasProporcionais,
      saldoFgtsCentavos,
      meses,
    };
    const gravado = await tx.rescisaoCalculo.create({
      data: {
        escritorioId,
        empresaClienteId,
        vinculoId: dto.vinculoId,
        tipo: dto.tipo,
        dataDesligamento: new Date(`${dto.dataDesligamento}T00:00:00Z`),
        resultado: { aviso: dto.aviso, entrada: entradaAberta, resultado },
        criadoPorId: ator.usuarioId,
      },
      select: { id: true },
    });
    await this.auditoria.registrar(
      tx,
      ator,
      'CRIOU',
      'RescisaoCalculo',
      gravado.id,
    );
    return {
      id: gravado.id,
      tipo: dto.tipo,
      dataDesligamento: dto.dataDesligamento,
      resultado,
    };
  }

  private calcular(entrada: EntradaRescisaoCompleta): ResultadoRescisao {
    try {
      return calcularRescisao(entrada);
    } catch (erro) {
      if (erro instanceof HttpException) throw erro;
      throw new UnprocessableEntityException(
        erro instanceof Error ? erro.message : 'dados da rescisao invalidos',
      );
    }
  }

  private async montar(
    tx: Tx,
    ator: Ator,
    dto: RescisaoDto,
  ): Promise<Montagem> {
    const { escritorioId } = ator;
    const desligamento = new Date(`${dto.dataDesligamento}T00:00:00Z`);
    if (
      Number.isNaN(desligamento.getTime()) ||
      diaCivil(desligamento) !== dto.dataDesligamento
    ) {
      throw new UnprocessableEntityException('data de desligamento invalida');
    }
    const vinculo = await tx.vinculo.findFirst({
      where: { id: dto.vinculoId, escritorioId },
      select: { id: true, empresaClienteId: true, dataAdmissao: true },
    });
    if (!vinculo) throw new NotFoundException('vinculo nao encontrado');
    const admissao = diaCivil(vinculo.dataAdmissao);
    if (dto.dataDesligamento < admissao) {
      throw new UnprocessableEntityException('desligamento antes da admissao');
    }
    const mestre = await lerMestreParaMotor(
      tx,
      this.criptografia,
      escritorioId,
      vinculo.id,
    );
    if (!mestre) throw new NotFoundException('mestre nao encontrado');
    const salarioCentavos = await salarioNaData(
      this.mestres,
      tx,
      escritorioId,
      vinculo.id,
      dto.dataDesligamento,
    );
    const meses = await mesesDoVinculo(tx, {
      escritorioId,
      empresaClienteId: vinculo.empresaClienteId,
      vinculoId: vinculo.id,
      admissao,
      desligamento: dto.dataDesligamento,
      ano: Number(dto.dataDesligamento.slice(0, 4)),
      estados: [EstadoCompetencia.CALCULADA, EstadoCompetencia.FECHADA],
      ateMes: Number(dto.dataDesligamento.slice(5, 7)),
    });
    const tabelas = await this.tabelas.resolver(tx, {
      ano: Number(dto.dataDesligamento.slice(0, 4)),
      mes: Number(dto.dataDesligamento.slice(5, 7)),
    });
    return {
      empresaClienteId: vinculo.empresaClienteId,
      entrada: {
        tipo: dto.tipo,
        aviso: dto.aviso,
        salarioCentavos,
        saldoSalariosDias: dto.saldoSalariosDias,
        anosCompletosDeVinculo: anosCompletosDe(admissao, dto.dataDesligamento),
        feriasVencidasDias: dto.feriasVencidasDias,
        feriasVencidasForaDoConcessivo: dto.feriasVencidasForaDoConcessivo,
        avosFeriasProporcionais: dto.avosFeriasProporcionais,
        saldoFgtsCentavos: dto.saldoFgtsCentavos,
        meses,
        mestre: mestre.mestre,
        tabelas,
        dependentes: mestre.dependentes,
      },
    };
  }
}
