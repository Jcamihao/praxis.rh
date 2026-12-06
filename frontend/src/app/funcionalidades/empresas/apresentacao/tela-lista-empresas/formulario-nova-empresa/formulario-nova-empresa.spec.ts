import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CriarEmpresaUseCase } from '../../../aplicacao/criar-empresa.use-case';
import { FormularioNovaEmpresa } from './formulario-nova-empresa';

describe('FormularioNovaEmpresa', () => {
  const criar = vi.fn();

  const montar = async () => {
    const fixture = TestBed.createComponent(FormularioNovaEmpresa);
    const elemento = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const campo = (id: string) =>
      elemento.querySelector<HTMLInputElement>(`#${id}`)!;
    const preencher = async (id: string, valor: string) => {
      const c = campo(id);
      c.value = valor;
      c.dispatchEvent(new Event('input'));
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
      campo,
      preencher,
      salvar,
      texto: () => elemento.textContent ?? '',
      alertas: () =>
        [...elemento.querySelectorAll('[role="alert"]')].map(
          (a) => a.textContent ?? '',
        ),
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

  it('abre com o foco no nome da empresa', async () => {
    const fixture = TestBed.createComponent(FormularioNovaEmpresa);
    document.body.append(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('empresa-nome');
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('nome vazio mostra o erro no campo e não chama o caso de uso', async () => {
    const t = await montar();
    await t.preencher('empresa-cnpj', '11222333000181');

    await t.salvar();

    expect(t.alertas()).toEqual([
      expect.stringContaining('Informe o nome da empresa.'),
    ]);
    expect(t.campo('empresa-nome').getAttribute('aria-invalid')).toBe('true');
    expect(criar).not.toHaveBeenCalled();
  });

  it('CNPJ com menos de 14 dígitos mostra CNPJ inválido no campo do CNPJ', async () => {
    const t = await montar();
    await t.preencher('empresa-nome', 'Acme Ltda');
    await t.preencher('empresa-cnpj', '1122');

    await t.salvar();

    expect(t.alertas()).toEqual([
      expect.stringContaining('CNPJ inválido. Confira os números.'),
    ]);
    expect(t.campo('empresa-cnpj').getAttribute('aria-invalid')).toBe('true');
    expect(criar).not.toHaveBeenCalled();
  });

  it('digitar no campo limpa o erro dele', async () => {
    const t = await montar();
    await t.salvar();
    expect(t.alertas()).toHaveLength(2);

    await t.preencher('empresa-nome', 'A');

    expect(t.alertas()).toHaveLength(1);
  });

  it('aplica a máscara do CNPJ enquanto digita', async () => {
    const t = await montar();

    await t.preencher('empresa-cnpj', '11222333000181');

    expect(t.campo('empresa-cnpj').value).toBe('11.222.333/0001-81');
  });

  it('422 do servidor mostra CNPJ inválido e mantém o digitado', async () => {
    criar.mockRejectedValue({ status: 422, mensagem: 'cnpj invalido' });
    const t = await montar();
    await t.preencher('empresa-nome', 'Acme Ltda');
    await t.preencher('empresa-cnpj', '11222333000182');

    await t.salvar();

    expect(t.texto()).toContain('CNPJ inválido. Confira os números.');
    expect(t.campo('empresa-cnpj').value).toBe('11.222.333/0001-82');
  });

  it('409 mostra a mensagem do servidor no campo do CNPJ', async () => {
    criar.mockRejectedValue({ status: 409, mensagem: 'cnpj ja cadastrado' });
    const t = await montar();
    await t.preencher('empresa-nome', 'Acme Ltda');
    await t.preencher('empresa-cnpj', '11222333000181');

    await t.salvar();

    expect(t.alertas()).toEqual([
      expect.stringContaining('cnpj ja cadastrado'),
    ]);
    expect(t.campo('empresa-cnpj').getAttribute('aria-invalid')).toBe('true');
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
    await t.preencher('empresa-nome', 'Acme Ltda');
    await t.preencher('empresa-cnpj', '11222333000181');

    await t.salvar();

    expect(criar).toHaveBeenCalledWith({
      nome: 'Acme Ltda',
      cnpj: '11.222.333/0001-81',
    });
    expect(emitidas).toEqual([criada]);
  });

  it('422 que não fala de CNPJ mostra a mensagem do servidor, fora dos campos', async () => {
    criar.mockRejectedValue({
      status: 422,
      mensagem: 'Nome já usado nesta conta',
    });
    const t = await montar();
    await t.preencher('empresa-nome', 'Acme Ltda');
    await t.preencher('empresa-cnpj', '11222333000182');

    await t.salvar();

    expect(t.texto()).toContain('Nome já usado nesta conta');
    expect(t.texto()).not.toContain('CNPJ inválido. Confira os números.');
  });

  it('Escape e Cancelar pedem para fechar', async () => {
    const t = await montar();
    const fechou = vi.fn();
    t.fixture.componentInstance.fechar.subscribe(fechou);

    t.elemento
      .querySelector('form')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    t.elemento.querySelector<HTMLButtonElement>('.cancelar')!.click();

    expect(fechou).toHaveBeenCalledTimes(2);
  });
});
