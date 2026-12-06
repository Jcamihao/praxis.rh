import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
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

/** Aba Vínculos: um cartão por empresa, edição na própria linha e o formulário de Novo vínculo. */
@Component({
  selector: 'prax-secao-vinculos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoFormulario, Icone, SecaoEditorial],
  templateUrl: './secao-vinculos.html',
  styleUrl: './secao-vinculos.scss',
})
export class SecaoVinculos {
  protected readonly servico = inject(TelaPessoaDetalheService);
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
