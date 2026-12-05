import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  rotuloTipo,
  TIPOS_DOCUMENTO_PADRAO,
} from '../../../../compartilhado/rotulos-documento';
import { LerModeloUseCase } from '../../aplicacao/ler-modelo.use-case';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarModeloUseCase } from '../../aplicacao/salvar-modelo.use-case';
import { formatarCnpj, type Empresa } from '../../dominio/empresa';
import {
  LIMITE_ITENS_MODELO,
  validarModelo,
  validarNovoItem,
  type ItemModelo,
} from '../../dominio/modelo-documentos';
import { mensagemDaFalha } from '../mensagem-falha';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Modelo de documentos (TELAS-R1 §1.6): edição só para ADMIN; ANALISTA lê. */
@Component({
  selector: 'prax-modelo-empresa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, RouterLink],
  templateUrl: './tela-modelo-empresa.html',
  styleUrl: './tela-modelo-empresa.scss',
})
export class TelaModeloEmpresa {
  private readonly rota = inject(ActivatedRoute);
  private readonly obterEmpresa = inject(ObterEmpresaUseCase);
  private readonly lerModelo = inject(LerModeloUseCase);
  private readonly salvarModelo = inject(SalvarModeloUseCase);
  private readonly sessao = inject(SessaoStore);

  private readonly empresaId = this.rota.snapshot.paramMap.get('id') ?? '';

  protected readonly podeEditar = this.sessao.ehAdmin;
  protected readonly empresa = signal<Empresa | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly itens = signal<ItemModelo[]>([]);
  protected readonly salvos = signal<ItemModelo[]>([]);
  protected readonly tipoNovo = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly salvo = signal(false);

  protected readonly alterado = computed(
    () => JSON.stringify(this.itens()) !== JSON.stringify(this.salvos()),
  );

  constructor() {
    void this.carregar();
  }

  protected limite(): number {
    return LIMITE_ITENS_MODELO;
  }

  protected tiposSugeridos(): readonly string[] {
    return TIPOS_DOCUMENTO_PADRAO;
  }

  protected rotuloTipo(tipo: string): string {
    return rotuloTipo(tipo);
  }

  protected formatarCnpj(cnpj: string): string {
    return formatarCnpj(cnpj);
  }

  protected numero(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }

  protected aoDigitarTipo(evento: Event): void {
    this.tipoNovo.set((evento.target as HTMLInputElement).value);
  }

  protected adicionar(): void {
    const tipo = this.tipoNovo().trim().toUpperCase();
    const erroLocal = validarNovoItem(this.itens(), tipo);
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.itens.update((lista) => [...lista, { tipo, obrigatorio: true }]);
    this.tipoNovo.set('');
    this.alterou();
  }

  protected remover(indice: number): void {
    this.itens.update((lista) => lista.filter((_, i) => i !== indice));
    this.alterou();
  }

  protected alternarObrigatorio(indice: number): void {
    this.itens.update((lista) =>
      lista.map((item, i) =>
        i === indice ? { ...item, obrigatorio: !item.obrigatorio } : item,
      ),
    );
    this.alterou();
  }

  protected async salvar(): Promise<void> {
    if (this.salvando() || !this.podeEditar()) return;
    const erroLocal = validarModelo(this.itens());
    if (erroLocal) {
      this.erro.set(erroLocal);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.salvo.set(false);
    try {
      const gravados = await this.salvarModelo.executar(
        this.empresaId,
        this.itens(),
      );
      this.itens.set(gravados);
      this.salvos.set(gravados);
      this.salvo.set(true);
    } catch (falha) {
      this.erro.set(
        mensagemDaFalha(falha, 'Não deu para salvar o modelo. Tente de novo.'),
      );
    } finally {
      this.salvando.set(false);
    }
  }

  private async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      const [empresa, modelo] = await Promise.all([
        this.obterEmpresa.executar(this.empresaId),
        this.lerModelo.executar(this.empresaId),
      ]);
      this.empresa.set(empresa);
      this.itens.set(modelo);
      this.salvos.set(modelo);
    } catch (falha) {
      this.erroCarga.set(
        mensagemDaFalha(
          falha,
          'Não deu para carregar o modelo. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  private alterou(): void {
    this.erro.set(null);
    this.salvo.set(false);
  }
}
