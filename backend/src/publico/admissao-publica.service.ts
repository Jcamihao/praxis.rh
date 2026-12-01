import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  calcularStatus,
  type StatusAdmissao,
  type StatusDocumento,
} from '../admissoes/estado-admissao';
import { diasAteInicio } from '../admissoes/painel';
import { travarAdmissao } from '../admissoes/trava-admissao';
import { DocumentosService } from '../documentos/documentos.service';
import { hashDoToken } from '../links/link-candidato.service';
import { ModulosService } from '../modulos/modulos.service';
import { CAMPOS_CANDIDATO } from '../pessoas/campos';
import {
  type DadosCandidato,
  type DadosPessoa,
  dadosPreenchidos,
  PessoasService,
} from '../pessoas/pessoas.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { type AdmissaoPublicaDto, type SituacaoDocumentoPublica } from './dto';
import { LinkInvalidoException } from './link-invalido.exception';
import { LimiteCandidato } from './limite-candidato';

type Tx = Prisma.TransactionClient;
type AssumirDono = (escritorioId: string) => Promise<void>;

// Teto do envio de arquivo (5 MB cifrado leva mais que os 5 s padrao da transacao).
const TIMEOUT_ENVIO_MS = 20000;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const SITUACAO: Record<StatusDocumento, SituacaoDocumentoPublica> = {
  PENDENTE: 'FALTA',
  ENVIADO: 'ENVIADO',
  APROVADO: 'ENVIADO',
  ILEGIVEL: 'ILEGIVEL',
};

export function situacaoPublica(
  status: StatusDocumento,
): SituacaoDocumentoPublica {
  return SITUACAO[status];
}

type Contexto = {
  hash: string;
  linkId: string;
  escritorioId: string;
  admissaoId: string;
  pessoaId: string;
  empresaNome: string;
  cargo: string;
  dataInicio: Date;
  status: StatusAdmissao;
};

type Opcoes = { escrita?: boolean; timeoutMs?: number };

// Token com formato errado nem chega ao banco: vira o mesmo "link invalido" de um link inexistente.
function hashDoTokenPublico(token: unknown): string | null {
  return typeof token === 'string' && TOKEN_RE.test(token)
    ? hashDoToken(token)
    : null;
}

function paraDadosPublicos(pessoa: DadosPessoa): AdmissaoPublicaDto['dados'] {
  const dados: AdmissaoPublicaDto['dados'] = { nome: pessoa.nome };
  for (const campo of CAMPOS_CANDIDATO) {
    const valor = pessoa[campo];
    if (valor !== undefined) dados[campo] = valor;
  }
  return dados;
}

@Injectable()
export class AdmissaoPublicaService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly modulos: ModulosService,
    private readonly pessoas: PessoasService,
    private readonly documentos: DocumentosService,
    private readonly limite: LimiteCandidato,
  ) {}

  ler(token: unknown, ip: string): Promise<AdmissaoPublicaDto> {
    return this.executar(token, ip, async (tx, ctx) => {
      await tx.linkCandidato.updateMany({
        where: {
          id: ctx.linkId,
          escritorioId: ctx.escritorioId,
          usadoEm: null,
        },
        data: { usadoEm: new Date() },
      });
      return this.montarDto(tx, ctx);
    });
  }

  salvarDados(
    token: unknown,
    ip: string,
    dados: DadosCandidato,
  ): Promise<AdmissaoPublicaDto> {
    return this.executar(
      token,
      ip,
      async (tx, ctx) => {
        await this.pessoas.salvarDados(
          tx,
          ctx.escritorioId,
          ctx.pessoaId,
          dados,
        );
        await this.auditoria.registrar(
          tx,
          this.atorDoCandidato(ctx),
          'SALVOU_DADOS',
          'Admissao',
          ctx.admissaoId,
        );
        const status = await this.recalcularStatus(tx, ctx);
        return this.montarDto(tx, { ...ctx, status });
      },
      { escrita: true },
    );
  }

  enviarDocumento(
    token: unknown,
    ip: string,
    tipo: string,
    conteudo: Buffer | undefined,
  ): Promise<AdmissaoPublicaDto> {
    return this.executar(
      token,
      ip,
      async (tx, ctx) => {
        this.limite.contarEnvio(ctx.hash);
        if (!conteudo) throw new BadRequestException('arquivo ausente');
        await this.documentos.substituir(
          tx,
          ctx.escritorioId,
          ctx.admissaoId,
          tipo,
          conteudo,
        );
        await this.auditoria.registrar(
          tx,
          this.atorDoCandidato(ctx),
          'ENVIOU_DOCUMENTO',
          'Admissao',
          ctx.admissaoId,
        );
        const status = await this.recalcularStatus(tx, ctx);
        return this.montarDto(tx, { ...ctx, status });
      },
      { escrita: true, timeoutMs: TIMEOUT_ENVIO_MS },
    );
  }

  // Ordem: limite por IP, formato do token, link (policy por hash), escritorio, modulo, admissao.
  // Escrita trava a admissao e confere o link e o estado DEPOIS do lock (novo link revoga o antigo).
  private async executar<T>(
    token: unknown,
    ip: string,
    fn: (tx: Tx, ctx: Contexto) => Promise<T>,
    opcoes: Opcoes = {},
  ): Promise<T> {
    const hash = this.triar(token, ip);
    try {
      return await this.tenant.runLink(
        hash,
        async (tx, assumirDono) => {
          const ctx = await this.abrirLink(tx, hash, assumirDono);
          if (!opcoes.escrita) return fn(tx, ctx);
          await travarAdmissao(tx, ctx.escritorioId, ctx.admissaoId);
          const travado = await this.abrirLink(tx, hash, assumirDono);
          if (travado.status === 'COMPLETA') {
            throw new ConflictException('admissao fechada');
          }
          return fn(tx, travado);
        },
        { timeoutMs: opcoes.timeoutMs },
      );
    } catch (erro) {
      if (erro instanceof LinkInvalidoException)
        this.limite.registrarFalhaDeToken(ip);
      throw erro;
    }
  }

  // Triagem barata, sem corpo e sem banco: limite por IP (vale ate para link valido, senao o atacante
  // testa token sem custo) e formato do token. Devolve o hash.
  triar(token: unknown, ip: string): string {
    this.limite.exigirIpLiberado(ip);
    const hash = hashDoTokenPublico(token);
    if (hash === null) {
      this.limite.registrarFalhaDeToken(ip);
      throw new LinkInvalidoException();
    }
    return hash;
  }

  // Link vigente, modulo ADMISSAO ligado e admissao nao cancelada. Qualquer falha = link invalido.
  private async abrirLink(
    tx: Tx,
    hash: string,
    assumirDono: AssumirDono,
  ): Promise<Contexto> {
    const link = await tx.linkCandidato.findFirst({
      where: { hashToken: hash },
      select: {
        id: true,
        escritorioId: true,
        admissaoId: true,
        expiraEm: true,
        revogadoEm: true,
      },
    });
    if (
      !link ||
      link.revogadoEm !== null ||
      link.expiraEm.getTime() <= Date.now()
    ) {
      throw new LinkInvalidoException();
    }
    await assumirDono(link.escritorioId);
    const ativo = await this.modulos.estaAtivo(
      tx,
      link.escritorioId,
      'ADMISSAO',
    );
    const admissao = await tx.admissao.findFirst({
      where: { id: link.admissaoId, escritorioId: link.escritorioId },
      select: {
        cargo: true,
        dataInicio: true,
        status: true,
        pessoaId: true,
        empresa: { select: { nome: true } },
      },
    });
    if (!ativo || !admissao || admissao.status === 'CANCELADA') {
      throw new LinkInvalidoException();
    }
    return {
      hash,
      linkId: link.id,
      escritorioId: link.escritorioId,
      admissaoId: link.admissaoId,
      pessoaId: admissao.pessoaId,
      empresaNome: admissao.empresa.nome,
      cargo: admissao.cargo,
      dataInicio: admissao.dataInicio,
      status: admissao.status as StatusAdmissao,
    };
  }

  // Estado da admissao recalculado a partir de dados e documentos. Grava so se mudou.
  private async recalcularStatus(
    tx: Tx,
    ctx: Contexto,
  ): Promise<StatusAdmissao> {
    const pessoa = await this.pessoas.ler(tx, ctx.escritorioId, ctx.pessoaId);
    const documentos = await tx.documentoEnviado.findMany({
      where: { admissaoId: ctx.admissaoId, escritorioId: ctx.escritorioId },
      select: { obrigatorio: true, status: true },
    });
    const status = calcularStatus({
      atual: ctx.status,
      dadosPreenchidos: dadosPreenchidos(pessoa),
      documentos: documentos.map((d) => ({
        obrigatorio: d.obrigatorio,
        status: d.status as StatusDocumento,
      })),
    });
    if (status !== ctx.status) {
      await tx.admissao.updateMany({
        where: { id: ctx.admissaoId, escritorioId: ctx.escritorioId },
        data: { status },
      });
    }
    return status;
  }

  private async montarDto(tx: Tx, ctx: Contexto): Promise<AdmissaoPublicaDto> {
    const pessoa = await this.pessoas.ler(tx, ctx.escritorioId, ctx.pessoaId);
    const documentos = await tx.documentoEnviado.findMany({
      where: { admissaoId: ctx.admissaoId, escritorioId: ctx.escritorioId },
      orderBy: { tipo: 'asc' },
      select: { tipo: true, obrigatorio: true, status: true },
    });
    return {
      empresaNome: ctx.empresaNome,
      cargo: ctx.cargo,
      diasAteInicio: diasAteInicio(
        ctx.dataInicio.toISOString().slice(0, 10),
        new Date(),
      ),
      aberta:
        ctx.status === 'AGUARDANDO_CANDIDATO' ||
        ctx.status === 'EM_CONFERENCIA',
      dados: paraDadosPublicos(pessoa),
      documentos: documentos.map((d) => ({
        tipo: d.tipo,
        obrigatorio: d.obrigatorio,
        situacao: situacaoPublica(d.status as StatusDocumento),
      })),
    };
  }

  private atorDoCandidato(ctx: Contexto) {
    return { escritorioId: ctx.escritorioId, usuarioId: null };
  }
}
