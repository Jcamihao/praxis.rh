import { computed, inject, Injectable, signal } from '@angular/core';
import { brParaIso, isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  ObterPeriodicidadeAplicavelUseCase,
  RegistrarOverridePeriodicidadeUseCase,
} from '../../aplicacao/periodicidade.use-cases';
import type { FormularioOverridePeriodicidade } from '../../dominio/formularios/formulario-periodicidade';
import {
  jaTemAlteracaoNaData,
  ordenarAlteracoes,
  ROTULOS_PERIODICIDADE,
  rotuloValidade,
  type CodigoPeriodicidade,
  type PeriodicidadeAplicavel,
} from '../../dominio/periodicidade';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';

export type EmpresaPeriodicidade = {
  id: string;
  nome: string;
  /** null quando a leitura desta empresa falhou. */
  dados: PeriodicidadeAplicavel | null;
};

export type LinhaRegra = {
  id: string;
  empresa: string;
  regra: string;
  validade: string;
};

export type LinhaAlteracao = {
  id: string;
  empresa: string;
  regra: string;
  vigenteDesde: string;
};

export type OpcaoEmpresaPeriodicidade = { id: string; nome: string };

const FALHA_CARREGAR = 'Não foi possível carregar a periodicidade.';
const FALHA_REGISTRAR = 'Não deu para registrar. Tente de novo.';
const REGRA_INDISPONIVEL = 'Não foi possível ler';
const DETALHE_JA_EXISTENTE =
  'Esta empresa já tem uma alteração que vale a partir desta data.';
const MENSAGEM_JA_EXISTENTE = 'Override já existente.';
const SERVIDOR_JA_EXISTENTE = 'override ja existente';

/** DP8 Periodicidade: regra vigente por empresa e alterações (só administrador cria; nunca se edita nem se apaga). */
@Injectable()
export class TelaDpPeriodicidadeService {
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly obter = inject(ObterPeriodicidadeAplicavelUseCase);
  private readonly registrarOverride = inject(
    RegistrarOverridePeriodicidadeUseCase,
  );

  readonly ehAdmin = inject(SessaoStore).ehAdmin;
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly modalAberto = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);

  private readonly empresas = signal<EmpresaPeriodicidade[]>([]);

  readonly opcoesEmpresa = computed<OpcaoEmpresaPeriodicidade[]>(() =>
    this.empresas().map(({ id, nome }) => ({ id, nome })),
  );
  readonly semEmpresas = computed(
    () => !this.carregando() && this.empresas().length === 0,
  );
  /** Empresas cuja leitura falhou: a tela avisa em vez de esconder. */
  readonly falhas = computed(
    () => this.empresas().filter((empresa) => empresa.dados === null).length,
  );

  readonly regras = computed<LinhaRegra[]>(() =>
    this.empresas().map(({ id, nome, dados }) => ({
      id,
      empresa: nome,
      regra: dados
        ? ROTULOS_PERIODICIDADE[dados.aplicavel.codigo]
        : REGRA_INDISPONIVEL,
      validade: dados ? rotuloValidade(dados.aplicavel.mesesValidade) : '',
    })),
  );
  readonly alteracoes = computed<LinhaAlteracao[]>(() => {
    const todas = this.empresas().flatMap((empresa) =>
      (empresa.dados?.overrides ?? []).map((override) => ({
        ...override,
        empresa: empresa.nome,
      })),
    );
    return ordenarAlteracoes(todas).map((o) => ({
      id: o.id,
      empresa: o.empresa,
      regra: ROTULOS_PERIODICIDADE[o.codigo],
      vigenteDesde: isoParaBr(o.vigenteDesde),
    }));
  });

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      const lidas = await Promise.all(
        empresas.map(async ({ id, nome }) => ({
          id,
          nome,
          dados: await this.obter.executar(id).catch(() => null),
        })),
      );
      this.empresas.set(lidas);
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  abrirModal(): void {
    this.avisoModal.set(null);
    this.modalAberto.set(true);
  }

  /** Fechar depois de resultado desconhecido relê as empresas: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modalAberto.set(false);
    if (desconhecido) void this.iniciarSilencioso();
  }

  /** O recibo do servidor entra na lista; a confirmação não depende de recarregar. */
  async registrar(formulario: FormularioOverridePeriodicidade): Promise<void> {
    const vigenteDesde = brParaIso(formulario.vigenteDesde);
    if (vigenteDesde === null) return;
    const existentes = this.empresaPorId(formulario.empresaClienteId)?.dados
      ?.overrides;
    if (existentes && jaTemAlteracaoNaData(existentes, vigenteDesde)) {
      this.avisoModal.set({
        titulo: MENSAGEM_JA_EXISTENTE,
        detalhe: DETALHE_JA_EXISTENTE,
        desconhecido: false,
      });
      return;
    }
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.registrarOverride.executar({
        empresaClienteId: formulario.empresaClienteId,
        codigo: formulario.codigo as CodigoPeriodicidade,
        vigenteDesde,
      });
      this.empresas.update((atual) =>
        atual.map((empresa) =>
          empresa.id === recibo.empresaClienteId && empresa.dados
            ? {
                ...empresa,
                dados: {
                  ...empresa.dados,
                  overrides: [...empresa.dados.overrides, recibo],
                },
              }
            : empresa,
        ),
      );
      this.modalAberto.set(false);
      this.aviso.set('Alteração registrada.');
      void this.atualizarEmpresa(recibo.empresaClienteId);
    } catch (falha) {
      this.avisoModal.set(this.avisoDaFalha(falha));
    } finally {
      this.salvando.set(false);
    }
  }

  private avisoDaFalha(falha: unknown): AvisoModalDp {
    const aviso = avisoDeFalhaGravacao(falha, FALHA_REGISTRAR);
    const mensagem = (falha as { mensagem?: string } | null)?.mensagem;
    return mensagem === SERVIDOR_JA_EXISTENTE
      ? { ...aviso, detalhe: DETALHE_JA_EXISTENTE }
      : aviso;
  }

  private empresaPorId(id: string): EmpresaPeriodicidade | undefined {
    return this.empresas().find((empresa) => empresa.id === id);
  }

  /** Etapa auxiliar depois da gravação: a regra vigente pode ter mudado. Falha aqui não desfaz o sucesso. */
  private async atualizarEmpresa(id: string): Promise<void> {
    try {
      const dados = await this.obter.executar(id);
      this.empresas.update((atual) =>
        atual.map((empresa) =>
          empresa.id === id ? { ...empresa, dados } : empresa,
        ),
      );
    } catch {
      // o recibo já está na lista
    }
  }

  /** Releitura silenciosa: falha de uma empresa mantém o que a tela já mostra dela. */
  private async iniciarSilencioso(): Promise<void> {
    const lidas = await Promise.all(
      this.empresas().map(async (empresa) => ({
        ...empresa,
        dados: await this.obter.executar(empresa.id).catch(() => empresa.dados),
      })),
    );
    this.empresas.set(lidas);
  }
}
