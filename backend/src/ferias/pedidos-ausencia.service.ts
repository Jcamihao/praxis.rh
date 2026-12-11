import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { diaCivilValido, diaComoData } from '../pessoas/regras';
import { ModulosService } from '../modulos/modulos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  outrasParaSobreposicao,
  verificarBloqueioAusencia,
} from './bloqueio-saude';
import {
  auditarLeituraDeTexto,
  ausenciasQueOcupam,
  cifrarMotivoRecusa,
  cifrarObservacao,
  exigirAusencia,
  exigirPedido,
  paraDtoPedido,
  travarVinculo,
  Tx,
} from './ausencia-base';
import { PedidoDto, SELECAO_AUSENCIA } from './ausencia-dto';
import { CriarAusenciaDto, ListarPedidosDto } from './dto';
import {
  exigirPeriodo,
  motivoRecusaValido,
  observacaoValida,
  situacaoInicial,
  SITUACOES_QUE_OCUPAM,
  TipoAusencia,
  validarAusencia,
  validarPedido,
} from './regras';
import { type Relogio, RELOGIO } from './relogio';

const LIMITE_LISTA = 200;

// Situacao que ocupa o vinculo = pedido ja aceito (PREVISTA ou REGISTRADA).
const ocupa = (situacao: string): boolean =>
  (SITUACOES_QUE_OCUPAM as string[]).includes(situacao);

// Pedido de ausencia: pedir (nasce PEDIDA), listar, aprovar, recusar e desfazer a decisao.
// Quem decide e a equipe do escritorio. Sobreposicao so vale na aprovacao (sob o lock do vinculo).
// Aprovar, recusar e desfazer sao idempotentes no estado final; decisao oposta = 409.
@Injectable()
export class PedidosAusenciaService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly modulos: ModulosService,
  ) {}

  // Regras objetivas ja no pedido (sem sobreposicao). Fracionamento conta so o que ocupa o vinculo.
  async pedir(
    escritorioId: string,
    usuarioId: string,
    dto: CriarAusenciaDto,
  ): Promise<PedidoDto> {
    const inicio = diaCivilValido(dto.inicio, 'inicio');
    const fim = diaCivilValido(dto.fim, 'fim');
    exigirPeriodo(inicio, fim);
    const observacao = observacaoValida(dto.observacao);
    const id = randomUUID();
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const vinculo = await travarVinculo(tx, escritorioId, dto.vinculoId);
        validarPedido(
          { tipo: dto.tipo, inicio, fim },
          vinculo,
          agora,
          await ausenciasQueOcupam(tx, escritorioId, dto.vinculoId),
        );
        const criada = await tx.ausencia.create({
          data: {
            id,
            escritorioId,
            vinculoId: dto.vinculoId,
            tipo: dto.tipo,
            inicio: diaComoData(inicio),
            fim: diaComoData(fim),
            situacao: 'PEDIDA',
            origem: 'PEDIDO',
            observacao:
              observacao === null
                ? null
                : cifrarObservacao(
                    this.criptografia,
                    escritorioId,
                    id,
                    observacao,
                  ),
            criadoPorId: usuarioId,
          },
          select: SELECAO_AUSENCIA,
        });
        // Pedido nao tem acao propria na auditoria: CRIOU (recurso Ausencia), como o lancamento direto.
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'CRIOU',
          'Ausencia',
          id,
        );
        return this.paraDto(escritorioId, criada);
      },
      { usuarioId },
    );
  }

  // Pedidos do escritorio. Padrao PEDIDA; TODAS = todas as situacoes de pedido (inclusive aceitas). Teto de 200;
  // `limite` (1 a 200) corta no banco, antes de decifrar: quem so precisa dos primeiros nao decifra o resto.
  async listar(
    escritorioId: string,
    usuarioId: string,
    consulta: ListarPedidosDto,
    limite: number = LIMITE_LISTA,
  ): Promise<{ itens: PedidoDto[] }> {
    const situacao = consulta.situacao ?? 'PEDIDA';
    const where: Prisma.AusenciaWhereInput = {
      escritorioId,
      origem: 'PEDIDO',
    };
    if (situacao !== 'TODAS') where.situacao = situacao;
    if (consulta.empresaClienteId !== undefined) {
      where.vinculo = { empresaClienteId: consulta.empresaClienteId };
    }
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linhas = await tx.ausencia.findMany({
          where,
          orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
          take: Math.min(limite, LIMITE_LISTA),
          select: SELECAO_AUSENCIA,
        });
        const itens = linhas.map((l) => this.paraDto(escritorioId, l));
        await auditarLeituraDeTexto(
          this.auditoria,
          tx,
          { escritorioId, usuarioId },
          itens,
        );
        return { itens };
      },
      { usuarioId },
    );
  }

  // PEDIDA vira PREVISTA (ferias e licenca) ou REGISTRADA (demais). Revalida tudo sob o lock, com sobreposicao.
  aprovar(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<PedidoDto> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { atual, vinculo } = await this.exigirPedidoNoLock(
          tx,
          escritorioId,
          id,
        );
        if (atual.situacao === 'PEDIDA') {
          const tipo = atual.tipo as TipoAusencia;
          validarAusencia(
            {
              id,
              tipo,
              inicio: diaCivil(atual.inicio),
              fim: diaCivil(atual.fim),
            },
            vinculo,
            agora,
            await outrasParaSobreposicao(
              tx,
              this.modulos,
              escritorioId,
              atual.vinculoId,
              tipo,
            ),
          );
          const { bloqueio } = await verificarBloqueioAusencia(
            tx,
            this.modulos,
            escritorioId,
            atual.vinculoId,
            tipo,
            {
              inicio: diaCivil(atual.inicio),
              fim: diaCivil(atual.fim),
            },
            id,
          );
          if (bloqueio) throw new ConflictException(bloqueio);
          const { count } = await tx.ausencia.updateMany({
            where: { id, escritorioId, situacao: 'PEDIDA' },
            data: {
              situacao: situacaoInicial(tipo),
              decididoPorId: usuarioId,
              decididoEm: agora,
            },
          });
          if (count !== 1) {
            throw new ConflictException(
              'pedido ja foi decidido por outra acao',
            );
          }
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'APROVOU',
            'Ausencia',
            id,
          );
        } else if (!ocupa(atual.situacao)) {
          throw new ConflictException(
            atual.situacao === 'CANCELADA'
              ? 'pedido cancelado nao pode ser aprovado'
              : 'pedido recusado; desfaca a decisao antes de aprovar',
          );
        }
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  // PEDIDA vira RECUSADA com motivo opcional (cifrado). Ja recusada = 200 com o mesmo resultado (o motivo antigo fica).
  async recusar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    motivo: unknown,
  ): Promise<PedidoDto> {
    const motivoLimpo = motivoRecusaValido(motivo);
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { atual } = await this.exigirPedidoNoLock(tx, escritorioId, id);
        if (atual.situacao === 'PEDIDA') {
          const { count } = await tx.ausencia.updateMany({
            where: { id, escritorioId, situacao: 'PEDIDA' },
            data: {
              situacao: 'RECUSADA',
              decididoPorId: usuarioId,
              decididoEm: agora,
              motivoRecusa:
                motivoLimpo === null
                  ? null
                  : cifrarMotivoRecusa(
                      this.criptografia,
                      escritorioId,
                      id,
                      motivoLimpo,
                    ),
            },
          });
          if (count !== 1) {
            throw new ConflictException(
              'pedido ja foi decidido por outra acao',
            );
          }
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CANCELOU',
            'Ausencia',
            id,
          );
        } else if (atual.situacao !== 'RECUSADA') {
          throw new ConflictException(
            atual.situacao === 'CANCELADA'
              ? 'pedido cancelado nao pode ser recusado'
              : 'pedido aceito; desfaca a decisao antes de recusar',
          );
        }
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  // Volta a decisao (aceite ou recusa) para PEDIDA. So antes do inicio do periodo (dia civil de SP).
  // Ja PEDIDA = 200 como esta (estado final ja alcancado).
  desfazerDecisao(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<PedidoDto> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { atual } = await this.exigirPedidoNoLock(tx, escritorioId, id);
        if (atual.situacao === 'CANCELADA') {
          throw new ConflictException(
            'ausencia cancelada nao pode ser alterada',
          );
        }
        if (atual.situacao !== 'PEDIDA') {
          if (diaCivil(atual.inicio) <= hojeEmSaoPaulo(agora)) {
            throw new ConflictException(
              'decisao so pode ser desfeita antes do inicio do periodo',
            );
          }
          const { count } = await tx.ausencia.updateMany({
            where: { id, escritorioId, situacao: atual.situacao },
            data: {
              situacao: 'PEDIDA',
              decididoPorId: null,
              decididoEm: null,
              motivoRecusa: null,
            },
          });
          if (count !== 1) {
            throw new ConflictException(
              'pedido ja foi alterado por outra acao',
            );
          }
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'ALTEROU',
            'Ausencia',
            id,
          );
        }
        return this.obter(tx, escritorioId, id);
      },
      { usuarioId },
    );
  }

  // Le a linha, trava o vinculo e relê a linha (outra transacao pode ter decidido enquanto esperava).
  // So age sobre pedido (origem PEDIDO) do proprio escritorio.
  private async exigirPedidoNoLock(tx: Tx, escritorioId: string, id: string) {
    const previa = await exigirAusencia(tx, escritorioId, id);
    const vinculo = await travarVinculo(tx, escritorioId, previa.vinculoId);
    const atual = await exigirAusencia(tx, escritorioId, id);
    exigirPedido(atual);
    return { atual, vinculo };
  }

  private async obter(
    tx: Tx,
    escritorioId: string,
    id: string,
  ): Promise<PedidoDto> {
    return this.paraDto(
      escritorioId,
      await exigirAusencia(tx, escritorioId, id),
    );
  }

  private paraDto(
    escritorioId: string,
    linha: Parameters<typeof paraDtoPedido>[2],
  ): PedidoDto {
    return paraDtoPedido(this.criptografia, escritorioId, linha);
  }
}
