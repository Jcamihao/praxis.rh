import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { diaCivil, hojeEmSaoPaulo } from '../comum/datas';
import { faixaComecaAte } from '../admissoes/painel';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { MensagensService } from '../mensageria/mensagens.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { aadDoLembrete } from './campos';
import { PendenciasRegraRepositorio } from './pendencias/pendencias-regra.repositorio';
import {
  AtualizarLembreteDto,
  CriarLembreteDto,
  ListarLembretesDto,
} from './dto';
import {
  diaComoData,
  diaCivilValido,
  diasAteVencer,
  estaAtrasado,
  Situacao,
  tituloValido,
} from './regras';
import { type Relogio, RELOGIO } from './relogio';

type Tx = Prisma.TransactionClient;

// Quem age: escritorio e usuario do token, e o papel (so para apagar).
export type AtorLembrete = {
  escritorioId: string;
  usuarioId: string;
  papel: 'ADMIN' | 'ANALISTA';
};

export type LembreteDto = {
  id: string;
  titulo: string;
  venceEm: string;
  admissaoId: string | null;
  situacao: Situacao;
  atrasado: boolean;
  diasAteVencer: number;
  criadoEm: string;
  concluidoEm: string | null;
};

export type ResumoLembretes = {
  atrasados: number;
  hoje: number;
  proximos7Dias: number;
};

// Linha lida do banco (titulo ainda cifrado).
type Linha = {
  id: string;
  titulo: string;
  venceEm: Date;
  admissaoId: string | null;
  criadoEm: Date;
  concluidoEm: Date | null;
};

const LIMITE_LISTA = 200;
const JANELA_PROXIMOS_DIAS = 7;
const SELECAO = {
  id: true,
  titulo: true,
  venceEm: true,
  admissaoId: true,
  criadoEm: true,
  concluidoEm: true,
} as const;

// As mensagens nunca trazem titulo nem valor digitado. Titulo nunca vai para log.
@Injectable()
export class LembretesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly criptografia: CriptografiaService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    private readonly mensagens: MensagensService,
    private readonly pendenciasRegra: PendenciasRegraRepositorio,
  ) {}

  // O id e gerado antes de cifrar: ele entra no AAD do titulo.
  async criar(
    escritorioId: string,
    usuarioId: string,
    dto: CriarLembreteDto,
  ): Promise<LembreteDto> {
    const titulo = tituloValido(dto.titulo);
    const venceEm = diaCivilValido(dto.venceEm, 'venceEm');
    const admissaoId = dto.admissaoId ?? null;
    return this.tenant.run(
      escritorioId,
      (tx) =>
        this.criarEm(tx, escritorioId, usuarioId, {
          titulo,
          venceEm,
          admissaoId,
        }),
      { usuarioId },
    );
  }

  // Mesma regra e mesma trilha de criar, dentro da transacao de quem chama (ex.: aceite de pendencia).
  // Titulo e dia civil chegam validados.
  async criarEm(
    tx: Tx,
    escritorioId: string,
    usuarioId: string,
    dados: { titulo: string; venceEm: string; admissaoId?: string | null },
  ): Promise<LembreteDto> {
    const admissaoId = dados.admissaoId ?? null;
    const id = randomUUID();
    if (admissaoId !== null) {
      await this.exigirAdmissao(tx, escritorioId, admissaoId);
    }
    const criado = await tx.lembrete.create({
      data: {
        id,
        escritorioId,
        titulo: this.cifrar(escritorioId, id, dados.titulo),
        venceEm: diaComoData(dados.venceEm),
        admissaoId,
        criadoPorId: usuarioId,
      },
      select: SELECAO,
    });
    await this.auditoria.registrar(
      tx,
      { escritorioId, usuarioId },
      'CRIOU',
      'Lembrete',
      id,
    );
    return this.paraDto(escritorioId, criado, this.relogio());
  }

  // Abertos por vencimento (padrao), concluidos por conclusao mais recente, ou todos. Teto de 200.
  async listar(
    escritorioId: string,
    consulta: ListarLembretesDto,
  ): Promise<{ itens: LembreteDto[] }> {
    const situacao = consulta.situacao ?? 'ABERTOS';
    const where: Prisma.LembreteWhereInput = { escritorioId };
    if (situacao === 'ABERTOS') where.concluidoEm = null;
    if (situacao === 'CONCLUIDOS') where.concluidoEm = { not: null };
    if (consulta.admissaoId !== undefined) {
      where.admissaoId = consulta.admissaoId;
    }
    if (consulta.ate !== undefined) {
      where.venceEm = {
        lte: diaComoData(diaCivilValido(consulta.ate, 'ate')),
      };
    }
    const orderBy: Prisma.LembreteOrderByWithRelationInput[] =
      situacao === 'CONCLUIDOS'
        ? [{ concluidoEm: 'desc' }, { id: 'desc' }]
        : [{ venceEm: 'asc' }, { criadoEm: 'asc' }, { id: 'asc' }];
    const agora = this.relogio();
    return this.tenant.run(escritorioId, async (tx) => {
      const linhas = await tx.lembrete.findMany({
        where,
        orderBy,
        take: LIMITE_LISTA,
        select: SELECAO,
      });
      return {
        itens: linhas.map((l) => this.paraDto(escritorioId, l, agora)),
      };
    });
  }

  // Contagens de lembretes abertos, pelo dia civil de Sao Paulo.
  resumo(escritorioId: string): Promise<ResumoLembretes> {
    const agora = this.relogio();
    const { inicio, fim } = faixaComecaAte(agora, JANELA_PROXIMOS_DIAS);
    return this.tenant.run(escritorioId, async (tx) => {
      const aberto = { escritorioId, concluidoEm: null };
      const atrasados = await tx.lembrete.count({
        where: { ...aberto, venceEm: { lt: inicio } },
      });
      const hoje = await tx.lembrete.count({
        where: { ...aberto, venceEm: inicio },
      });
      const proximos7Dias = await tx.lembrete.count({
        where: { ...aberto, venceEm: { gt: inicio, lte: fim } },
      });
      return { atrasados, hoje, proximos7Dias };
    });
  }

  // Titulo e/ou data. Corpo sem nenhum dos dois = 400.
  async atualizar(
    escritorioId: string,
    usuarioId: string,
    id: string,
    dto: AtualizarLembreteDto,
  ): Promise<LembreteDto> {
    if (dto.titulo === undefined && dto.venceEm === undefined) {
      throw new BadRequestException('nada para alterar');
    }
    const dados: Prisma.LembreteUpdateManyMutationInput = {};
    if (dto.titulo !== undefined) {
      dados.titulo = this.cifrar(escritorioId, id, tituloValido(dto.titulo));
    }
    if (dto.venceEm !== undefined) {
      dados.venceEm = diaComoData(diaCivilValido(dto.venceEm, 'venceEm'));
    }
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { count } = await tx.lembrete.updateMany({
          where: { id, escritorioId },
          data: dados,
        });
        if (count !== 1) throw new NotFoundException('nao encontrado');
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'ALTEROU',
          'Lembrete',
          id,
        );
        return this.obter(tx, escritorioId, id, agora);
      },
      { usuarioId },
    );
  }

  // Idempotente: concluir de novo devolve o lembrete como estava (mesmo concluidoEm).
  concluir(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<LembreteDto> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { count } = await tx.lembrete.updateMany({
          where: { id, escritorioId, concluidoEm: null },
          data: { concluidoEm: agora, concluidoPorId: usuarioId },
        });
        if (count === 1) {
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'CONCLUIU',
            'Lembrete',
            id,
          );
        }
        return this.obter(tx, escritorioId, id, agora);
      },
      { usuarioId },
    );
  }

  // Idempotente: reabrir um aberto nao muda nada.
  reabrir(
    escritorioId: string,
    usuarioId: string,
    id: string,
  ): Promise<LembreteDto> {
    const agora = this.relogio();
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const { count } = await tx.lembrete.updateMany({
          where: { id, escritorioId, concluidoEm: { not: null } },
          data: { concluidoEm: null, concluidoPorId: null },
        });
        if (count === 1) {
          await this.auditoria.registrar(
            tx,
            { escritorioId, usuarioId },
            'REABRIU',
            'Lembrete',
            id,
          );
        }
        return this.obter(tx, escritorioId, id, agora);
      },
      { usuarioId },
    );
  }

  // So ADMIN ou quem criou apaga. Outro analista recebe 403, depois de achar o lembrete no escritorio.
  excluir(ator: AtorLembrete, id: string): Promise<void> {
    const { escritorioId, usuarioId, papel } = ator;
    return this.tenant.run(
      escritorioId,
      async (tx) => {
        const linha = await tx.lembrete.findFirst({
          where: { id, escritorioId },
          select: { criadoPorId: true },
        });
        if (!linha) throw new NotFoundException('nao encontrado');
        if (papel !== 'ADMIN' && linha.criadoPorId !== usuarioId) {
          throw new ForbiddenException(
            'sem permissao para apagar este lembrete',
          );
        }
        if (
          await this.pendenciasRegra.temPendenciaAceita(tx, escritorioId, id)
        ) {
          throw new ConflictException(
            'lembrete veio de uma sugestao: conclua em vez de apagar',
          );
        }
        await tx.lembrete.deleteMany({ where: { id, escritorioId } });
        await this.auditoria.registrar(
          tx,
          { escritorioId, usuarioId },
          'EXCLUIU',
          'Lembrete',
          id,
        );
      },
      { usuarioId },
    );
  }

  // POST /lembretes/avisar-vencidos (ADMIN, mensageria M3): um e-mail por usuario agregando
  // seus lembretes abertos vencidos (venceEm <= hoje). Dedupe pelo dia (origem LEMBRETE +
  // referenciaId = usuarioId + diaChave): rodar duas vezes no mesmo dia nao reavisa. Quem nao
  // tem e-mail (linha de usuario sumida) conta semEmail e nao trava os demais.
  async avisarVencidos(
    escritorioId: string,
    usuarioId: string,
  ): Promise<{ avisados: number; jaAvisados: number; semEmail: number }> {
    const hoje = hojeEmSaoPaulo(this.relogio());
    type Item = { titulo: string; dia: string };
    const plano = await this.tenant.run(
      escritorioId,
      async (tx) => {
        const vencidos = await tx.lembrete.findMany({
          where: {
            escritorioId,
            concluidoEm: null,
            venceEm: { lte: diaComoData(hoje) },
          },
          select: { id: true, titulo: true, venceEm: true, criadoPorId: true },
          orderBy: [{ venceEm: 'asc' }],
        });
        const grupos = new Map<string, Item[]>();
        for (const linha of vencidos) {
          const itens = grupos.get(linha.criadoPorId) ?? [];
          itens.push({
            titulo: this.decifrar(escritorioId, linha.id, linha.titulo),
            dia: diaCivil(linha.venceEm),
          });
          grupos.set(linha.criadoPorId, itens);
        }
        const saida = { avisados: 0, jaAvisados: 0, semEmail: 0 };
        if (grupos.size === 0) return { saida, envios: [] };
        const donos = await tx.usuario.findMany({
          where: { escritorioId, id: { in: [...grupos.keys()] } },
          select: { id: true, nome: true, email: true },
        });
        const envios: {
          donoId: string;
          email: string;
          nome: string;
          itens: Item[];
        }[] = [];
        for (const [donoId, itens] of grupos) {
          const jaAvisado = await tx.mensagemEmail.findFirst({
            where: {
              escritorioId,
              origem: 'LEMBRETE',
              referenciaId: donoId,
              diaChave: hoje,
            },
            select: { id: true },
          });
          if (jaAvisado) {
            saida.jaAvisados += 1;
            continue;
          }
          const dono = donos.find((u) => u.id === donoId);
          if (!dono?.email) {
            saida.semEmail += 1;
            continue;
          }
          envios.push({ donoId, email: dono.email, nome: dono.nome, itens });
        }
        return { saida, envios };
      },
      { usuarioId },
    );
    for (const envio of plano.envios) {
      const corpo = [
        `Olá, ${envio.nome}!`,
        '',
        ...envio.itens.map(
          (i) =>
            `- ${i.titulo} (vence ${i.dia.slice(8, 10)}/${i.dia.slice(5, 7)}/${i.dia.slice(0, 4)})`,
        ),
        '',
        'Praxis.rh',
      ].join('\n');
      try {
        await this.mensagens.encaminhar(escritorioId, usuarioId, {
          origem: 'LEMBRETE',
          destinatario: envio.email,
          assunto: `Lembretes vencendo (${envio.itens.length})`,
          corpo,
          referenciaId: envio.donoId,
          diaChave: hoje,
          aguardar: false,
        });
        plano.saida.avisados += 1;
      } catch {
        // fila fora do ar: o proximo POST nao reavisa quem ja foi; quem falhou aqui pode ser
        // avisado depois (nenhuma linha foi criada).
      }
    }
    return plano.saida;
  }

  private async obter(
    tx: Tx,
    escritorioId: string,
    id: string,
    agora: Date,
  ): Promise<LembreteDto> {
    const linha = await tx.lembrete.findFirst({
      where: { id, escritorioId },
      select: SELECAO,
    });
    if (!linha) throw new NotFoundException('nao encontrado');
    return this.paraDto(escritorioId, linha, agora);
  }

  // Admissao de outro escritorio = 404 generico, igual a inexistente.
  private async exigirAdmissao(
    tx: Tx,
    escritorioId: string,
    admissaoId: string,
  ): Promise<void> {
    const achada = await tx.admissao.findFirst({
      where: { id: admissaoId, escritorioId },
      select: { id: true },
    });
    if (!achada) throw new NotFoundException('nao encontrado');
  }

  private paraDto(
    escritorioId: string,
    linha: Linha,
    agora: Date,
  ): LembreteDto {
    const venceEm = diaCivil(linha.venceEm);
    const situacao: Situacao = linha.concluidoEm ? 'CONCLUIDO' : 'ABERTO';
    return {
      id: linha.id,
      titulo: this.decifrar(escritorioId, linha.id, linha.titulo),
      venceEm,
      admissaoId: linha.admissaoId,
      situacao,
      atrasado: estaAtrasado(venceEm, situacao, agora),
      diasAteVencer: diasAteVencer(venceEm, agora),
      criadoEm: linha.criadoEm.toISOString(),
      concluidoEm: linha.concluidoEm ? linha.concluidoEm.toISOString() : null,
    };
  }

  private cifrar(escritorioId: string, id: string, titulo: string): string {
    return this.criptografia.cifrar(
      escritorioId,
      titulo,
      aadDoLembrete(id, escritorioId),
    );
  }

  private decifrar(escritorioId: string, id: string, valor: string): string {
    return this.criptografia.decifrar(
      escritorioId,
      valor,
      aadDoLembrete(id, escritorioId),
    );
  }
}
