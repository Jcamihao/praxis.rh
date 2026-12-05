import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  carregarServico,
  casos,
  configurarTela,
  detalheExemplo,
  vinculoExemplo,
} from '../apoio-testes';
import { SecaoVinculos } from './secao-vinculos';

const desligado = {
  ...vinculoExemplo,
  id: 'v2',
  dataDesligamento: '2026-11-30',
  situacao: 'DESLIGADO' as const,
  gestorVinculoId: 'g1',
};

describe('SecaoVinculos', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  async function montar(vinculos = [vinculoExemplo]) {
    const servico = await carregarServico(detalheExemplo({ vinculos }));
    const fixture = TestBed.createComponent(SecaoVinculos);
    fixture.detectChanges();
    return { servico, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('cartão por vínculo: empresa, cargo · área, etiqueta, gestor, admissão e desligamento', async () => {
    casos.painel.mockResolvedValue({
      areas: [{ itens: [{ vinculoId: 'g1', nome: 'Henrique Alves' }] }],
      contadores: {},
    });
    const { servico, fixture, el } = await montar([vinculoExemplo, desligado]);
    await vi.waitFor(() => expect(servico.nomesVinculos().size).toBe(1));
    fixture.detectChanges();
    // Cada dado (rótulo + valor) vira "Rótulo valor" para a comparação.
    const cartoes = [...el.querySelectorAll('article')].map((c) =>
      [...c.querySelectorAll('.nomes span, .etiqueta, .dado')]
        .map((e) => e.textContent?.replace(/\s+/g, ' ').trim())
        .join(' | '),
    );
    expect(cartoes[0]).toContain('Padaria Trigo');
    expect(cartoes[0]).toContain('Vendedora · Comercial');
    expect(cartoes[0]).toContain('Ativo');
    expect(cartoes[0]).toContain('GestorSem gestor');
    expect(cartoes[0]).toContain('Admissão05/01/2026');
    expect(cartoes[0]).toContain('DesligamentoAtual');
    expect(cartoes[1]).toContain('Encerrado');
    expect(cartoes[1]).toContain('GestorHenrique Alves');
    expect(cartoes[1]).toContain('Desligamento30/11/2026');
    expect(el.querySelector('.etiqueta.encerrado')).not.toBeNull();
  });

  it('sem vínculos mostra o texto de vazio e ainda oferece Novo vínculo', async () => {
    const { el } = await montar([]);
    expect(el.textContent).toContain('Sem vínculo ainda.');
    expect(el.querySelector('.novo')?.textContent).toContain('Novo vínculo');
  });

  it('Editar abre o formulário no cartão; Salvar manda só o que mudou e mostra o toast', async () => {
    const { servico, fixture, el } = await montar();
    casos.atualizarVinculo.mockResolvedValue(vinculoExemplo);
    (el.querySelector('.editar') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(servico.vinculoEmEdicao()).toBe('v1'));
    fixture.detectChanges();
    const area = el.querySelector('#v-area-v1') as HTMLInputElement;
    area.value = 'Pessoas';
    area.dispatchEvent(new Event('input'));
    await servico.salvarVinculo(vinculoExemplo);
    expect(casos.atualizarVinculo).toHaveBeenCalledWith('v1', {
      area: 'Pessoas',
    });
    expect(servico.aviso()).toBe('Vínculo salvo.');
  });

  it('desligamento vazio num vínculo encerrado reativa (manda null)', async () => {
    const { servico } = await montar([desligado]);
    casos.atualizarVinculo.mockResolvedValue(desligado);
    await servico.iniciarEdicaoVinculo(desligado);
    servico.definirVinculo('desligamento', '');
    await servico.salvarVinculo(desligado);
    expect(casos.atualizarVinculo).toHaveBeenCalledWith('v2', {
      dataDesligamento: null,
    });
  });

  it('desligamento antes da admissão é recusado no campo, sem chamar a API', async () => {
    const { servico } = await montar();
    await servico.iniciarEdicaoVinculo(vinculoExemplo);
    servico.definirVinculo('desligamento', '01/01/2026');
    await servico.salvarVinculo(vinculoExemplo);
    expect(casos.atualizarVinculo).not.toHaveBeenCalled();
    expect(servico.errosVinculo()['desligamento']).toBe(
      'O desligamento precisa ser depois da admissão.',
    );
  });

  it('403 do vínculo mostra a mensagem de acesso, não o texto da API', async () => {
    const { servico } = await montar();
    casos.atualizarVinculo.mockRejectedValue({ status: 403, mensagem: 'x' });
    await servico.iniciarEdicaoVinculo(vinculoExemplo);
    servico.definirVinculo('cargo', 'Gerente');
    await servico.salvarVinculo(vinculoExemplo);
    expect(servico.erroVinculo()).toBe(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
  });

  it('Novo vínculo: abre o cartão com borda preta, valida e cria com datas em ISO', async () => {
    const { servico, fixture, el } = await montar();
    (el.querySelector('.novo') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('h3')?.textContent).toContain('Novo vínculo');
    await servico.salvarNovoVinculo();
    expect(servico.errosNovo()['empresaClienteId']).toBe('Escolha a empresa.');
    expect(casos.criarVinculo).not.toHaveBeenCalled();

    casos.criarVinculo.mockResolvedValue(vinculoExemplo);
    servico.definirNovo('empresaClienteId', 'e1');
    servico.definirNovo('cargo', ' Auxiliar ');
    servico.definirNovo('area', 'Produção');
    servico.definirNovo('admissao', '07/12/2026');
    servico.definirNovo('desligamento', '10/12/2026');
    await servico.salvarNovoVinculo();
    expect(casos.criarVinculo).toHaveBeenCalledWith(
      'p1',
      {
        empresaClienteId: 'e1',
        cargo: 'Auxiliar',
        dataAdmissao: '2026-12-07',
        area: 'Produção',
        gestorVinculoId: null,
      },
      '2026-12-10',
    );
    expect(servico.novoAberto()).toBe(false);
    expect(servico.aviso()).toBe('Vínculo criado.');
  });

  it('409 da API (vínculo repetido) aparece no aviso rosa do formulário e o cartão fica aberto', async () => {
    const { servico, fixture, el } = await montar();
    servico.abrirNovoVinculo();
    servico.definirNovo('empresaClienteId', 'e1');
    servico.definirNovo('cargo', 'Auxiliar');
    servico.definirNovo('area', 'Produção');
    servico.definirNovo('admissao', '07/12/2026');
    casos.criarVinculo.mockRejectedValue({
      status: 409,
      mensagem: 'a pessoa já tem vínculo ativo nesta empresa',
    });
    await servico.salvarNovoVinculo();
    fixture.detectChanges();
    expect(servico.novoAberto()).toBe(true);
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'a pessoa já tem vínculo ativo nesta empresa',
    );
  });

  it('escolher a empresa no Novo vínculo carrega os gestores dela', async () => {
    casos.painel.mockResolvedValue({
      areas: [{ itens: [{ vinculoId: 'g9', nome: 'Isabela Rocha' }] }],
      contadores: {},
    });
    const { servico } = await montar();
    servico.abrirNovoVinculo();
    servico.definirNovo('empresaClienteId', 'e1');
    await vi.waitFor(() => expect(servico.gestoresNovo().length).toBe(1));
    expect(servico.gestoresNovo()[0].nome).toBe('Isabela Rocha');
  });
});
