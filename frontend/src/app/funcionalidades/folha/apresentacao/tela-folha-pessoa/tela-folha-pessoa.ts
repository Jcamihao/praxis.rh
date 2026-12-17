import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import {
  CampoDuracao,
  type ValorDuracao,
} from '../../../../compartilhado/campo-duracao/campo-duracao';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SeloVeioAdmissao } from '../../../../compartilhado/selo-veio-admissao/selo-veio-admissao';
import { mascararData } from '../../../../compartilhado/data-br';
import type {
  CampoTextoFolhaPessoa,
  TipoPensao,
} from '../../dominio/mestre-folha';
import { TelaFolhaPessoaService } from './tela-folha-pessoa.service';

/** Folha da pessoa (F5 e A2): aba Folha da ficha de Pessoa. Mestre do vínculo: salário, parâmetros, pensão, banco e convenção. */
@Component({
  selector: 'prax-tela-folha-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDuracao, Icone, SeloVeioAdmissao],
  providers: [TelaFolhaPessoaService],
  templateUrl: './tela-folha-pessoa.html',
})
export class TelaFolhaPessoa implements OnInit {
  protected readonly servico = inject(TelaFolhaPessoaService);
  readonly vinculoId = input.required<string>();
  readonly empresaClienteId = input.required<string>();
  /** Nome do vínculo para o subtítulo "Vínculo <Empresa>." da A2. Vazio: o subtítulo não aparece. */
  readonly nomeEmpresa = input('');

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

  protected lerTeto(valor: ValorDuracao): void {
    this.servico.definir('tetoHoras', valor.horas);
    this.servico.definir('tetoMinutos', valor.minutos);
  }

  protected lerCboParaGerar(evento: Event): void {
    this.servico.definirCboParaGerar((evento.target as HTMLInputElement).value);
  }

  /** Primeiro clique pede o CBO; o segundo, com o CBO digitado, gera o mestre. */
  protected gerarOuPedirCbo(evento: Event): void {
    evento.preventDefault();
    if (!this.servico.pedindoCbo()) {
      this.servico.pedindoCbo.set(true);
      return;
    }
    void this.servico.gerarMestreDaAdmissao();
  }

  protected gravar(evento: Event): void {
    evento.preventDefault();
    void this.servico.gravar();
  }
}
