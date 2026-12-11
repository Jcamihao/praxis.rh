import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { PessoasDaFolha } from '../../aplicacao/pessoas-da-folha';
import {
  LancarParcelaDecimoUseCase,
  ParcelasDecimoUseCase,
  ProgressaoDecimoUseCase,
} from '../../aplicacao/decimo.use-cases';
import {
  linhaDecimo,
  type LinhaDecimo,
  type ParcelaDecimo,
  type ReciboParcelaDecimo,
} from '../../dominio/decimo-terceiro';
import { mensagemDeGravacao } from '../mensagem-gravacao';

/** 13º (F7): parcelas do ano por pessoa. Cada lançamento guarda o recibo na linha; não toca competência. */
@Injectable()
export class TelaFolhaDecimoService {
  private readonly progressao = inject(ProgressaoDecimoUseCase);
  private readonly parcelas = inject(ParcelasDecimoUseCase);
  private readonly lancar = inject(LancarParcelaDecimoUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly pessoas = inject(PessoasDaFolha);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly erroLancamento = signal<string | null>(null);
  readonly empresaNome = signal('');
  readonly linhas = signal<LinhaDecimo[]>([]);
  readonly recibos = signal<ReciboParcelaDecimo[]>([]);
  readonly ocupado = signal<string | null>(null);

  readonly subtitulo = computed(() => {
    const nome = this.empresaNome();
    return nome ? `${nome} · ${this.ano}` : String(this.ano);
  });
  readonly estatisticas = computed(() => [
    { valor: String(this.linhas().length), rotulo: 'pessoas' },
    {
      valor: String(this.linhas().filter((l) => !l.podeLancar).length),
      rotulo: 'com pendência',
      destaque: true,
    },
  ]);

  private empresaClienteId = '';
  ano = 0;

  preparar(empresaClienteId: string, ano: number): void {
    this.empresaClienteId = empresaClienteId;
    this.ano = ano;
  }

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresaClienteId ||= empresas[0]?.id ?? '';
      this.ano ||= new Date().getFullYear();
      const [dados, pessoas, lancadas] = await Promise.all([
        this.progressao.executar(this.empresaClienteId, this.ano),
        this.pessoas.porVinculo(),
        this.parcelas.executar(this.empresaClienteId, this.ano),
      ]);
      this.recibos.set(lancadas.itens);
      this.empresaNome.set(
        empresas.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
      this.linhas.set(
        dados.itens.map((item) =>
          linhaDecimo(item, pessoas.get(item.vinculoId)),
        ),
      );
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, 'Não foi possível carregar o 13º.'));
    } finally {
      this.carregando.set(false);
    }
  }

  recibo(
    vinculoId: string,
    parcela: ParcelaDecimo,
  ): ReciboParcelaDecimo | undefined {
    return this.recibos().find(
      (r) => r.vinculoId === vinculoId && r.parcela === parcela,
    );
  }

  async lancarParcela(
    linha: LinhaDecimo,
    parcela: ParcelaDecimo,
  ): Promise<void> {
    this.ocupado.set(`${linha.vinculoId}:${parcela}`);
    this.erroLancamento.set(null);
    try {
      const recibo = await this.lancar.executar(
        linha.vinculoId,
        this.ano,
        parcela,
      );
      this.recibos.update((lista) => [...lista, recibo]);
    } catch (falha) {
      this.erroLancamento.set(
        mensagemDeGravacao(falha, 'Não foi possível lançar a parcela.'),
      );
    } finally {
      this.ocupado.set(null);
    }
  }
}
