import { inject, Injectable } from '@angular/core';
import { ListarTodasEmpresasUseCase } from '../../empresas/aplicacao/listar-todas-empresas.use-case';
import type {
  AtualizacaoPgr,
  ListaPgr,
  NovoPgr,
  PgrComEmpresa,
  PgrDasEmpresas,
  PgrDto,
} from '../dominio/pgr';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';
import { RepositorioPgr } from './repositorio-pgr';

@Injectable({ providedIn: 'root' })
export class ListarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(empresaClienteId?: string): Promise<ListaPgr> {
    return this.repositorio.listar(empresaClienteId);
  }
}

/** O servidor só lista PGR por empresa: junta as listas de todas as empresas. Falha em algumas empresas não derruba as outras. */
@Injectable({ providedIn: 'root' })
export class CarregarPgrDasEmpresasUseCase {
  private readonly empresas = inject(ListarTodasEmpresasUseCase);
  private readonly repositorio = inject(RepositorioPgr);

  async executar(): Promise<PgrDasEmpresas> {
    const empresas = await this.empresas.executar();
    const respostas = await Promise.allSettled(
      empresas.map((empresa) => this.repositorio.listar(empresa.id)),
    );
    const falhas = respostas.filter(
      (resposta): resposta is PromiseRejectedResult =>
        resposta.status === 'rejected',
    );
    if (empresas.length > 0 && falhas.length === empresas.length) {
      throw falhas[0]?.reason as Error;
    }
    const listas = respostas.flatMap((resposta) =>
      resposta.status === 'fulfilled' ? [resposta.value] : [],
    );
    return {
      itens: listas.flatMap((lista) => lista.itens),
      ilegiveis: listas.reduce((soma, lista) => soma + lista.ilegiveis, 0),
      nomeDaEmpresa: new Map(empresas.map((e) => [e.id, e.nome])),
      empresasComFalha: falhas.length,
    };
  }
}

/** Não há rota de PGR por id: procura na lista das empresas, começando pela que a tela indicou. */
@Injectable({ providedIn: 'root' })
export class ObterPgrUseCase {
  private readonly empresas = inject(ListarTodasEmpresasUseCase);
  private readonly repositorio = inject(RepositorioPgr);

  async executar(
    id: string,
    empresaClienteIdProvavel?: string,
  ): Promise<PgrComEmpresa | null> {
    const empresas = await this.empresas.executar();
    const ordem = [...empresas].sort(
      (a, b) =>
        Number(b.id === empresaClienteIdProvavel) -
        Number(a.id === empresaClienteIdProvavel),
    );
    for (const empresa of ordem) {
      const { itens } = await this.repositorio.listar(empresa.id);
      const pgr = itens.find((item) => item.id === id);
      if (pgr) return { pgr, empresa: empresa.nome };
    }
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class RegistrarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(novo: NovoPgr): Promise<PgrDto> {
    return this.repositorio.registrar(novo);
  }
}

@Injectable({ providedIn: 'root' })
export class AtualizarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string, alteracao: AtualizacaoPgr): Promise<PgrDto> {
    return this.repositorio.atualizar(id, alteracao);
  }
}

@Injectable({ providedIn: 'root' })
export class ObterSituacaoAssinaturaPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string): Promise<SituacaoAssinatura> {
    return this.repositorio.situacaoAssinatura(id);
  }
}

@Injectable({ providedIn: 'root' })
export class AssinarPgrUseCase {
  private readonly repositorio = inject(RepositorioPgr);

  executar(id: string, hashConteudo: string): Promise<AssinaturaDto> {
    return this.repositorio.assinar(id, hashConteudo);
  }
}
