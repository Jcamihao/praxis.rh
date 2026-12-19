import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { isoParaBr, mascararData } from '../../../../../compartilhado/data-br';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import type { VinculoPessoa } from '../../../dominio/cadastro';
import {
  CampoFormulario,
  type OpcaoCampo,
} from '../../campo-formulario/campo-formulario';
import { TelaPessoaDetalheService } from '../tela-pessoa-detalhe.service';
import { BlocoExcecoes } from './bloco-excecoes/bloco-excecoes';
import { BlocoHistorico } from './bloco-historico/bloco-historico';
import { BlocoVinculoAtual } from './bloco-vinculo-atual/bloco-vinculo-atual';
import { VinculosPessoaService } from './vinculos-pessoa.service';

/** Aba Vínculos: um cartão por empresa, edição na própria linha e o formulário de Novo vínculo. */
@Component({
  selector: 'prax-secao-vinculos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    BlocoExcecoes,
    BlocoHistorico,
    BlocoVinculoAtual,
    CampoFormulario,
    Icone,
    SecaoEditorial,
  ],
  providers: [VinculosPessoaService],
  templateUrl: './secao-vinculos.html',
  styleUrl: './secao-vinculos.scss',
})
export class SecaoVinculos {
  protected readonly servico = inject(TelaPessoaDetalheService);
  private readonly leitura = inject(VinculosPessoaService);
  protected readonly mascararData = mascararData;
  protected readonly isoParaBr = isoParaBr;

  protected readonly opcoesEmpresas = computed<OpcaoCampo[]>(() =>
    this.servico
      .empresas()
      .map((empresa) => ({ valor: empresa.id, rotulo: empresa.nome })),
  );
  protected readonly opcoesGestoresNovo = computed<OpcaoCampo[]>(() =>
    this.servico
      .gestoresNovo()
      .map((g) => ({ valor: g.vinculoId, rotulo: g.nome })),
  );
  protected readonly opcoesGestoresEdicao = computed<OpcaoCampo[]>(() =>
    this.servico
      .gestoresEdicao()
      .map((g) => ({ valor: g.vinculoId, rotulo: g.nome })),
  );

  constructor() {
    // Recarrega a leitura quando o vínculo que o hero resume muda ou a pessoa é recarregada (ex.: após editar).
    effect(() => {
      const vinculo = this.servico.vinculoDoHero();
      const detalhe = this.servico.detalhe();
      untracked(() => {
        if (vinculo && detalhe) void this.leitura.carregar(vinculo.id);
      });
    });
  }

  protected gestorDe(vinculo: VinculoPessoa): string {
    if (!vinculo.gestorVinculoId) return 'Sem gestor';
    return (
      this.servico.nomesVinculos().get(vinculo.gestorVinculoId) ??
      'Gestor definido'
    );
  }

  protected funcaoDe(vinculo: VinculoPessoa): string {
    return vinculo.area ? vinculo.cargo + ' · ' + vinculo.area : vinculo.cargo;
  }

  protected salvarEdicao(evento: Event, vinculo: VinculoPessoa): void {
    evento.preventDefault();
    void this.servico.salvarVinculo(vinculo);
  }

  protected salvarNovo(evento: Event): void {
    evento.preventDefault();
    void this.servico.salvarNovoVinculo();
  }
}
