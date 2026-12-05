import { inject, Injectable, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import {
  CarregarPontoPessoaUseCase,
  type PainelPontoPessoa,
} from '../../aplicacao/carregar-ponto-pessoa.use-case';
import {
  ApagarAjusteBancoUseCase,
  ApagarFeriadoPontoUseCase,
  CriarAjusteBancoUseCase,
  CriarFeriadoPontoUseCase,
  SalvarJornadaPontoUseCase,
} from '../../aplicacao/configuracao-ponto.use-cases';
import {
  mesAtualSaoPaulo,
  somarMes,
  type JornadaPonto,
} from '../../dominio/ponto';

/** Estado da tela de uma pessoa no ponto. O mês vai na consulta; o resto é orquestração dos use-cases. */
@Injectable()
export class TelaPontoPessoaService {
  private readonly carregar = inject(CarregarPontoPessoaUseCase);
  private readonly pessoas = inject(CarregarPainelPessoasUseCase);
  private readonly salvarJornadaUc = inject(SalvarJornadaPontoUseCase);
  private readonly criarAjuste = inject(CriarAjusteBancoUseCase);
  private readonly apagarAjuste = inject(ApagarAjusteBancoUseCase);
  private readonly criarFeriado = inject(CriarFeriadoPontoUseCase);
  private readonly apagarFeriado = inject(ApagarFeriadoPontoUseCase);
  private ultima = 0;

  readonly vinculoId = signal('');
  readonly nome = signal('');
  readonly mes = signal(mesAtualSaoPaulo(new Date()));
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelPontoPessoa | null>(null);
  readonly ocupado = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly erroForm = signal<string | null>(null);

  async iniciar(vinculoId: string): Promise<void> {
    this.vinculoId.set(vinculoId);
    const pessoas = await this.pessoas
      .executar({ situacao: 'TODOS' })
      .catch(() => null);
    const achada = pessoas?.areas
      .flatMap((area) => area.itens)
      .find((pessoa) => pessoa.vinculoId === vinculoId);
    this.nome.set(achada?.nome ?? 'Pessoa');
    await this.atualizar();
  }

  async mudarMes(delta: number): Promise<void> {
    this.mes.set(somarMes(this.mes(), delta));
    await this.atualizar();
  }

  async atualizar(): Promise<void> {
    const requisicao = ++this.ultima;
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const painel = await this.carregar.executar(this.vinculoId(), this.mes());
      if (requisicao === this.ultima) this.painel.set(painel);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar o ponto desta pessoa. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }

  /** Executa uma escrita, recarrega o mês e avisa; erros do formulário ficam em erroForm. */
  async executar(
    acao: () => Promise<unknown>,
    sucesso: string,
    padrao: string,
  ): Promise<boolean> {
    if (this.ocupado()) return false;
    this.ocupado.set(true);
    this.erroForm.set(null);
    try {
      await acao();
      await this.atualizar();
      this.mostrarAviso(sucesso);
      return true;
    } catch (falha) {
      this.erroForm.set(mensagemDeFalha(falha, padrao));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  salvarJornada(jornada: JornadaPonto): Promise<boolean> {
    return this.executar(
      () => this.salvarJornadaUc.executar(this.vinculoId(), jornada),
      'Jornada salva.',
      'Não deu para salvar a jornada. Tente de novo.',
    );
  }

  lancarAjuste(ajuste: {
    dia: string;
    minutos: number;
    motivo: string;
  }): Promise<boolean> {
    return this.executar(
      () => this.criarAjuste.executar(this.vinculoId(), ajuste),
      'Ajuste lançado.',
      'Não deu para lançar o ajuste. Tente de novo.',
    );
  }

  removerAjuste(id: string): Promise<boolean> {
    return this.executar(
      () => this.apagarAjuste.executar(this.vinculoId(), id),
      'Ajuste removido.',
      'Não deu para remover o ajuste. Tente de novo.',
    );
  }

  adicionarFeriado(feriado: { dia: string; nome: string }): Promise<boolean> {
    return this.executar(
      () => this.criarFeriado.executar(feriado),
      'Feriado adicionado.',
      'Não deu para adicionar o feriado. Tente de novo.',
    );
  }

  removerFeriado(id: string): Promise<boolean> {
    return this.executar(
      () => this.apagarFeriado.executar(id),
      'Feriado removido.',
      'Não deu para remover o feriado. Tente de novo.',
    );
  }

  private mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    setTimeout(() => this.aviso.set(null), 2400);
  }
}
