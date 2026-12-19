import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { diaCivil } from '../../comum/datas';
import { CriptografiaService } from '../../criptografia/criptografia.service';
import {
  type AtorDoUsuario,
  ModulosService,
} from '../../modulos/modulos.service';
import { TenantPrismaService } from '../../prisma/tenant-prisma.service';
import { diaComoData } from '../regras';
import { type Relogio, RELOGIO } from '../relogio';
import { LembretesService } from '../lembretes.service';
import { aadDaPendencia } from './campos';
import {
  PendenciasRegraRepositorio,
  type LinhaPendencia,
  type NovaPendencia,
} from './pendencias-regra.repositorio';
import {
  podeDecidir,
  sincronizar,
  tituloDaPendencia,
} from './regras-pendencia';
import { PENDENCIA_FONTES } from './tokens';
import type {
  CandidatoPendencia,
  ColetaPendencia,
  EstadoPendencia,
  FontePendencia,
  OrigemPendencia,
} from './tipos';

type Tx = Prisma.TransactionClient;

export const LIMITE_LISTA_PENDENCIAS = 100;

export type PendenciaDto = {
  id: string;
  origem: string;
  titulo: string;
  venceEm: string;
  estado: EstadoPendencia;
  empresaClienteId: string | null;
  pessoaId: string | null;
  vinculoId: string | null;
  lembreteId: string | null;
  decididoEm: string | null;
  resolvidoEm: string | null;
};

export type ReciboAceite = {
  pendenciaId: string;
  estado: 'ACEITA';
  lembrete: { id: string; titulo: string; venceEm: string };
};

export type ReciboDispensa = {
  pendenciaId: string;
  estado: 'DISPENSADA';
  decididoEm: string;
};

// Motor de pendencias sugeridas. Nao conhece nenhuma origem: recebe as fontes por interface.
// Sincroniza na propria transacao, depois de coletar; a coleta le fora da transacao de escrita.
@Injectable()
export class PendenciasRegraService {
  private readonly logger = new Logger(PendenciasRegraService.name);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly repo: PendenciasRegraRepositorio,
    private readonly lembretes: LembretesService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    private readonly modulos: ModulosService,
    @Inject(PENDENCIA_FONTES) private readonly fontes: FontePendencia[],
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async listar(
    ator: AtorDoUsuario,
    estado: EstadoPendencia,
  ): Promise<{ itens: PendenciaDto[]; total: number; ilegiveis: number }> {
    const { escritorioId } = ator;
    await this.sincronizarFontes(escritorioId);
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const origens = await this.origensVisiveis(tx, ator);
        const total = await this.repo.contar(tx, escritorioId, estado, origens);
        const linhas = await this.repo.listar(
          tx,
          escritorioId,
          estado,
          origens,
          LIMITE_LISTA_PENDENCIAS,
        );
        const itens: PendenciaDto[] = [];
        let ilegiveis = 0;
        for (const linha of linhas) {
          try {
            itens.push(this.paraDto(escritorioId, linha));
          } catch {
            ilegiveis += 1;
            this.logger.warn(
              JSON.stringify({
                evento: 'pendencia_ilegivel',
                origem: linha.origem,
                pendenciaId: linha.id,
              }),
            );
          }
        }
        return { itens, total, ilegiveis };
      },
      { usuarioId: ator.usuarioId },
    );
  }

  // Origens cujo modulo a restricao do usuario libera (sem restricao = todas, como antes). A sincronizacao e do escritorio; a LEITURA e filtrada por usuario.
  private async origensVisiveis(
    tx: Tx,
    ator: AtorDoUsuario,
  ): Promise<OrigemPendencia[]> {
    const liberados = await this.modulos.liberadosAoUsuario(tx, ator);
    return this.fontes
      .filter((fonte) => liberados.includes(fonte.modulo))
      .map((fonte) => fonte.origem);
  }

  async aceitar(ator: AtorDoUsuario, id: string): Promise<ReciboAceite> {
    const { escritorioId, usuarioId } = ator;
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const pendencia = await this.exigirDecidivel(tx, ator, id);
        const titulo = this.decifrar(escritorioId, pendencia);
        const venceEm = diaCivil(pendencia.venceEm);
        const lembrete = await this.lembretes.criarEm(
          tx,
          escritorioId,
          usuarioId,
          {
            titulo,
            venceEm,
          },
        );
        const alterou = await this.repo.aceitar(
          tx,
          escritorioId,
          id,
          lembrete.id,
          usuarioId,
          agora,
        );
        this.exigirUmaLinha(alterou);
        await this.auditoria.registrar(
          tx,
          ator,
          'ALTEROU',
          'PendenciaRegra',
          id,
        );
        return {
          pendenciaId: id,
          estado: 'ACEITA',
          lembrete: { id: lembrete.id, titulo, venceEm },
        };
      },
      { usuarioId },
    );
  }

  async dispensar(ator: AtorDoUsuario, id: string): Promise<ReciboDispensa> {
    const { escritorioId, usuarioId } = ator;
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        await this.exigirDecidivel(tx, ator, id);
        const alterou = await this.repo.dispensar(
          tx,
          escritorioId,
          id,
          usuarioId,
          agora,
        );
        this.exigirUmaLinha(alterou);
        await this.auditoria.registrar(
          tx,
          ator,
          'ALTEROU',
          'PendenciaRegra',
          id,
        );
        return {
          pendenciaId: id,
          estado: 'DISPENSADA',
          decididoEm: agora.toISOString(),
        };
      },
      { usuarioId },
    );
  }

  // Trava, acha no escritorio e nas origens do usuario (404 generico) e exige SUGERIDA (409). Roda dentro da transacao da decisao.
  private async exigirDecidivel(
    tx: Tx,
    ator: AtorDoUsuario,
    id: string,
  ): Promise<LinhaPendencia> {
    const { escritorioId } = ator;
    const travada = await this.repo.travar(tx, escritorioId, id);
    if (!travada) throw new NotFoundException('nao encontrado');
    const origens = await this.origensVisiveis(tx, ator);
    const pendencia = await this.repo.buscar(tx, escritorioId, id, origens);
    if (!pendencia) throw new NotFoundException('nao encontrado');
    if (!podeDecidir(pendencia.estado)) {
      throw new ConflictException('pendencia ja decidida');
    }
    return pendencia;
  }

  // Decisao atualiza exatamente uma linha; outro valor significa que a pendencia deixou de estar SUGERIDA.
  private exigirUmaLinha(alterou: number): void {
    if (alterou !== 1) throw new ConflictException('pendencia ja decidida');
  }

  // Coleta cada fonte (leitura, fora da transacao de escrita) e so depois grava, na transacao do escritorio.
  private async sincronizarFontes(escritorioId: string): Promise<void> {
    const coletas: { origem: OrigemPendencia; coleta: ColetaPendencia }[] = [];
    for (const fonte of this.fontes) {
      coletas.push({
        origem: fonte.origem,
        coleta: await fonte.coletar(escritorioId),
      });
    }
    const agora = this.relogio();
    await this.tenant.run(escritorioId, async (tx) => {
      for (const { origem, coleta } of coletas) {
        if (!coleta.completa) {
          this.logger.warn(
            JSON.stringify({ evento: 'pendencias_coleta_incompleta', origem }),
          );
        }
        const existentes = await this.repo.existentesDaOrigem(
          tx,
          escritorioId,
          origem,
          coleta.candidatos.map((c) => c.chave),
        );
        const { criar, reabrir, resolver } = sincronizar(
          coleta.candidatos,
          existentes,
        );
        await this.repo.criarSugeridas(
          tx,
          criar.map((c) => this.novaPendencia(escritorioId, origem, c)),
        );
        await this.repo.reabrir(tx, escritorioId, reabrir);
        if (coleta.completa) {
          await this.repo.resolver(tx, escritorioId, resolver, agora);
        }
      }
    });
  }

  private novaPendencia(
    escritorioId: string,
    origem: OrigemPendencia,
    candidato: CandidatoPendencia,
  ): NovaPendencia {
    const id = randomUUID();
    return {
      id,
      escritorioId,
      origem,
      chave: candidato.chave,
      empresaClienteId: candidato.empresaClienteId,
      pessoaId: candidato.pessoaId,
      vinculoId: candidato.vinculoId,
      titulo: this.criptografia.cifrar(
        escritorioId,
        tituloDaPendencia(candidato.titulo),
        aadDaPendencia(id, escritorioId),
      ),
      venceEm: diaComoData(candidato.venceEm),
    };
  }

  private decifrar(escritorioId: string, linha: LinhaPendencia): string {
    return this.criptografia.decifrar(
      escritorioId,
      linha.titulo,
      aadDaPendencia(linha.id, escritorioId),
    );
  }

  private paraDto(escritorioId: string, linha: LinhaPendencia): PendenciaDto {
    return {
      id: linha.id,
      origem: linha.origem,
      titulo: this.decifrar(escritorioId, linha),
      venceEm: diaCivil(linha.venceEm),
      estado: linha.estado,
      empresaClienteId: linha.empresaClienteId,
      pessoaId: linha.pessoaId,
      vinculoId: linha.vinculoId,
      lembreteId: linha.lembreteId,
      decididoEm: linha.decididoEm ? linha.decididoEm.toISOString() : null,
      resolvidoEm: linha.resolvidoEm ? linha.resolvidoEm.toISOString() : null,
    };
  }
}
