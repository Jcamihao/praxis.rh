import { diaCivil } from '../comum/datas';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  ESTADOS_FINAIS,
  type StatusAdmissao,
  type StatusDocumento,
} from '../admissoes/estado-admissao';
import { diasAteInicio } from '../admissoes/painel';
import { recalcularEstado } from '../admissoes/recalcular-estado';
import { travarAdmissao } from '../admissoes/trava-admissao';
import { DocumentosService } from '../documentos/documentos.service';
import { hashDoToken } from '../links/link-candidato.service';
import { ModulosService } from '../modulos/modulos.service';
import { CAMPOS_CANDIDATO } from '../pessoas/campos';
import { FolhaCandidatoRepositorio } from '../pessoas/folha-candidato.repositorio';
import {
  type DadosCandidato,
  type DadosPessoa,
  PessoasService,
} from '../pessoas/pessoas.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  type AdmissaoPublicaDto,
  type DadosFolhaCandidatoDto,
  type SituacaoDocumentoPublica,
} from './dto';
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
    private readonly folha: FolhaCandidatoRepositorio,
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

  // Campos de folha: so com o modulo FOLHA ligado. Nao recalcula o status da admissao.
  salvarDadosFolha(
    token: unknown,
    ip: string,
    dados: DadosFolhaCandidatoDto,
  ): Promise<AdmissaoPublicaDto> {
    return this.executar(
      token,
      ip,
      async (tx, ctx) => {
        if (!(await this.modulos.estaAtivo(tx, ctx.escritorioId, 'FOLHA'))) {
          throw new BadRequestException('folha indisponivel');
        }
        await this.folha.salvar(tx, ctx.escritorioId, ctx.pessoaId, dados);
        await this.auditoria.registrar(
          tx,
          this.atorDoCandidato(ctx),
          'SALVOU_DADOS',
          'Admissao',
          ctx.admissaoId,
        );
        return this.montarDto(tx, ctx);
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
          if (ESTADOS_FINAIS.includes(travado.status)) {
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
  private recalcularStatus(tx: Tx, ctx: Contexto): Promise<StatusAdmissao> {
    return recalcularEstado(tx, this.pessoas, ctx);
  }

  private async montarDto(tx: Tx, ctx: Contexto): Promise<AdmissaoPublicaDto> {
    const pessoa = await this.pessoas.ler(tx, ctx.escritorioId, ctx.pessoaId);
    const documentos = await tx.documentoEnviado.findMany({
      where: { admissaoId: ctx.admissaoId, escritorioId: ctx.escritorioId },
      orderBy: { tipo: 'asc' },
      select: { tipo: true, obrigatorio: true, status: true },
    });
    const base = {
      empresaNome: ctx.empresaNome,
      cargo: ctx.cargo,
      diasAteInicio: diasAteInicio(diaCivil(ctx.dataInicio), new Date()),
      aberta: !ESTADOS_FINAIS.includes(ctx.status),
      dados: paraDadosPublicos(pessoa),
      documentos: documentos.map((d) => ({
        tipo: d.tipo,
        obrigatorio: d.obrigatorio,
        situacao: situacaoPublica(d.status as StatusDocumento),
      })),
    };
    if (!(await this.modulos.estaAtivo(tx, ctx.escritorioId, 'FOLHA'))) {
      return { ...base, perfil: 'PESSOA' };
    }
    return {
      ...base,
      perfil: 'PESSOA_FOLHA',
      folha: await this.folha.ler(tx, ctx.escritorioId, ctx.pessoaId),
    };
  }

  private atorDoCandidato(ctx: Contexto) {
    return { escritorioId: ctx.escritorioId, usuarioId: null };
  }
}
