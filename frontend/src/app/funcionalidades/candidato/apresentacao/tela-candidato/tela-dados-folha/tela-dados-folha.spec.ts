import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SalvarDadosFolhaUseCase } from '../../../aplicacao/salvar-dados-folha.use-case';
import type { AdmissaoPublica } from '../../../dominio/admissao-publica';
import { TelaDadosFolha } from './tela-dados-folha';

const admissao: AdmissaoPublica = {
  empresaNome: 'Padaria Trigo Bom Ltda.',
  cargo: 'Auxiliar de padeiro',
  diasAteInicio: 7,
  aberta: true,
  perfil: 'PESSOA_FOLHA',
  dados: {
    nome: 'Lucas Ferreira',
    cpf: '52998224725',
    rg: '12.345.678-9',
    nascimento: '1990-05-17',
    endereco: 'Rua Exemplo, 100',
    telefone: '11999990000',
  },
  documentos: [],
};

describe('TelaDadosFolha', () => {
  const salvar =
    vi.fn<(form: unknown, salvo: unknown) => Promise<AdmissaoPublica>>();
  let fixture: ComponentFixture<TelaDadosFolha>;
  let elemento: HTMLElement;

  const campo = (seletor: string) =>
    elemento.querySelector<HTMLInputElement>(seletor)!;
  const digitar = (seletor: string, valor: string) => {
    const el = campo(seletor);
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const clicar = async (seletor: string) => {
    campo(seletor).click();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const botaoComTexto = (texto: string) =>
    [...elemento.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes(texto),
    )!;
  const enviar = async () => {
    elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const montar = (folha?: AdmissaoPublica['folha']) => {
    fixture = TestBed.createComponent(TelaDadosFolha);
    fixture.componentRef.setInput('admissao', { ...admissao, folha });
    fixture.detectChanges();
    elemento = fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 4, 12));
    salvar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: SalvarDadosFolhaUseCase, useValue: { executar: salvar } },
      ],
    });
    montar();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mostra o título, o aviso de opcional e os quatro blocos', () => {
    expect(elemento.textContent).toContain('Dados para folha');
    expect(elemento.textContent).toContain('Tudo aqui é opcional.');
    const legendas = [...elemento.querySelectorAll('fieldset.bloco > legend')];
    expect(legendas.map((l) => l.textContent?.trim())).toEqual([
      'PIS/NIT',
      'Escolaridade',
      'Conta bancária para pagamento',
      'Dependentes',
    ]);
    expect(campo('#pis').getAttribute('inputmode')).toBe('numeric');
    expect(elemento.querySelectorAll('prax-dica-sensivel')).toHaveLength(2);
  });

  it('escolaridade tem Selecione e as 10 opções', () => {
    expect(campo('#escolaridade').querySelectorAll('option')).toHaveLength(11);
  });

  it('PIS aparece com máscara ao digitar', () => {
    digitar('#pis', '12345678919');
    expect(campo('#pis').value).toBe('123.45678.91-9');
  });

  it('pré-preenche com o que já estava salvo', () => {
    montar({
      pis: '12345678919',
      banco: null,
      dependentes: [
        {
          nome: 'Ana',
          cpf: '52998224725',
          nascimento: '2015-03-02',
          parentesco: 'FILHO',
        },
      ],
      escolaridade: 'MEDIO_COMPLETO',
    });
    expect(campo('#pis').value).toBe('123.45678.91-9');
    expect(campo('#escolaridade').value).toBe('MEDIO_COMPLETO');
    expect(campo('#dep-0-nome').value).toBe('Ana');
    expect(campo('#dep-0-cpf').value).toBe('529.982.247-25');
  });

  it('adiciona e remove dependente, com a linha no rótulo do botão', async () => {
    await clicar('#adicionar-dependente');
    await clicar('#adicionar-dependente');
    expect(elemento.querySelectorAll('.dependente')).toHaveLength(2);
    expect(
      elemento.querySelectorAll('.remover')[1].getAttribute('aria-label'),
    ).toBe('Remover dependente 2');

    await clicar('.remover');
    expect(elemento.querySelectorAll('.dependente')).toHaveLength(1);
  });

  it('o limite de 10 dependentes desabilita o botão de adicionar', async () => {
    for (let i = 0; i < 12; i++) {
      await clicar('#adicionar-dependente');
    }
    expect(elemento.querySelectorAll('.dependente')).toHaveLength(10);
    expect(campo('#adicionar-dependente').hasAttribute('disabled')).toBe(true);
    expect(elemento.textContent).toContain('Máximo de 10 dependentes.');
  });

  it('PIS inválido mostra erro ligado ao campo e leva o foco', async () => {
    digitar('#pis', '12345678912');
    await enviar();

    expect(salvar).not.toHaveBeenCalled();
    expect(elemento.querySelector('#erro-pis')?.textContent).toContain(
      'PIS inválido.',
    );
    expect(campo('#pis').getAttribute('aria-describedby')).toBe('erro-pis');
    expect(campo('#pis').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement?.id).toBe('pis');
  });

  it('banco parcial pede os outros campos e foca o primeiro vazio', async () => {
    digitar('#banco-agencia', '1234');
    await enviar();

    expect(salvar).not.toHaveBeenCalled();
    expect(document.activeElement?.id).toBe('banco-banco');
    expect(elemento.querySelector('#erro-banco-conta')).not.toBeNull();
  });

  it('linha de dependente vazia pede para preencher ou remover', async () => {
    await clicar('#adicionar-dependente');
    await enviar();

    expect(salvar).not.toHaveBeenCalled();
    expect(elemento.querySelector('#erro-dep-0-nome')?.textContent).toContain(
      'Preencha ou remova esta linha.',
    );
    expect(document.activeElement?.id).toBe('dep-0-nome');
  });

  it('Pular por agora emite pulou e não chama o use case', () => {
    const pulou = vi.fn();
    fixture.componentInstance.pulou.subscribe(pulou);
    botaoComTexto('Pular por agora').click();

    expect(pulou).toHaveBeenCalledTimes(1);
    expect(salvar).not.toHaveBeenCalled();
  });

  it('tudo vazio e nada salvo: Salvar e continuar equivale a pular', async () => {
    const pulou = vi.fn();
    fixture.componentInstance.pulou.subscribe(pulou);
    await enviar();

    expect(pulou).toHaveBeenCalledTimes(1);
    expect(salvar).not.toHaveBeenCalled();
  });

  it('sucesso emite a admissão devolvida', async () => {
    const devolvida = { ...admissao };
    salvar.mockResolvedValue(devolvida);
    const atualizada = vi.fn();
    fixture.componentInstance.atualizada.subscribe(atualizada);
    digitar('#pis', '12345678919');
    await enviar();

    expect(salvar).toHaveBeenCalledTimes(1);
    expect(atualizada).toHaveBeenCalledWith(devolvida);
  });

  it('enquanto envia, o botão fica desabilitado e diz Salvando…', async () => {
    salvar.mockReturnValue(new Promise(() => undefined));
    digitar('#pis', '12345678919');
    await enviar();
    await enviar();

    expect(salvar).toHaveBeenCalledTimes(1);
    const botao = botaoComTexto('Salvando…');
    expect(botao.disabled).toBe(true);
  });

  it('falha com mensagem mostra o aviso na própria tela', async () => {
    salvar.mockRejectedValue({
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    });
    const falhou = vi.fn();
    fixture.componentInstance.falhou.subscribe(falhou);
    digitar('#pis', '12345678919');
    await enviar();

    expect(elemento.textContent).toContain(
      'Não deu para salvar agora. Tente de novo.',
    );
    expect(falhou).not.toHaveBeenCalled();
  });

  it('409 de admissão fechada sai pela saída falhou', async () => {
    salvar.mockRejectedValue({ status: 409, mensagem: 'admissao fechada' });
    const falhou = vi.fn();
    fixture.componentInstance.falhou.subscribe(falhou);
    digitar('#pis', '12345678919');
    await enviar();

    expect(falhou).toHaveBeenCalledWith({ tipo: 'FECHADA' });
  });
});
