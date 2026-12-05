import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CriarEmpresaUseCase } from '../../../aplicacao/criar-empresa.use-case';
import { DialogoNovaEmpresa } from './dialogo-nova-empresa';

describe('DialogoNovaEmpresa', () => {
  const criar = vi.fn();

  const montar = async () => {
    const fixture = TestBed.createComponent(DialogoNovaEmpresa);
    const elemento = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const preencher = async (rotulo: string, valor: string) => {
      const campo = elemento.querySelector<HTMLInputElement>(
        `input[aria-label="${rotulo}"]`,
      )!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      await estabilizar();
    };
    const salvar = async () => {
      elemento.querySelector('form')!.dispatchEvent(new Event('submit'));
      await estabilizar();
    };
    fixture.detectChanges();
    await estabilizar();
    return {
      fixture,
      elemento,
      preencher,
      salvar,
      texto: () => elemento.textContent ?? '',
    };
  };

  beforeEach(() => {
    criar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: CriarEmpresaUseCase, useValue: { executar: criar } },
      ],
    });
  });

  it('nome vazio mostra o erro e não chama o caso de uso', async () => {
    const t = await montar();

    await t.salvar();

    expect(t.texto()).toContain('Informe o nome da empresa.');
    expect(criar).not.toHaveBeenCalled();
  });

  it('CNPJ com menos de 14 dígitos mostra CNPJ inválido', async () => {
    const t = await montar();
    await t.preencher('Nome da empresa', 'Acme Ltda');
    await t.preencher('CNPJ', '1122');

    await t.salvar();

    expect(t.texto()).toContain('CNPJ inválido. Confira os números.');
    expect(criar).not.toHaveBeenCalled();
  });

  it('422 do servidor mostra CNPJ inválido e mantém o digitado', async () => {
    criar.mockRejectedValue({ status: 422, mensagem: 'cnpj invalido' });
    const t = await montar();
    await t.preencher('Nome da empresa', 'Acme Ltda');
    await t.preencher('CNPJ', '11222333000182');

    await t.salvar();

    expect(t.texto()).toContain('CNPJ inválido. Confira os números.');
    expect(
      t.elemento.querySelector<HTMLInputElement>('input[aria-label="CNPJ"]')!
        .value,
    ).toBe('11222333000182');
  });

  it('409 mostra a mensagem do servidor', async () => {
    criar.mockRejectedValue({ status: 409, mensagem: 'cnpj ja cadastrado' });
    const t = await montar();
    await t.preencher('Nome da empresa', 'Acme Ltda');
    await t.preencher('CNPJ', '11222333000181');

    await t.salvar();

    expect(t.texto()).toContain('cnpj ja cadastrado');
  });

  it('sucesso emite a empresa criada', async () => {
    const criada = {
      id: 'e9',
      nome: 'Acme Ltda',
      cnpj: '11222333000181',
      criadoEm: '',
    };
    criar.mockResolvedValue(criada);
    const t = await montar();
    const emitidas: unknown[] = [];
    t.fixture.componentInstance.criada.subscribe((e: unknown) =>
      emitidas.push(e),
    );
    await t.preencher('Nome da empresa', 'Acme Ltda');
    await t.preencher('CNPJ', '11.222.333/0001-81');

    await t.salvar();

    expect(criar).toHaveBeenCalledWith({
      nome: 'Acme Ltda',
      cnpj: '11.222.333/0001-81',
    });
    expect(emitidas).toEqual([criada]);
  });

  it('422 que não fala de CNPJ mostra a mensagem do servidor', async () => {
    criar.mockRejectedValue({
      status: 422,
      mensagem: 'Nome já usado nesta conta',
    });
    const t = await montar();
    await t.preencher('Nome da empresa', 'Acme Ltda');
    await t.preencher('CNPJ', '11222333000182');

    await t.salvar();

    expect(t.texto()).toContain('Nome já usado nesta conta');
    expect(t.texto()).not.toContain('CNPJ inválido. Confira os números.');
  });
});
