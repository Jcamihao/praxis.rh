import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import type {
  LinhaDecimo,
  ParcelaDecimo,
  ReciboParcelaDecimo,
} from '../../dominio/decimo-terceiro';
import { reais } from '../../dominio/folha';
import { TelaFolhaDecimoService } from './tela-folha-decimo.service';

/** Folha F7 (13º salário): uma linha por pessoa, com a 1ª e a 2ª parcela do ano. */
@Component({
  selector: 'prax-tela-folha-decimo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone],
  providers: [TelaFolhaDecimoService],
  templateUrl: './tela-folha-decimo.html',
  styleUrl: './tela-folha-decimo.scss',
})
export class TelaFolhaDecimo {
  protected readonly servico = inject(TelaFolhaDecimoService);
  private readonly rota = inject(ActivatedRoute);

  protected readonly reais = reais;
  protected readonly parcelas: { numero: ParcelaDecimo; rotulo: string }[] = [
    { numero: 1, rotulo: '1ª parcela' },
    { numero: 2, rotulo: '2ª parcela' },
  ];

  constructor() {
    const consulta = this.rota.snapshot.queryParamMap;
    this.servico.preparar(
      consulta.get('empresaClienteId') ?? '',
      Number(consulta.get('ano')),
    );
    void this.servico.iniciar();
  }

  protected recibo(
    linha: LinhaDecimo,
    parcela: ParcelaDecimo,
  ): ReciboParcelaDecimo | undefined {
    return this.servico.recibo(linha.vinculoId, parcela);
  }

  protected ocupada(linha: LinhaDecimo, parcela: ParcelaDecimo): boolean {
    return this.servico.ocupado() === `${linha.vinculoId}:${parcela}`;
  }

  protected lancar(linha: LinhaDecimo, parcela: ParcelaDecimo): void {
    void this.servico.lancarParcela(linha, parcela);
  }
}
