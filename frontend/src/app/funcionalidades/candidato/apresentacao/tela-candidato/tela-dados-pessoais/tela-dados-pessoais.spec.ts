import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SalvarDadosUseCase } from '../../../aplicacao/salvar-dados.use-case';
import type { AdmissaoPublica } from '../../../dominio/admissao-publica';
import { TelaDadosPessoais } from './tela-dados-pessoais';

const admissao: AdmissaoPublica = {
  empresaNome: 'Padaria Trigo Bom Ltda.',
  cargo: 'Auxiliar de padeiro',
  diasAteInicio: 7,
  aberta: true,
  perfil: 'PESSOA',
  dados: {
    nome: 'Lucas Ferreira',
    cpf: '',
    rg: '',
    nascimento: '',
    endereco: '',
    telefone: '',
  },
  documentos: [],
};

describe('TelaDadosPessoais', () => {
  const salvar = vi.fn<(dados: unknown) => Promise<AdmissaoPublica>>();
  let fixture: ComponentFixture<TelaDadosPessoais>;
  let elemento: HTMLElement;

  const campo = (seletor: string) =>
    elemento.querySelector<HTMLInputElement>(seletor)!;
  const digitar = (seletor: string, valor: string) => {
    const el = campo(seletor);
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const preencherTudo = () => {
    digitar('#cpf', '52998224725');
    digitar('#rg', '12.345.678-9');
    digitar('#nascimento', '1990-05-17');
    digitar('#endereco', 'Rua Exemplo, 100');
    digitar('#telefone', '11999990000');
  };
  const enviar = async () => {
    elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 4, 12));
    salvar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: SalvarDadosUseCase, useValue: { executar: salvar } },
      ],
    });
    fixture = TestBed.createComponent(TelaDadosPessoais);
    fixture.componentRef.setInput('admissao', admissao);
    fixture.detectChanges();
    elemento = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('o botão de salvar diz Salvar', () => {
    const botao = [...elemento.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Salvar',
    );
    expect(botao).toBeDefined();
  });

  it('submit com erro leva o foco ao primeiro campo inválido', async () => {
    digitar('#cpf', '111.111.111-11');
    await enviar();

    expect(document.activeElement?.id).toBe('cpf');
  });

  it('ao aparecer, o título do passo recebe o foco', () => {
    expect(document.activeElement?.id).toBe('titulo-dados');
  });

  it('mostra o nome só de leitura e os campos com teclado numérico', () => {
    expect(elemento.textContent).toContain('Lucas Ferreira');
    expect(campo('#cpf').getAttribute('inputmode')).toBe('numeric');
    expect(campo('#telefone').getAttribute('inputmode')).toBe('tel');
    expect(elemento.querySelector('#nome')).toBeNull();
  });

  it('CPF aparece com máscara ao digitar', () => {
    digitar('#cpf', '52998224725');
    expect(campo('#cpf').value).toBe('529.982.247-25');
  });

  it('CPF inválido não chama a API e não repete o valor', async () => {
    digitar('#cpf', '11111111111');
    preencherTudo();
    digitar('#cpf', '11111111111');
    await enviar();

    expect(salvar).not.toHaveBeenCalled();
    const erro = elemento.querySelector('#erro-cpf')!;
    expect(erro.textContent).toContain('CPF inválido. Confira os números.');
    expect(erro.textContent).not.toContain('111');
  });

  it('data de nascimento no futuro não chama a API', async () => {
    preencherTudo();
    digitar('#nascimento', '2026-12-05');
    await enviar();

    expect(salvar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain(
      'A data de nascimento não pode ser no futuro.',
    );
  });

  it('campos vazios pedem preenchimento', async () => {
    await enviar();
    expect(salvar).not.toHaveBeenCalled();
    expect(elemento.querySelectorAll('prax-aviso-erro').length).toBeGreaterThan(
      0,
    );
  });

  it('clique duplo manda uma só chamada, com o CPF como foi digitado', async () => {
    salvar.mockReturnValue(new Promise(() => undefined));
    preencherTudo();
    await enviar();
    await enviar();

    expect(salvar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith({
      cpf: '529.982.247-25',
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100',
      telefone: '11999990000',
    });
    expect(
      elemento.querySelector<HTMLButtonElement>('button[type=submit]')!
        .disabled,
    ).toBe(true);
  });

  it('salvo com sucesso emite a admissão atualizada', async () => {
    const atualizada = { ...admissao, aberta: true };
    salvar.mockResolvedValue(atualizada);
    const emitida = vi.fn();
    fixture.componentInstance.atualizada.subscribe(emitida);
    preencherTudo();
    await enviar();

    expect(emitida).toHaveBeenCalledWith(atualizada);
  });

  it('422 de CPF mostra a mensagem da tela sem o valor', async () => {
    salvar.mockRejectedValue({ status: 422, mensagem: 'cpf invalido' });
    preencherTudo();
    await enviar();

    expect(elemento.textContent).toContain('CPF inválido. Confira os números.');
  });

  it('409 de admissão fechada sai pela saída falhou como FECHADA', async () => {
    salvar.mockRejectedValue({ status: 409, mensagem: 'admissao fechada' });
    const falhou = vi.fn();
    fixture.componentInstance.falhou.subscribe(falhou);
    preencherTudo();
    await enviar();

    expect(falhou).toHaveBeenCalledWith({ tipo: 'FECHADA' });
  });

  it('404 sai pela saída falhou como LINK_INVALIDO', async () => {
    salvar.mockRejectedValue({ status: 404, mensagem: 'link invalido' });
    const falhou = vi.fn();
    fixture.componentInstance.falhou.subscribe(falhou);
    preencherTudo();
    await enviar();

    expect(falhou).toHaveBeenCalledWith({ tipo: 'LINK_INVALIDO' });
  });

  it('rede mostra o texto de tentar de novo na própria tela', async () => {
    salvar.mockRejectedValue({
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    });
    preencherTudo();
    await enviar();

    expect(elemento.textContent).toContain(
      'Não deu para salvar agora. Tente de novo.',
    );
    expect(fixture.debugElement.query(By.css('form'))).toBeTruthy();
  });
});
