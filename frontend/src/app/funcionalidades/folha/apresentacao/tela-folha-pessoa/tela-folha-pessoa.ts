import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { mascararData } from '../../../../compartilhado/data-br';
import type {
  CampoTextoFolhaPessoa,
  TipoPensao,
} from '../../dominio/mestre-folha';
import { TelaFolhaPessoaService } from './tela-folha-pessoa.service';

/** Folha da pessoa (F5): aba Folha da ficha de Pessoa. Mestre do vínculo: salário, parâmetros, pensão, banco e convenção. */
@Component({
  selector: 'prax-tela-folha-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Icone],
  providers: [TelaFolhaPessoaService],
  templateUrl: './tela-folha-pessoa.html',
})
export class TelaFolhaPessoa implements OnInit {
  protected readonly servico = inject(TelaFolhaPessoaService);
  readonly vinculoId = input.required<string>();
  readonly empresaClienteId = input.required<string>();

  protected readonly opcoesPensao: { tipo: TipoPensao; rotulo: string }[] = [
    { tipo: 'nao', rotulo: 'Sem pensão' },
    { tipo: 'PERCENTUAL', rotulo: 'Percentual' },
    { tipo: 'FIXO', rotulo: 'Valor fixo' },
  ];

  ngOnInit(): void {
    void this.servico.carregar(this.vinculoId(), this.empresaClienteId());
  }

  protected lerCampo(campo: CampoTextoFolhaPessoa, evento: Event): void {
    this.servico.definir(campo, (evento.target as HTMLInputElement).value);
  }

  protected lerData(campo: CampoTextoFolhaPessoa, evento: Event): void {
    const alvo = evento.target as HTMLInputElement;
    this.servico.definir(campo, mascararData(alvo.value));
  }

  protected gravar(evento: Event): void {
    evento.preventDefault();
    void this.servico.gravar();
  }
}
