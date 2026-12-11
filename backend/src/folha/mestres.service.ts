import {
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../criptografia/criptografia.service';
import { diaCivil } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { gravarFolha } from './gravacao-folha';
import { DependenteDto, GravarMestreDto, PencaoDto } from './mestre-dto';
import { RELOGIO, type Relogio } from './relogio';

// Mestre de folha: o cadastro que o motor le (design, secao 6). Regras deste service:
// - PUT upserta o mestre do vinculo e AUDITA (CRIOU/ALTEROU); leitura de mestre alheio audita LEU.
// - Salario e historico por vigencia: nunca sobrescreve; PUT fecha a aberta no dia anterior.
// - Cifragem com AAD canônico por linha: salario, pencao, dados bancarios, nome/CPF de dependente.
// - DELETE nao existe: vigencia e dependente se encerram com `ate` (historico e auditavel).
type Tx = Prisma.TransactionClient;
type ColunaDeducao = 'vtValorCentavos' | 'beneficioValorCentavos';
type MestreComplet = Prisma.MestreFolhaGetPayload<{
  include: { salarios: true; dependentes: true };
}>;

export type VigenciaSalarial = {
  id: string;
  desde: string;
  ate: string | null;
  valorCentavos: number;
};

export type DependentePublico = {
  id: string;
  nome: string;
  cpf: string;
  paraIrrf: boolean;
  paraSalarioFamilia: boolean;
  desde: string;
  ate: string | null;
};

export type MestrePublico = {
  id: string;
  vinculoId: string;
  cbo: string;
  sindicato: string | null;
  minutosMensais: number;
  adicionalHe50Bps: number;
  adicionalHe100Bps: number;
  adicionalNoturnoBps: number;
  horaNoturnaMinutos: number;
  noturnoDas: string;
  noturnoAte: string;
  limiteHeMensalMinutos: number | null;
  insalubridadeBps: number | null;
  periculosidadeBps: number | null;
  pencao: {
    tipo: 'PERCENTUAL' | 'FIXO';
    percentualBps?: number;
    valorCentavos?: number;
  } | null;
  dadosBancarios: { banco: string; agencia: string; conta: string } | null;
  vtValorCentavos: number | null;
  beneficioValorCentavos: number | null;
  convencaoFolhaId: string | null;
  salarios: VigenciaSalarial[];
  dependentes: DependentePublico[];
};

const dia = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const UM_DIA_MS = 86_400_000;

function validarPencao(pencao: PencaoDto): { valor: Record<string, unknown> } {
  const temPercentual = pencao.percentualBps !== undefined;
  const temFixo = pencao.valorCentavos !== undefined;
  const certo =
    pencao.tipo === 'PERCENTUAL'
      ? temPercentual && !temFixo
      : temFixo && !temPercentual;
  if (!certo) throw new UnprocessableEntityException('pencao invalida');
  return {
    valor:
      pencao.tipo === 'PERCENTUAL'
        ? { tipo: 'PERCENTUAL', percentualBps: pencao.percentualBps }
        : { tipo: 'FIXO', valorCentavos: pencao.valorCentavos },
  };
}

@Injectable()
export class MestresService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async obter(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
  ): Promise<MestrePublico> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const mestre = await tx.mestreFolha.findUnique({
          where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
          include: {
            salarios: { orderBy: { desde: 'asc' } },
            dependentes: {
              where: { ate: null },
              orderBy: { criadoEm: 'asc' },
            },
          },
        });
        if (!mestre) throw new NotFoundException('mestre nao encontrado');
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'LEU',
          'MestreFolha',
          mestre.id,
        );
        return this.publico(escritorioId, mestre);
      },
      { usuarioId },
    );
  }

  async gravar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    dto: GravarMestreDto,
  ): Promise<MestrePublico> {
    return gravarFolha(this.tenant, { escritorioId, usuarioId }, async (tx) => {
      // A cifra usa o id definitivo do mestre, inclusive na primeira gravação concorrente.
      const [vinculo] = await tx.$queryRaw<
        { dataAdmissao: Date; empresaClienteId: string }[]
      >`
          SELECT "dataAdmissao", "empresaClienteId"
          FROM "Vinculo"
          WHERE "id" = ${vinculoId} AND "escritorioId" = ${escritorioId}
          FOR NO KEY UPDATE
        `;
      if (!vinculo) throw new NotFoundException();

      if (typeof dto.convencaoFolhaId === 'string') {
        const convenio = await tx.convencaoFolha.findFirst({
          where: {
            id: dto.convencaoFolhaId,
            escritorioId,
            empresaClienteId: vinculo.empresaClienteId,
          },
          select: { id: true },
        });
        if (!convenio)
          throw new UnprocessableEntityException('convencao invalida');
      }

      const existente = await tx.mestreFolha.findUnique({
        where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
        select: { id: true },
      });
      const mestreId = existente?.id ?? randomUUID();

      const campos = {
        cbo: dto.cbo,
        sindicato: dto.sindicato,
        minutosMensais: dto.minutosMensais,
        adicionalHe50Bps: dto.adicionalHe50Bps,
        adicionalHe100Bps: dto.adicionalHe100Bps,
        adicionalNoturnoBps: dto.adicionalNoturnoBps,
        horaNoturnaMinutos: dto.horaNoturnaMinutos,
        noturnoDas: dto.noturnoDas,
        noturnoAte: dto.noturnoAte,
        limiteHeMensalMinutos: dto.limiteHeMensalMinutos,
        insalubridadeBps: dto.insalubridadeBps,
        periculosidadeBps: dto.periculosidadeBps,
        convencaoFolhaId: dto.convencaoFolhaId,
        vtValorCentavos: this.cifrarDeducao(
          escritorioId,
          mestreId,
          'vtValorCentavos',
          dto.vtValorCentavos,
        ),
        beneficioValorCentavos: this.cifrarDeducao(
          escritorioId,
          mestreId,
          'beneficioValorCentavos',
          dto.beneficioValorCentavos,
        ),
      };

      let pencao: string | null | undefined;
      if (dto.pencao !== undefined) {
        pencao =
          dto.pencao === null
            ? null
            : this.cifrarJson(
                escritorioId,
                'MestreFolha',
                'pencao',
                mestreId,
                validarPencao(dto.pencao).valor,
              );
      }
      let dadosBancarios: string | null | undefined;
      if (dto.dadosBancarios !== undefined) {
        dadosBancarios =
          dto.dadosBancarios === null
            ? null
            : this.cifrarJson(
                escritorioId,
                'MestreFolha',
                'dadosBancarios',
                mestreId,
                { ...dto.dadosBancarios },
              );
      }

      const mestre = await tx.mestreFolha.upsert({
        where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
        create: {
          id: mestreId,
          escritorioId,
          vinculoId,
          criadoPorId: usuarioId,
          ...campos,
          ...(pencao !== undefined && { pencao }),
          ...(dadosBancarios !== undefined && { dadosBancarios }),
        },
        update: {
          ...campos,
          ...(pencao !== undefined && { pencao }),
          ...(dadosBancarios !== undefined && { dadosBancarios }),
          atualizadoEm: this.relogio(),
        },
      });

      if (dto.salario)
        await this.gravarSalario(
          tx,
          escritorioId,
          mestre.id,
          vinculo.dataAdmissao,
          dto,
        );
      if (dto.dependentes) {
        await this.sincronizarDependentes(
          tx,
          escritorioId,
          mestre.id,
          dto.dependentes,
        );
      }

      await this.auditoria.registrar(
        tx,
        { escritorioId, usuarioId },
        existente ? 'ALTEROU' : 'CRIOU',
        'MestreFolha',
        mestre.id,
      );

      const completo = await tx.mestreFolha.findUniqueOrThrow({
        where: { id: mestre.id },
        include: {
          salarios: { orderBy: { desde: 'asc' } },
          dependentes: { where: { ate: null }, orderBy: { criadoEm: 'asc' } },
        },
      });
      return this.publico(escritorioId, completo);
    });
  }

  // Porta para o calculo (tasks 6-10): as vigencias que tocam a competencia, decifradas, em ordem.
  // Chama DENTRO da transacao do consumidor — nao abre tenant proprio.
  async salariosDaCompetencia(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    competencia: { ano: number; mes: number },
  ): Promise<{ desde: string; ate: string | null; valorCentavos: number }[]> {
    const primeiroDia = new Date(
      Date.UTC(competencia.ano, competencia.mes - 1, 1),
    );
    const ultimoDia = new Date(Date.UTC(competencia.ano, competencia.mes, 0));
    const mestre = await tx.mestreFolha.findUnique({
      where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
      include: {
        salarios: {
          where: {
            desde: { lte: ultimoDia },
            OR: [{ ate: null }, { ate: { gte: primeiroDia } }],
          },
          orderBy: { desde: 'asc' },
        },
      },
    });
    if (!mestre) throw new NotFoundException('mestre nao encontrado');
    if (mestre.salarios.length === 0) {
      throw new UnprocessableEntityException(
        'vinculo sem salario na competencia',
      );
    }
    return mestre.salarios.map((s) => ({
      desde: diaCivil(s.desde),
      ate: s.ate ? diaCivil(s.ate) : null,
      valorCentavos: Number(
        this.criptografia.decifrar(
          escritorioId,
          s.valorCifrado,
          aadDe('SalarioVigencia', 'valorCifrado', s.id, escritorioId),
        ),
      ),
    }));
  }

  private async gravarSalario(
    tx: Tx,
    escritorioId: string,
    mestreId: string,
    dataAdmissao: Date,
    dto: GravarMestreDto,
  ): Promise<void> {
    const salario = dto.salario!;
    const desde = dia(salario.desde);
    if (desde < dataAdmissao) {
      throw new UnprocessableEntityException(
        'salario desde anterior a admissao',
      );
    }
    const mesma = await tx.salarioVigencia.findFirst({
      where: { mestreId, desde },
    });
    const cifradoPara = (id: string): string =>
      this.criptografia.cifrar(
        escritorioId,
        String(salario.valorCentavos),
        aadDe('SalarioVigencia', 'valorCifrado', id, escritorioId),
      );
    if (mesma) {
      // PUT idempotente (e a reabertura da vigencia com o mesmo desde): corrige o valor.
      await tx.salarioVigencia.update({
        where: { id: mesma.id },
        data: { valorCifrado: cifradoPara(mesma.id), ate: null },
      });
      return;
    }
    const aberta = await tx.salarioVigencia.findFirst({
      where: { mestreId, ate: null },
      orderBy: { desde: 'desc' },
    });
    if (aberta && salario.desde < diaCivil(aberta.desde)) {
      throw new UnprocessableEntityException(
        'salario nao pode retroagir antes da vigencia aberta',
      );
    }
    if (aberta) {
      await tx.salarioVigencia.update({
        where: { id: aberta.id },
        data: { ate: new Date(desde.getTime() - UM_DIA_MS) },
      });
    }
    const id = randomUUID();
    await tx.salarioVigencia.create({
      data: {
        id,
        escritorioId,
        mestreId,
        desde,
        valorCifrado: cifradoPara(id),
      },
    });
  }

  private async sincronizarDependentes(
    tx: Tx,
    escritorioId: string,
    mestreId: string,
    dependentes: DependenteDto[],
  ): Promise<void> {
    const ativos = await tx.dependenteFolha.findMany({
      where: { mestreId, ate: null },
    });
    const porId = new Map(ativos.map((d) => [d.id, d]));
    const vistos = new Set<string>();
    const cifra = (
      id: string,
      coluna: 'nomeCifrado' | 'cpfCifrado',
      valor: string,
    ) =>
      this.criptografia.cifrar(
        escritorioId,
        valor,
        aadDe('DependenteFolha', coluna, id, escritorioId),
      );

    for (const dep of dependentes) {
      if (dep.id) {
        const atual = porId.get(dep.id);
        if (!atual) {
          throw new UnprocessableEntityException('dependente nao encontrado');
        }
        vistos.add(atual.id);
        await tx.dependenteFolha.update({
          where: { id: atual.id },
          data: {
            nomeCifrado: cifra(atual.id, 'nomeCifrado', dep.nome),
            cpfCifrado: cifra(atual.id, 'cpfCifrado', dep.cpf),
            paraIrrf: dep.paraIrrf ?? atual.paraIrrf,
            paraSalarioFamilia:
              dep.paraSalarioFamilia ?? atual.paraSalarioFamilia,
            desde: dia(dep.desde),
          },
        });
      } else {
        const id = randomUUID();
        await tx.dependenteFolha.create({
          data: {
            id,
            escritorioId,
            mestreId,
            nomeCifrado: cifra(id, 'nomeCifrado', dep.nome),
            cpfCifrado: cifra(id, 'cpfCifrado', dep.cpf),
            paraIrrf: dep.paraIrrf ?? true,
            paraSalarioFamilia: dep.paraSalarioFamilia ?? false,
            desde: dia(dep.desde),
          },
        });
      }
    }

    // Ativos que nao estavam na lista do PUT saem do conjunto (com data, nunca apagados).
    const saida = ativos.map((a) => a.id).filter((id) => !vistos.has(id));
    if (saida.length > 0) {
      await tx.dependenteFolha.updateMany({
        where: { id: { in: saida } },
        data: { ate: dia(diaCivil(this.relogio())) },
      });
    }
  }

  private cifrarJson(
    escritorioId: string,
    tabela: string,
    coluna: string,
    id: string,
    valor: Record<string, unknown>,
  ): string {
    return this.criptografia.cifrar(
      escritorioId,
      JSON.stringify(valor),
      aadDe(tabela, coluna, id, escritorioId),
    );
  }

  private decifrarJson<T>(
    escritorioId: string,
    tabela: string,
    coluna: string,
    id: string,
    valor: string | null,
  ): T | null {
    if (valor === null) return null;
    return JSON.parse(
      this.criptografia.decifrar(
        escritorioId,
        valor,
        aadDe(tabela, coluna, id, escritorioId),
      ),
    ) as T;
  }

  private cifrarDeducao(
    escritorioId: string,
    id: string,
    coluna: ColunaDeducao,
    valor: number | null | undefined,
  ): string | null | undefined {
    if (valor === null || valor === undefined) return valor;
    if (!Number.isSafeInteger(valor) || valor < 0) {
      throw new UnprocessableEntityException('valor de deducao invalido');
    }
    return this.criptografia.cifrar(
      escritorioId,
      String(valor),
      aadDe('MestreFolha', coluna, id, escritorioId),
    );
  }

  private decifrarDeducao(
    escritorioId: string,
    id: string,
    coluna: ColunaDeducao,
    cifrado: string | null,
  ): number | null {
    if (cifrado === null) return null;
    const texto = this.criptografia.decifrar(
      escritorioId,
      cifrado,
      aadDe('MestreFolha', coluna, id, escritorioId),
    );
    const valor = Number(texto);
    if (!Number.isSafeInteger(valor) || valor < 0 || String(valor) !== texto) {
      throw new UnprocessableEntityException('valor de deducao invalido');
    }
    return valor;
  }

  private publico(escritorioId: string, mestre: MestreComplet): MestrePublico {
    return {
      id: mestre.id,
      vinculoId: mestre.vinculoId,
      cbo: mestre.cbo,
      sindicato: mestre.sindicato,
      minutosMensais: mestre.minutosMensais,
      adicionalHe50Bps: mestre.adicionalHe50Bps,
      adicionalHe100Bps: mestre.adicionalHe100Bps,
      adicionalNoturnoBps: mestre.adicionalNoturnoBps,
      horaNoturnaMinutos: mestre.horaNoturnaMinutos,
      noturnoDas: mestre.noturnoDas,
      noturnoAte: mestre.noturnoAte,
      limiteHeMensalMinutos: mestre.limiteHeMensalMinutos,
      insalubridadeBps: mestre.insalubridadeBps,
      periculosidadeBps: mestre.periculosidadeBps,
      pencao: this.decifrarJson(
        escritorioId,
        'MestreFolha',
        'pencao',
        mestre.id,
        mestre.pencao,
      ),
      dadosBancarios: this.decifrarJson(
        escritorioId,
        'MestreFolha',
        'dadosBancarios',
        mestre.id,
        mestre.dadosBancarios,
      ),
      convencaoFolhaId: mestre.convencaoFolhaId,
      vtValorCentavos: this.decifrarDeducao(
        escritorioId,
        mestre.id,
        'vtValorCentavos',
        mestre.vtValorCentavos,
      ),
      beneficioValorCentavos: this.decifrarDeducao(
        escritorioId,
        mestre.id,
        'beneficioValorCentavos',
        mestre.beneficioValorCentavos,
      ),
      salarios: mestre.salarios.map((s) => ({
        id: s.id,
        desde: diaCivil(s.desde),
        ate: s.ate ? diaCivil(s.ate) : null,
        valorCentavos: Number(
          this.criptografia.decifrar(
            escritorioId,
            s.valorCifrado,
            aadDe('SalarioVigencia', 'valorCifrado', s.id, escritorioId),
          ),
        ),
      })),
      dependentes: mestre.dependentes.map((d) => ({
        id: d.id,
        nome: this.criptografia.decifrar(
          escritorioId,
          d.nomeCifrado,
          aadDe('DependenteFolha', 'nomeCifrado', d.id, escritorioId),
        ),
        cpf: this.criptografia.decifrar(
          escritorioId,
          d.cpfCifrado,
          aadDe('DependenteFolha', 'cpfCifrado', d.id, escritorioId),
        ),
        paraIrrf: d.paraIrrf,
        paraSalarioFamilia: d.paraSalarioFamilia,
        desde: diaCivil(d.desde),
        ate: d.ate ? diaCivil(d.ate) : null,
      })),
    };
  }
}
