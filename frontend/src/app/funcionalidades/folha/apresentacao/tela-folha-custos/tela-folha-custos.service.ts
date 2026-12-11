import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ObterCustosUseCase } from '../../aplicacao/custos.use-case';
import {
  cartoesEncargos,
  cartoesTotais,
  type CartaoCusto,
  type CustosEmpresa,
} from '../../dominio/custos';
import { reais } from '../../dominio/folha';

/** Custos (F9): o que as folhas fechadas do ano custaram, por empresa. Leitura; nada é gravado. */
@Injectable()
export class TelaFolhaCustosService {
  private readonly obter = inject(ObterCustosUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly empresaNome = signal('');
  readonly custos = signal<CustosEmpresa | null>(null);

  readonly semFechadas = computed(
    () => (this.custos()?.competenciasFechadas ?? 0) === 0,
  );
  readonly subtitulo = computed(() => {
    const nome = this.empresaNome();
    return nome ? `${nome} · ${this.ano}` : String(this.ano);
  });
  readonly estatisticas = computed(() => {
    const dados = this.custos();
    return [
      {
        valor: String(dados?.competenciasFechadas ?? 0),
        rotulo: 'competências fechadas',
      },
      { valor: reais(dados?.totais.proventos ?? 0), rotulo: 'proventos' },
    ];
  });
  readonly totais = computed<CartaoCusto[]>(() => {
    const dados = this.custos();
    return dados ? cartoesTotais(dados.totais) : [];
  });
  readonly encargos = computed<CartaoCusto[]>(() => {
    const dados = this.custos();
    return dados ? cartoesEncargos(dados.encargos) : [];
  });
  readonly simples = computed(() => this.custos()?.encargos.simples ?? false);

  private empresaClienteId = '';
  private ano = 0;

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
      const dados = await this.obter.executar(this.empresaClienteId, this.ano);
      this.custos.set(dados);
      this.empresaNome.set(
        empresas.find((e) => e.id === this.empresaClienteId)?.nome ?? '',
      );
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar os custos.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }
}
