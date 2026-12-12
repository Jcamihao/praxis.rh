import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  carregarServico,
  casos,
  configurarTela,
  detalheExemplo,
} from '../apoio-testes';
import { SecaoDados } from './secao-dados';

describe('SecaoDados', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  async function montar(extra = {}) {
    const servico = await carregarServico(detalheExemplo(extra));
    const fixture = TestBed.createComponent(SecaoDados);
    fixture.detectChanges();
    return { servico, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('mostra nome, CPF, telefone e e-mail do design; RG, nascimento e endereço só quando existem', async () => {
    const { el } = await montar();
    expect(el.textContent).toContain('Cadastro.');
    expect(el.textContent).toContain(
      'Dado já salvo pode mudar. Esvaziar apaga o valor; só o nome é obrigatório.',
    );
    const itens = [...el.querySelectorAll('.item')].map((i) => [
      i.querySelector('dt')?.textContent,
      i.querySelector('dd')?.textContent,
    ]);
    expect(itens).toEqual([
      ['Nome', 'Ana Souza'],
      ['CPF', '123.456.789-09'],
      ['Telefone', '(11) 98412-3307'],
      ['E-mail', 'Não informado'],
    ]);
    expect(el.querySelector('.editar')?.textContent).toContain('Editar dados');
  });

  it('inclui RG, nascimento e endereço quando a API tem', async () => {
    const { el } = await montar({
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua A, 10',
    });
    const itens = [...el.querySelectorAll('.item')].map((i) => [
      i.querySelector('dt')?.textContent,
      i.querySelector('dd')?.textContent,
    ]);
    expect(itens.slice(4)).toEqual([
      ['RG', '12.345.678-9'],
      ['Nascimento', '17/05/1990'],
      ['Endereço', 'Rua A, 10'],
    ]);
  });

  it('Editar dados abre o formulário com os valores mascarados', async () => {
    const { fixture, el } = await montar();
    (el.querySelector('.editar') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((el.querySelector('#dado-cpf') as HTMLInputElement).value).toBe(
      '123.456.789-09',
    );
    expect((el.querySelector('#dado-telefone') as HTMLInputElement).value).toBe(
      '(11) 98412-3307',
    );
    expect(el.querySelector('.salvar')?.textContent).toContain('Salvar dados');
  });

  it('salvar manda só o que mudou, com telefone só em dígitos, e mostra o toast', async () => {
    const { servico, fixture, el } = await montar();
    casos.atualizarDados.mockResolvedValue(
      detalheExemplo({ telefone: '11999998888' }),
    );
    servico.iniciarEdicaoDados();
    fixture.detectChanges();
    const caixa = el.querySelector('#dado-telefone') as HTMLInputElement;
    caixa.value = '11999998888';
    caixa.dispatchEvent(new Event('input'));
    await servico.salvarDados();
    expect(casos.atualizarDados).toHaveBeenCalledWith('p1', {
      telefone: '11999998888',
    });
    expect(servico.aviso()).toBe('Dados salvos.');
    expect(servico.editandoDados()).toBe(false);
  });

  it('esvaziar um dado manda null para a API limpar o valor', async () => {
    const { servico } = await montar();
    casos.atualizarDados.mockResolvedValue(detalheExemplo({ cpf: null }));
    servico.iniciarEdicaoDados();
    servico.definirDado('cpf', '');
    await servico.salvarDados();
    expect(casos.atualizarDados).toHaveBeenCalledWith('p1', { cpf: null });
    expect(servico.aviso()).toBe('Dados salvos.');
  });

  it('nome vazio não vai à API e marca o campo', async () => {
    const { servico, fixture, el } = await montar();
    servico.iniciarEdicaoDados();
    servico.definirDado('nome', '');
    await servico.salvarDados();
    fixture.detectChanges();
    expect(casos.atualizarDados).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'O nome não pode ficar vazio.',
    );
  });

  it('sem mudança, Salvar só fecha a edição', async () => {
    const { servico } = await montar();
    servico.iniciarEdicaoDados();
    await servico.salvarDados();
    expect(casos.atualizarDados).not.toHaveBeenCalled();
    expect(servico.editandoDados()).toBe(false);
  });

  it('erro da API fica no aviso rosa do formulário', async () => {
    const { servico, fixture, el } = await montar();
    casos.atualizarDados.mockRejectedValue({
      status: 422,
      mensagem: 'cpf invalido',
    });
    servico.iniciarEdicaoDados();
    servico.definirDado('cpf', '390.533.447-05');
    await servico.salvarDados();
    fixture.detectChanges();
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'cpf invalido',
    );
  });
});
