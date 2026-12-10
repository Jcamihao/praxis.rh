import { computed, inject, Injectable, signal } from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import {
  CarregarLinhasUseCase,
  type LinhaComPessoa,
} from '../../aplicacao/carregar-linhas.use-case';
import {
  BaixarHoleritePdfUseCase,
  ObterCompetenciaUseCase,
} from '../../aplicacao/folha.use-cases';
import {
  ehLiquidoNegativo,
  totaisDasLinhas,
  liquidoTotal,
  nomeMes,
  numeroDeLinhasComAviso,
  numeroMes,
  reais,
  type Competencia,
} from '../../dominio/folha';

/** Linhas da competência (F3): uma por pessoa, com as verbas abertas pela linha e o holerite em PDF. */
@Injectable()
export class TelaFolhaLinhasService {
  private readonly obter = inject(ObterCompetenciaUseCase);
  private readonly carregarLinhas = inject(CarregarLinhasUseCase);
  private readonly baixarPdf = inject(BaixarHoleritePdfUseCase);
  private readonly listarEmpresas = inject(ListarEmpresasUseCase);
  private readonly download = inject(ServicoDownload);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoErro = signal(false);
  readonly baixando = signal<string | null>(null);
  readonly abertaId = signal<string | null>(null);
  readonly competencia = signal<Competencia | null>(null);
  readonly empresaNome = signal('');
  readonly linhas = signal<LinhaComPessoa[]>([]);

  readonly titulo = computed(() => {
    const c = this.competencia();
    return c ? `${nomeMes(c.mes)} ${c.ano}` : '';
  });
  readonly subtitulo = computed(() => {
    const c = this.competencia();
    if (!c) return '';
    return `${nomeMes(c.mes)} ${c.ano} · ${this.empresaNome()}`;
  });
  readonly totais = computed(() => totaisDasLinhas(this.linhas()));
  readonly semLinhas = computed(() => this.linhas().length === 0);
  readonly temNegativo = computed(() => this.linhas().some(ehLiquidoNegativo));
  readonly estatisticas = computed(() => [
    { valor: String(this.linhas().length), rotulo: 'pessoas' },
    { valor: reais(liquidoTotal(this.linhas())), rotulo: 'líquido' },
    {
      valor: String(numeroDeLinhasComAviso(this.linhas())),
      rotulo: 'avisos',
      destaque: true,
    },
  ]);

  private empresaClienteId = '';
  private ano = 0;
  private competenciaId = '';

  preparar(empresaClienteId: string, ano: number, competenciaId: string): void {
    this.empresaClienteId = empresaClienteId;
    this.ano = ano;
    this.competenciaId = competenciaId;
  }

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [competencia, pagina] = await Promise.all([
        this.obter.executar(
          this.empresaClienteId,
          this.ano,
          this.competenciaId,
        ),
        this.listarEmpresas.executar(1, 100),
      ]);
      this.competencia.set(competencia);
      this.empresaNome.set(
        pagina.itens.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
      const dados = await this.carregarLinhas.executar(this.competenciaId);
      this.linhas.set(dados.linhas);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar as linhas.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  alternar(linhaId: string): void {
    this.abertaId.set(this.abertaId() === linhaId ? null : linhaId);
  }

  async holerite(linha: LinhaComPessoa): Promise<void> {
    const competencia = this.competencia();
    if (!competencia) return;
    this.baixando.set(linha.id);
    this.aviso.set(null);
    try {
      const pdf = await this.baixarPdf.executar(linha.id);
      const nome = `holerite-${competencia.ano}-${numeroMes(competencia.mes)}-${linha.id.slice(0, 8)}.pdf`;
      this.download.salvar(pdf, nome);
    } catch (falha) {
      this.avisoErro.set(true);
      this.aviso.set(
        mensagemDeFalha(falha, 'Não foi possível baixar o holerite.'),
      );
    } finally {
      this.baixando.set(null);
    }
  }
}
