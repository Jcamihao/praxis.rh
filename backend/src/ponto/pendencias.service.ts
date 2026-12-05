import { Inject, Injectable } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { hojeEmSaoPaulo, diaCivil } from '../comum/datas';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { diaCivilValido } from '../pessoas/regras';
import { type Relogio, RELOGIO } from './relogio';
import { diaParaData } from './regras/datas-banco';
import { somarDias } from './regras/dias';
import {
  PontoLeitura,
  pendenciasDaLeitura,
  vinculosNaJanela,
} from './ponto-leitura';
import { travarVinculo } from './vinculo-trava';

// Janela de pendencias: os 30 dias anteriores a hoje (hoje nao entra: o dia ainda esta em andamento).
export const JANELA_PENDENCIAS_DIAS = 30;
export const LIMITE_PENDENCIAS = 200;

export type PendenciaDto = {
  vinculoId: string;
  dia: string;
  lembrado: boolean;
};

export type PendenciaInterna = PendenciaDto & { semRegistro: boolean };

@Injectable()
export class PendenciasService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly leitura: PontoLeitura,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async listar(
    escritorioId: string,
    empresaClienteId?: string,
  ): Promise<{ itens: PendenciaDto[] }> {
    const achadas = await this.pendencias(escritorioId, empresaClienteId);
    return {
      itens: achadas.map(({ vinculoId, dia, lembrado }) => ({
        vinculoId,
        dia,
        lembrado,
      })),
    };
  }

  // Mesmo teto e mesma janela de listar; traz tambem se e sem registro (true) ou entrada sem saida (false).
  pendencias(
    escritorioId: string,
    empresaClienteId?: string,
  ): Promise<PendenciaInterna[]> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    const de = somarDias(hoje, -JANELA_PENDENCIAS_DIAS);
    const ate = somarDias(hoje, -1);
    return this.tenant.run(escritorioId, async (tx) => {
      const l = await this.leitura.carregar(
        tx,
        escritorioId,
        vinculosNaJanela(de, ate, empresaClienteId),
        hoje,
      );
      const topo = pendenciasDaLeitura(l, de, ate).slice(0, LIMITE_PENDENCIAS);
      const vinculoIds = [...new Set(topo.map((p) => p.vinculoId))];
      const lembrados =
        vinculoIds.length === 0
          ? []
          : await tx.lembretePonto.findMany({
              where: {
                escritorioId,
                vinculoId: { in: vinculoIds },
                dia: { gte: diaParaData(de), lte: diaParaData(ate) },
              },
              select: { vinculoId: true, dia: true },
            });
      const marcados = new Set(
        lembrados.map((l) => `${l.vinculoId}|${diaCivil(l.dia)}`),
      );
      return topo.map((p) => ({
        vinculoId: p.vinculoId,
        dia: p.dia,
        lembrado: marcados.has(`${p.vinculoId}|${p.dia}`),
        semRegistro: l.marcacoes.get(p.vinculoId)?.has(p.dia) !== true,
      }));
    });
  }

  // Registra que o analista lembrou. Nao envia nada (sem infraestrutura de aviso). Idempotente.
  lembrar(
    escritorioId: string,
    usuarioId: string,
    vinculoId: string,
    diaTexto: string,
  ): Promise<{ lembrado: true }> {
    const dia = diaCivilValido(diaTexto, 'dia');
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await travarVinculo(tx, escritorioId, vinculoId);
        const chave = {
          escritorioId_vinculoId_dia: {
            escritorioId,
            vinculoId,
            dia: diaParaData(dia),
          },
        };
        const existente = await tx.lembretePonto.findUnique({
          where: chave,
          select: { dia: true },
        });
        if (!existente) {
          await tx.lembretePonto.create({
            data: {
              escritorioId,
              vinculoId,
              dia: diaParaData(dia),
              lembradoPorId: usuarioId,
            },
          });
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CRIOU',
            'LembretePonto',
            `${vinculoId}:${dia}`,
          );
        }
        return { lembrado: true as const };
      },
      { usuarioId },
    );
  }
}
