import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { mascararData } from '../../../../compartilhado/data-br';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import {
  haErros,
  mascararCpf,
  mascararTelefone,
} from '../../dominio/formulario-pessoa';
import {
  CampoFormulario,
  type OpcaoCampo,
} from '../campo-formulario/campo-formulario';
import { TelaPessoaNovaService } from './tela-pessoa-nova.service';

/** Nova pessoa (design Rodada 3): cadastro (nome, CPF, telefone) e primeiro vínculo. */
@Component({
  selector: 'prax-tela-pessoa-nova',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CampoFormulario,
    EsqueletoLista,
    Icone,
    RouterLink,
    SecaoEditorial,
  ],
  providers: [TelaPessoaNovaService],
  templateUrl: './tela-pessoa-nova.html',
  styleUrl: './tela-pessoa-nova.scss',
})
export class TelaPessoaNova {
  protected readonly servico = inject(TelaPessoaNovaService);
  private readonly router = inject(Router);

  protected readonly mascararCpf = mascararCpf;
  protected readonly mascararTelefone = mascararTelefone;
  protected readonly mascararData = mascararData;

  protected readonly r = this.servico.rascunho;
  protected readonly e = this.servico.erros;
  protected readonly temErros = computed(() => haErros(this.e()));
  protected readonly opcoesEmpresas = computed<OpcaoCampo[]>(() =>
    this.servico
      .empresas()
      .map((empresa) => ({ valor: empresa.id, rotulo: empresa.nome })),
  );
  protected readonly opcoesGestores = computed<OpcaoCampo[]>(() =>
    this.servico
      .gestores()
      .map((gestor) => ({ valor: gestor.vinculoId, rotulo: gestor.nome })),
  );

  constructor() {
    void this.servico.carregarEmpresas();
  }

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    const id = await this.servico.salvar();
    if (id) {
      await this.router.navigate(['/pessoas', id], {
        state: { aviso: 'Pessoa cadastrada.' },
      });
      return;
    }
    const rolagem = document.scrollingElement;
    if (rolagem) rolagem.scrollTop = 0;
  }
}
