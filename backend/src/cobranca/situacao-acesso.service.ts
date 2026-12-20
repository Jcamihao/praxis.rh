import { Inject, Injectable, Logger } from '@nestjs/common';
import { CacheFatosCobranca } from './cache-fatos-cobranca';
import {
  situacaoDeAcesso,
  type SituacaoDeAcesso,
} from './dominio/situacao-de-acesso';
import { RELOGIO, type Relogio } from './relogio';
import {
  type FatosDeCobranca,
  SituacaoAcessoRepositorio,
} from './situacao-acesso.repositorio';

export type AcessoDoEscritorio = SituacaoDeAcesso & {
  urlPagamento: string | null;
};

const LIBERADO: AcessoDoEscritorio = {
  acesso: 'LIBERADO',
  diasDeAtraso: 0,
  motivo: null,
  urlPagamento: null,
};

// A data de vencimento (@db.Date) chega a meia-noite UTC; meio-dia UTC cai no mesmo dia civil de SP.
const MEIO_DIA_MS = 12 * 60 * 60 * 1000;

// Falha de consulta nao bloqueia: libera e registra sem dado pessoal (so fatos bloqueiam).
const MENSAGEM_FALHA = 'situacao de acesso indisponivel: acesso liberado';

@Injectable()
export class SituacaoAcessoService {
  private readonly log = new Logger(SituacaoAcessoService.name);

  constructor(
    private readonly repositorio: SituacaoAcessoRepositorio,
    private readonly cache: CacheFatosCobranca,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {}

  async acessoDo(escritorioId: string): Promise<AcessoDoEscritorio> {
    const agora = this.relogio();
    let fatos: FatosDeCobranca | null;
    try {
      fatos = await this.fatosDo(escritorioId, agora);
    } catch {
      this.log.warn(MENSAGEM_FALHA);
      return LIBERADO;
    }
    return this.acessoComFatos(fatos, agora);
  }

  invalidar(escritorioId: string): void {
    this.cache.invalidar(escritorioId);
  }

  private async fatosDo(
    escritorioId: string,
    agora: Date,
  ): Promise<FatosDeCobranca | null> {
    const guardados = this.cache.obter(escritorioId, agora);
    if (guardados !== undefined) return guardados;
    const fatos = await this.repositorio.buscar(escritorioId);
    this.cache.guardar(escritorioId, fatos, agora);
    return fatos;
  }

  private acessoComFatos(
    fatos: FatosDeCobranca | null,
    agora: Date,
  ): AcessoDoEscritorio {
    if (fatos === null) return LIBERADO;
    const { assinaturaCanceladaEm, faturaEmAberto } = fatos;
    const situacao = situacaoDeAcesso(
      {
        // O teste de 14 dias tem regra propria (JwtAuthGuard): aqui nao entra.
        testeAte: null,
        faturaVencidaMaisAntigaEm: faturaEmAberto
          ? new Date(faturaEmAberto.vencimentoEm.getTime() + MEIO_DIA_MS)
          : null,
        assinaturaCanceladaAte: assinaturaCanceladaEm,
      },
      agora,
    );
    if (situacao.motivo === 'DADOS_INVALIDOS') {
      this.log.warn(MENSAGEM_FALHA);
      return LIBERADO;
    }
    return { ...situacao, urlPagamento: faturaEmAberto?.urlPagamento ?? null };
  }
}
