import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { isoParaBr, mascararData } from '../../../../compartilhado/data-br';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import type {
  ConvencaoFolha,
  FormularioConvencao,
} from '../../dominio/convencao-folha';
import { convencaoAberta } from '../../dominio/convencao-folha';
import { TelaFolhaConvencoesService } from './tela-folha-convencoes.service';

/** Convenções coletivas (F6) da empresa escolhida na URL. Não se apaga: encerra-se com a data fim. */
@Component({
  selector: 'prax-tela-folha-convencoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone],
  providers: [TelaFolhaConvencoesService],
  templateUrl: './tela-folha-convencoes.html',
})
export class TelaFolhaConvencoes {
  protected readonly servico = inject(TelaFolhaConvencoesService);
  private readonly rota = inject(ActivatedRoute);

  constructor() {
    const empresaClienteId =
      this.rota.snapshot.queryParamMap.get('empresaClienteId') ?? '';
    void this.servico.carregar(empresaClienteId);
  }

  protected lerCampo(campo: keyof FormularioConvencao, evento: Event): void {
    this.servico.definir(campo, (evento.target as HTMLInputElement).value);
  }

  protected lerData(campo: 'de' | 'ate', evento: Event): void {
    this.servico.definir(
      campo,
      mascararData((evento.target as HTMLInputElement).value),
    );
  }

  protected lerAteEncerramento(evento: Event): void {
    this.servico.ateEncerramento.set(
      mascararData((evento.target as HTMLInputElement).value),
    );
  }

  protected periodo(convencao: ConvencaoFolha): string {
    const fim = convencao.ate ? isoParaBr(convencao.ate) : 'sem data fim';
    return `${isoParaBr(convencao.de)} a ${fim}`;
  }

  protected aberta = convencaoAberta;

  protected criar(evento: Event): void {
    evento.preventDefault();
    void this.servico.criarConvencao();
  }

  protected encerrar(evento: Event, convencao: ConvencaoFolha): void {
    evento.preventDefault();
    void this.servico.confirmarEncerramento(
      convencao,
      this.servico.ateEncerramento(),
    );
  }
}
