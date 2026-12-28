import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { ModulosService } from '../modulos/modulos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diaCivilValido } from '../pessoas/regras';
import { aadDaObservacaoPonto } from './campos';
import { GravarMarcacaoDto } from './dto';
import { marcacaoDto, MarcacaoDto, MesDto } from './mapeamento';
import { competenciaFechadaDoDia } from './regras/competencia-fechada';
import { diaParaData } from './regras/datas-banco';
import { type Relogio, RELOGIO } from './relogio';
import {
  paraLinhaMarcacao,
  PontoLeitura,
  pendenciasDo,
  deltaDoDiaDo,
  diaAbonadoDo,
  saldoBancoDo,
  visaoDoVinculo,
} from './ponto-leitura';
import { travarVinculo } from './vinculo-trava';
import { jornadaDaLinha } from './regras/jornada';
import { faixaDoMes, somarDias } from './regras/dias';
import {
  batidasDe,
  exigirBatidasValidas,
  observacaoPontoValida,
  trabalhadoMin,
} from './regras/marcacao';
import { TIPOS_QUE_IMPEDEM_MARCACAO } from './regras/calendario';

type Tx = Prisma.TransactionClient;

const SELECAO_MARCACAO = {
  id: true,
  vinculoId: true,
  dia: true,
  entrada: true,
  saidaIntervalo: true,
  retornoIntervalo: true,
  saida: true,
  observacao: true,
  origem: true,
  atualizadoEm: true,
};

// Marcacoes do dia de um vinculo: escrita idempotente (PUT substitui), apagar e idempotente (DELETE).
@Injectable()
export class MarcacoesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    private readonly modulos: ModulosService,
    private readonly leitura: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  // Mes do vinculo: marcacoes do mes, totais, saldo do banco e pendencias (dias ja passados).
  mes(escritorioId: string, vinculoId: string, mes?: string): Promise<MesDto> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const { de, ate } = faixaDoMes(mes ?? hoje.slice(0, 7));
    const ontem = somarDias(hoje, -1);
    return this.tenant.run(escritorioId, async (tx) => {
      const l = await this.leitura.carregar(
        tx,
        escritorioId,
        { id: vinculoId },
        hoje,
      );
      const v = l.vinculos[0];
      if (!v) throw new NotFoundException('nao encontrado');
      const vis = visaoDoVinculo(l, v);
      const noMes = [...vis.marcacoes.values()]
        .filter((m) => m.dia >= de && m.dia <= ate)
        .sort((a, b) => a.dia.localeCompare(b.dia));
      let trabalhadoTotal = 0;
      let saldoMes = 0;
      for (const m of noMes) {
        const t = trabalhadoMin(m);
        if (t === null) continue;
        trabalhadoTotal += t;
        saldoMes += deltaDoDiaDo(vis, m.dia, t);
      }
      const dias = noMes.map((m) =>
        marcacaoDto(
          m,
          vis.jornada,
          this.observacaoDe(escritorioId, m.id, m.observacao),
          diaAbonadoDo(vis, m.dia),
        ),
      );
      return {
        dias,
        trabalhadoMin: trabalhadoTotal,
        saldoMesMin: saldoMes,
        saldoBancoMin: saldoBancoDo(vis, hoje),
        pendencias: pendenciasDo(vis, de, ate < ontem ? ate : ontem),
      };
    });
  }

  // Cria ou substitui o dia. Dia no futuro, fora do vinculo ou coberto por ausencia = 400/409 (sem gravar).
  gravar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    diaTexto: string,
    dto: GravarMarcacaoDto,
  ): Promise<MarcacaoDto & { tardia: string | null }> {
    const dia = diaCivilValido(diaTexto, 'dia');
    const hoje = hojeEmSaoPaulo(this.relogio());
    if (dia > hoje) throw new BadRequestException('dia no futuro');
    const batidas = batidasDe(dto);
    exigirBatidasValidas(batidas);
    const observacao = observacaoPontoValida(dto.observacao);
    const origem = dto.ajustada ? 'AJUSTADA' : 'MANUAL';
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const vinculo = await travarVinculo(tx, escritorioId, vinculoId);
        if (
          dia < vinculo.dataAdmissao ||
          (vinculo.dataDesligamento !== null && dia > vinculo.dataDesligamento)
        ) {
          throw new BadRequestException('dia fora do vinculo');
        }
        if (await this.coberto(tx, escritorioId, vinculoId, dia)) {
          throw new ConflictException('dia coberto por ausencia');
        }
        const tardia = await this.competenciaTardia(
          tx,
          escritorioId,
          vinculo.empresaClienteId,
          dia,
        );
        const existente = await tx.marcacaoPonto.findUnique({
          where: {
            escritorioId_vinculoId_dia: {
              escritorioId,
              vinculoId,
              dia: diaParaData(dia),
            },
          },
          select: { id: true },
        });
        const id = existente?.id ?? randomUUID();
        const dados = {
          entrada: batidas.entrada,
          saidaIntervalo: batidas.saidaIntervalo,
          retornoIntervalo: batidas.retornoIntervalo,
          saida: batidas.saida,
          observacao:
            observacao === null
              ? null
              : this.criptografia.cifrar(
                  escritorioId,
                  observacao,
                  aadDaObservacaoPonto(id, escritorioId),
                ),
          origem,
        };
        const linha = existente
          ? await tx.marcacaoPonto.update({
              where: { id_escritorioId: { id, escritorioId } },
              data: { ...dados, atualizadoEm: new Date() },
              select: SELECAO_MARCACAO,
            })
          : await tx.marcacaoPonto.create({
              data: {
                id,
                escritorioId,
                vinculoId,
                dia: diaParaData(dia),
                ...dados,
                criadoPorId: usuarioId,
              },
              select: SELECAO_MARCACAO,
            });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          existente ? 'ALTEROU' : 'CRIOU',
          'MarcacaoPonto',
          id,
        );
        const jornada = jornadaDaLinha(
          await tx.jornadaVinculo.findUnique({
            where: { vinculoId_escritorioId: { vinculoId, escritorioId } },
            select: {
              entradaPrevistaMin: true,
              jornadaDiariaMin: true,
              diasUteis: true,
            },
          }),
        );
        if (tardia !== null) {
          await this.registrarAjusteTardio(
            tx,
            escritorioId,
            vinculoId,
            dia,
            tardia,
            'ALTEROU',
          );
        }
        const abonado = await this.leitura.diaAbonadoNoVinculo(
          tx,
          escritorioId,
          vinculoId,
          dia,
        );
        return {
          ...marcacaoDto(
            paraLinhaMarcacao(linha),
            jornada,
            observacao,
            abonado,
          ),
          tardia,
        };
      },
      { usuarioId },
    );
  }

  // Idempotente: apagar um dia sem marcacao devolve 204 sem auditoria.
  excluir(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    diaTexto: string,
  ): Promise<{ tardia: string | null }> {
    const dia = diaCivilValido(diaTexto, 'dia');
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const vinculo = await travarVinculo(tx, escritorioId, vinculoId);
        const achada = await tx.marcacaoPonto.findUnique({
          where: {
            escritorioId_vinculoId_dia: {
              escritorioId,
              vinculoId,
              dia: diaParaData(dia),
            },
          },
          select: { id: true },
        });
        if (!achada) return { tardia: null };
        const tardia = await this.competenciaTardia(
          tx,
          escritorioId,
          vinculo.empresaClienteId,
          dia,
        );
        await tx.marcacaoPonto.deleteMany({
          where: { id: achada.id, escritorioId },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'EXCLUIU',
          'MarcacaoPonto',
          achada.id,
        );
        if (tardia !== null) {
          await this.registrarAjusteTardio(
            tx,
            escritorioId,
            vinculoId,
            dia,
            tardia,
            'EXCLUIU',
          );
        }
        return { tardia };
      },
      { usuarioId },
    );
  }

  // Registro imutavel do ajuste tardio, na mesma transacao da batida: falha aqui desfaz a batida.
  private async registrarAjusteTardio(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    dia: string,
    competencia: string,
    tipo: 'ALTEROU' | 'EXCLUIU',
  ): Promise<void> {
    await tx.ajusteTardio.create({
      data: {
        escritorioId,
        vinculoId,
        dia: diaParaData(dia),
        competencia,
        tipo,
      },
    });
  }

  // Competencia FECHADA da empresa que cobre o dia: batida nela vira tardia. Nao reabre nem altera a folha.
  private async competenciaTardia(
    tx: Tx,
    escritorioId: string,
    empresaClienteId: string,
    dia: string,
  ): Promise<string | null> {
    const fechadas = await tx.competenciaFolha.findMany({
      where: {
        escritorioId,
        empresaClienteId,
        estado: 'FECHADA',
        ano: Number(dia.slice(0, 4)),
      },
      select: { ano: true, mes: true },
    });
    return competenciaFechadaDoDia(fechadas, dia);
  }

  // Ausencia que impede marcacao (FERIAS, LICENCA, ATESTADO). So checa com o modulo FERIAS ligado.
  private async coberto(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    dia: string,
  ): Promise<boolean> {
    if (!(await this.modulos.estaAtivo(tx, escritorioId, 'FERIAS')))
      return false;
    const achada = await tx.ausencia.findFirst({
      where: {
        escritorioId,
        vinculoId,
        situacao: { not: 'CANCELADA' },
        tipo: { in: TIPOS_QUE_IMPEDEM_MARCACAO },
        inicio: { lte: diaParaData(dia) },
        fim: { gte: diaParaData(dia) },
      },
      select: { id: true },
    });
    return achada !== null;
  }

  private observacaoDe(
    escritorioId: string,
    id: string,
    cifrada: string | null,
  ): string | null {
    if (cifrada === null) return null;
    return this.criptografia.decifrar(
      escritorioId,
      cifrada,
      aadDaObservacaoPonto(id, escritorioId),
    );
  }
}
