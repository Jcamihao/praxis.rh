import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../../comum/datas';
import { ModulosService } from '../../modulos/modulos.service';
import { diaCivilValido, diaComoData } from '../../pessoas/regras';
import { TenantPrismaService } from '../../prisma/tenant-prisma.service';
import { type Relogio, RELOGIO } from '../relogio';
import {
  avisosDaColetiva,
  feriasColetivaParaDto,
  FeriasColetivaDto,
  SELECAO_FERIAS_COLETIVAS,
} from './coletiva-dto';
import {
  candidatosDaColetiva,
  exigirEmpresa,
  LIMITE_LISTA_COLETIVAS,
  lerCampanha,
  planoDaColetiva,
  travarCampanha,
  travarEmpresa,
} from './coletivas-base';
import {
  CriarFeriasColetivasDto,
  ListarFeriasColetivasDto,
  RegistrarAvisoDto,
} from './dto';
import {
  DestinatarioAviso,
  pendenciasDeAviso,
  PendenciaAviso,
  prazoDoAviso,
  validarPeriodoColetivo,
} from './regras-coletivas';

export type PreviaFeriasColetivas = FeriasColetivaDto & {
  prazoAviso: string;
  pendencias: PendenciaAviso[];
  contagens: {
    integrais: number;
    proporcionais: number;
    inelegiveis: number;
    comConflito: number;
  };
  vinculoIdsComConflito: string[];
};

export type CancelamentoFeriasColetivas = FeriasColetivaDto & {
  ausenciasCanceladas: number;
  ausenciasRegistradas: number;
};

const SITUACAO_PLANEJADA = 'PLANEJADA';
const SITUACAO_CANCELADA = 'CANCELADA';

// Campanha de ferias coletivas: criar, listar, ver (com pre-visualizacao), registrar aviso e cancelar.
// Identidade e escritorio vem do token (quem chama). Aplicar fica em AplicarFeriasColetivasService.
@Injectable()
export class FeriasColetivasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly modulos: ModulosService,
  ) {}

  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarFeriasColetivasDto,
  ): Promise<FeriasColetivaDto> {
    const inicio = diaCivilValido(dto.inicio, 'inicio');
    const fim = diaCivilValido(dto.fim, 'fim');
    const id = randomUUID();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarEmpresa(tx, escritorioId, dto.empresaClienteId);
        const ano = inicio.slice(0, 4);
        const existentes = await tx.feriasColetivas.findMany({
          where: {
            escritorioId,
            empresaClienteId: dto.empresaClienteId,
            situacao: { not: SITUACAO_CANCELADA },
            inicio: {
              gte: diaComoData(`${ano}-01-01`),
              lte: diaComoData(`${ano}-12-31`),
            },
          },
          select: { inicio: true, fim: true },
        });
        validarPeriodoColetivo(
          { inicio, fim },
          existentes.map((e) => ({
            inicio: diaCivil(e.inicio),
            fim: diaCivil(e.fim),
          })),
        );
        const criada = await tx.feriasColetivas.create({
          data: {
            id,
            escritorioId,
            empresaClienteId: dto.empresaClienteId,
            inicio: diaComoData(inicio),
            fim: diaComoData(fim),
            criadoPorId: usuarioId,
          },
          select: SELECAO_FERIAS_COLETIVAS,
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'FeriasColetivas',
          id,
        );
        return feriasColetivaParaDto(criada);
      },
      { usuarioId },
    );
  }

  listar(
    escritorioId: string,
    usuarioId: string,
    consulta: ListarFeriasColetivasDto,
  ): Promise<{ itens: FeriasColetivaDto[] }> {
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await exigirEmpresa(tx, escritorioId, consulta.empresaClienteId);
        const linhas = await tx.feriasColetivas.findMany({
          where: {
            escritorioId,
            empresaClienteId: consulta.empresaClienteId,
            inicio: {
              gte: diaComoData(`${consulta.ano}-01-01`),
              lte: diaComoData(`${consulta.ano}-12-31`),
            },
          },
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          take: LIMITE_LISTA_COLETIVAS,
          select: SELECAO_FERIAS_COLETIVAS,
        });
        return { itens: linhas.map(feriasColetivaParaDto) };
      },
      { usuarioId },
    );
  }

  obter(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<PreviaFeriasColetivas> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const campanha = await lerCampanha(tx, escritorioId, id);
        const candidatos = await candidatosDaColetiva(
          tx,
          escritorioId,
          campanha,
        );
        const plano = await planoDaColetiva(
          tx,
          this.modulos,
          escritorioId,
          campanha,
          candidatos,
        );
        return {
          ...feriasColetivaParaDto(campanha),
          prazoAviso: prazoDoAviso(diaCivil(campanha.inicio)),
          pendencias: pendenciasDeAviso(avisosDaColetiva(campanha), hoje),
          contagens: plano.contagens,
          vinculoIdsComConflito: plano.vinculoIdsComConflito,
        };
      },
      { usuarioId },
    );
  }

  // Grava a data do aviso (correcao permitida). So com a campanha planejada; data futura = 400.
  async registrarAviso(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: RegistrarAvisoDto,
  ): Promise<FeriasColetivaDto> {
    const em = diaCivilValido(dto.em, 'em');
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const campanha = await travarCampanha(tx, escritorioId, id);
        if (campanha.situacao !== SITUACAO_PLANEJADA) {
          throw new ConflictException(
            'avisos so podem ser registrados com a campanha planejada',
          );
        }
        if (em > hojeEmSaoPaulo(agora)) {
          throw new BadRequestException('data do aviso nao pode ser futura');
        }
        await tx.feriasColetivas.updateMany({
          where: { id, escritorioId, situacao: SITUACAO_PLANEJADA },
          data: dadosDoAviso(dto.destinatario, diaComoData(em)),
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'FeriasColetivas',
          id,
        );
        return feriasColetivaParaDto(await lerCampanha(tx, escritorioId, id));
      },
      { usuarioId },
    );
  }

  // Planejada: so muda a situacao. Aplicada: cancela as ausencias PREVISTA geradas e deixa as REGISTRADA. Idempotente.
  cancelar(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<CancelamentoFeriasColetivas> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const campanha = await travarCampanha(tx, escritorioId, id);
        let ausenciasCanceladas = 0;
        if (campanha.situacao !== SITUACAO_CANCELADA) {
          if (campanha.situacao === 'APLICADA') {
            const { count } = await tx.ausencia.updateMany({
              where: {
                escritorioId,
                feriasColetivasId: id,
                situacao: 'PREVISTA',
              },
              data: { situacao: 'CANCELADA', canceladoEm: agora },
            });
            ausenciasCanceladas = count;
          }
          await tx.feriasColetivas.updateMany({
            where: { id, escritorioId, situacao: { not: SITUACAO_CANCELADA } },
            data: { situacao: SITUACAO_CANCELADA, canceladoEm: agora },
          });
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CANCELOU',
            'FeriasColetivas',
            id,
          );
        }
        const ausenciasRegistradas = await tx.ausencia.count({
          where: {
            escritorioId,
            feriasColetivasId: id,
            situacao: 'REGISTRADA',
          },
        });
        return {
          ...feriasColetivaParaDto(await lerCampanha(tx, escritorioId, id)),
          ausenciasCanceladas,
          ausenciasRegistradas,
        };
      },
      { usuarioId },
    );
  }
}

function dadosDoAviso(
  destinatario: DestinatarioAviso,
  data: Date,
): Prisma.FeriasColetivasUpdateManyMutationInput {
  switch (destinatario) {
    case 'MINISTERIO':
      return { avisoMinisterioEm: data };
    case 'SINDICATO':
      return { avisoSindicatoEm: data };
    case 'LOCAL':
      return { avisoLocalEm: data };
  }
}
