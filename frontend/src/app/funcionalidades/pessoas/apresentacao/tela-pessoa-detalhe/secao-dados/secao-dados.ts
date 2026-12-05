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
import {
  formatarCpf,
  formatarTelefone,
} from '../../../../admissoes/dominio/mascaras';
import {
  mascararCpf,
  mascararTelefone,
} from '../../../dominio/formulario-pessoa';
import { CampoFormulario } from '../../campo-formulario/campo-formulario';
import { TelaPessoaDetalheService } from '../tela-pessoa-detalhe.service';

/** Aba Dados: cartão com os dados pessoais e, ao editar, os mesmos campos em formulário. */
@Component({
  selector: 'prax-secao-dados',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoFormulario, Icone, SecaoEditorial],
  templateUrl: './secao-dados.html',
  styleUrl: './secao-dados.scss',
})
export class SecaoDados {
  protected readonly servico = inject(TelaPessoaDetalheService);
  protected readonly mascararCpf = mascararCpf;
  protected readonly mascararTelefone = mascararTelefone;
  protected readonly mascararData = mascararData;

  /** Rótulo e valor de cada dado; o que a API não tem vira "Não informado". */
  protected readonly itens = computed(() => {
    const d = this.servico.detalhe();
    if (!d) return [];
    const ou = (valor: string | null) => valor ?? 'Não informado';
    return [
      { rotulo: 'Nome', valor: d.nome },
      { rotulo: 'CPF', valor: ou(formatarCpf(d.cpf)) },
      { rotulo: 'Telefone', valor: ou(formatarTelefone(d.telefone)) },
      { rotulo: 'RG', valor: ou(d.rg) },
      {
        rotulo: 'Nascimento',
        valor: ou(d.nascimento ? isoParaBr(d.nascimento) : null),
      },
      { rotulo: 'Endereço', valor: ou(d.endereco) },
    ];
  });

  protected salvar(evento: Event): void {
    evento.preventDefault();
    void this.servico.salvarDados();
  }
}
