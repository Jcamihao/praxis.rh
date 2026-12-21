import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../../comum/datas';
import { ModulosService } from '../../modulos/modulos.service';
import { TenantPrismaService } from '../../prisma/tenant-prisma.service';
import { type Tx } from '../ausencia-base';
import { type Relogio, RELOGIO } from '../relogio';
import { avisosDaColetiva, LinhaFeriasColetivas } from './coletiva-dto';
import {
  candidatosDaColetiva,
  planoDaColetiva,
  travarCampanha,
  travarVinculos,
} from './coletivas-base';
import {
  BLOQUEIA_APLICAR_SEM_AVISOS,
  pendenciasDeAviso,
  PendenciaAviso,
} from './regras-coletivas';

export type ReciboAplicacao = {
  id: string;
  situacao: 'APLICADA';
  criadas: number;
  proporcionais: number;
  comConflito: number;
  inelegiveis: number;
  pendencias: PendenciaAviso[];
};

const SITUACAO_CANCELADA = 'CANCELADA';

// Aplica a campanha: uma ausencia de ferias PREVISTA por vinculo elegivel, sem conflito. Idempotente.
@Injectable()
export class AplicarFeriasColetivasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly modulos: ModulosService,
  ) {}

  aplicar(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<ReciboAplicacao> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const campanha = await travarCampanha(tx, escritorioId, id);
        if (campanha.situacao === SITUACAO_CANCELADA) {
          throw new ConflictException(
            'campanha cancelada nao pode ser aplicada',
          );
        }
        if (campanha.situacao === 'APLICADA') {
          return this.recibo(tx, escritorioId, campanha, agora);
        }
        const candidatos = await candidatosDaColetiva(
          tx,
          escritorioId,
          campanha,
        );
        await travarVinculos(
          tx,
          escritorioId,
          candidatos.map((c) => c.id),
        );
        const plano = await planoDaColetiva(
          tx,
          this.modulos,
          escritorioId,
          campanha,
          candidatos,
        );
        const pendencias = pendenciasDeAviso(
          avisosDaColetiva(campanha),
          hojeEmSaoPaulo(agora),
        );
        if (
          BLOQUEIA_APLICAR_SEM_AVISOS &&
          pendencias.some((p) => p.situacao !== 'EM_DIA')
        ) {
          throw new ConflictException('avisos obrigatorios pendentes');
        }
        if (plano.aCriar.length > 0) {
          await tx.ausencia.createMany({
            data: plano.aCriar.map((vinculo) => ({
              id: randomUUID(),
              escritorioId,
              vinculoId: vinculo.vinculoId,
              tipo: 'FERIAS',
              inicio: campanha.inicio,
              fim: campanha.fim,
              situacao: 'PREVISTA',
              origem: 'COLETIVA',
              feriasColetivasId: campanha.id,
              criadoPorId: usuarioId,
            })),
          });
        }
        await tx.feriasColetivas.updateMany({
          where: { id, escritorioId, situacao: 'PLANEJADA' },
          data: { situacao: 'APLICADA', aplicadoEm: agora },
        });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'REGISTROU',
          'FeriasColetivas',
          id,
        );
        return reciboDe(id, plano.contagens, pendencias);
      },
      { usuarioId },
    );
  }

  // Campanha ja aplicada: mesma conta, sem gravar nada.
  private async recibo(
    tx: Tx,
    escritorioId: string,
    campanha: LinhaFeriasColetivas,
    agora: Date,
  ): Promise<ReciboAplicacao> {
    const candidatos = await candidatosDaColetiva(tx, escritorioId, campanha);
    const plano = await planoDaColetiva(
      tx,
      this.modulos,
      escritorioId,
      campanha,
      candidatos,
    );
    return reciboDe(
      campanha.id,
      plano.contagens,
      pendenciasDeAviso(avisosDaColetiva(campanha), hojeEmSaoPaulo(agora)),
    );
  }
}

function reciboDe(
  id: string,
  contagens: {
    integrais: number;
    proporcionais: number;
    inelegiveis: number;
    comConflito: number;
  },
  pendencias: PendenciaAviso[],
): ReciboAplicacao {
  return {
    id,
    situacao: 'APLICADA',
    criadas: contagens.integrais + contagens.proporcionais,
    proporcionais: contagens.proporcionais,
    comConflito: contagens.comConflito,
    inelegiveis: contagens.inelegiveis,
    pendencias,
  };
}
