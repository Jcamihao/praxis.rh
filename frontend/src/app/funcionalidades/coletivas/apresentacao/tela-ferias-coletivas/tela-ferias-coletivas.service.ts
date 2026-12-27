import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { hojeSaoPaulo } from '../../../ausencias/dominio/ausencias';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type {
  FormaPilulaDp,
  TomPilulaDp,
} from '../../../../compartilhado/pilula-status/pilula-status';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  CriarFeriasColetivasUseCase,
  ListarFeriasColetivasUseCase,
} from '../../aplicacao/ferias-coletivas.use-cases';
import {
  DESTINATARIOS_AVISO,
  FALHA_CRIACAO,
  MENSAGENS_ERRO_CRIACAO,
  ROTULO_DESTINATARIO,
  ROTULO_SITUACAO,
  avisoRegistradoEm,
  mensagemDeErroColetivas,
  type DestinatarioAviso,
  type FeriasColetivaDto,
  type NovaColetiva,
  type SituacaoColetiva,
} from '../../dominio/ferias-coletivas';

export type OpcaoEmpresa = { id: string; nome: string };
export type PilulaSituacao = {
  rotulo: string;
  tom: TomPilulaDp;
  forma: FormaPilulaDp;
};
export type MarcaAviso = {
  destinatario: DestinatarioAviso;
  curto: string;
  em: string | null;
};
export type LinhaColetiva = {
  id: string;
  inicio: string;
  fim: string;
  situacao: SituacaoColetiva;
  pilula: PilulaSituacao;
  avisos: MarcaAviso[];
  criadoBr: string;
};

export const PILULA_DA_SITUACAO: Record<SituacaoColetiva, PilulaSituacao> = {
  PLANEJADA: { rotulo: ROTULO_SITUACAO.PLANEJADA, tom: 'azul', forma: 'anel' },
  APLICADA: { rotulo: ROTULO_SITUACAO.APLICADA, tom: 'oliva', forma: 'cheio' },
  CANCELADA: {
    rotulo: ROTULO_SITUACAO.CANCELADA,
    tom: 'cinza',
    forma: 'traco',
  },
};

const ROTULO_CURTO: Record<DestinatarioAviso, string> = {
  MINISTERIO: 'Min',
  SINDICATO: 'Sind',
  LOCAL: 'Local',
};

const FALHA_CARREGAR =
  'Não deu para carregar as férias coletivas. Tente de novo.';
const ANO = /^\d{4}$/;

/** Lista de férias coletivas: uma empresa e um ano por vez; só a leitura mais recente escreve na tela. */
@Injectable()
export class TelaFeriasColetivasService {
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly listar = inject(ListarFeriasColetivasUseCase);
  private readonly criar = inject(CriarFeriasColetivasUseCase);
  private readonly router = inject(Router);
  private ultima = 0;

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly empresas = signal<OpcaoEmpresa[]>([]);
  readonly empresaId = signal<string | null>(null);
  readonly ano = signal(hojeSaoPaulo(new Date()).slice(0, 4));
  /** Anos nas abas do filtro: o atual (campanhas em curso) e o próximo (planejamento). */
  readonly anos = [
    this.ano(),
    String(Number(this.ano()) + 1),
  ] as readonly string[];
  readonly itens = signal<FeriasColetivaDto[]>([]);
  readonly dialogoAberto = signal(false);
  readonly salvandoNovo = signal(false);
  readonly erroNovo = signal<string | null>(null);

  readonly nomeEmpresa = computed(
    () =>
      this.empresas().find((empresa) => empresa.id === this.empresaId())
        ?.nome ?? '',
  );
  readonly semEmpresas = computed(
    () => !this.carregando() && this.empresas().length === 0,
  );
  readonly linhas = computed<LinhaColetiva[]>(() =>
    this.itens().map((item) => ({
      id: item.id,
      inicio: item.inicio,
      fim: item.fim,
      situacao: item.situacao,
      pilula: PILULA_DA_SITUACAO[item.situacao],
      avisos: DESTINATARIOS_AVISO.map((destinatario) => ({
        destinatario,
        curto: ROTULO_CURTO[destinatario],
        em: avisoRegistradoEm(item, destinatario),
      })),
      criadoBr: formatarDataIso(item.criadoEm.slice(0, 10)),
    })),
  );

  async iniciar(): Promise<void> {
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      if (requisicao !== this.ultima) return;
      this.empresas.set(empresas.map(({ id, nome }) => ({ id, nome })));
      this.empresaId.set(empresas[0]?.id ?? null);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
        this.carregando.set(false);
      }
      return;
    }
    await this.carregarLista();
  }

  escolherEmpresa(id: string): void {
    if (id === this.empresaId()) return;
    this.empresaId.set(id);
    void this.carregarLista();
  }

  escolherAno(valor: string): void {
    const ano = valor.trim();
    if (!ANO.test(ano) || ano === this.ano()) return;
    this.ano.set(ano);
    void this.carregarLista();
  }

  recarregar(): void {
    void this.carregarLista();
  }

  abrirDetalhe(item: LinhaColetiva): void {
    void this.router.navigate(['/ferias-coletivas', item.id]);
  }

  abrirDialogo(): void {
    this.erroNovo.set(null);
    this.dialogoAberto.set(true);
  }

  fecharDialogo(): void {
    if (this.salvandoNovo()) return;
    this.dialogoAberto.set(false);
  }

  /** Sucesso: fecha, recarrega a lista e abre o detalhe da criada. */
  async criarColetiva(nova: NovaColetiva): Promise<void> {
    if (this.salvandoNovo()) return;
    this.salvandoNovo.set(true);
    this.erroNovo.set(null);
    try {
      const criada = await this.criar.executar(nova);
      this.dialogoAberto.set(false);
      await this.carregarLista();
      await this.router.navigate(['/ferias-coletivas', criada.id]);
    } catch (falha) {
      this.erroNovo.set(
        mensagemDeErroColetivas(falha, MENSAGENS_ERRO_CRIACAO, FALHA_CRIACAO),
      );
    } finally {
      this.salvandoNovo.set(false);
    }
  }

  /** Rótulo completo do marcador, para leitor de tela. */
  rotuloAviso(marca: MarcaAviso): string {
    const alvo = ROTULO_DESTINATARIO[marca.destinatario];
    return marca.em
      ? `Aviso ao ${alvo}: registrado em ${formatarDataIso(marca.em)}`
      : `Aviso ao ${alvo}: pendente`;
  }

  private async carregarLista(): Promise<void> {
    const requisicao = ++this.ultima;
    const empresaId = this.empresaId();
    this.erro.set(null);
    if (!empresaId) {
      this.itens.set([]);
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const itens = await this.listar.executar(empresaId, this.ano());
      if (requisicao === this.ultima) this.itens.set(itens);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.itens.set([]);
        this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }
}
