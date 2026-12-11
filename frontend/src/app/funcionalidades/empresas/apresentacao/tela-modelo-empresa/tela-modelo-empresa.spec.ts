import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import type { Perfil } from '../../../auth/dominio/perfil';
import { LerModeloUseCase } from '../../aplicacao/ler-modelo.use-case';
import { ObterEmpresaUseCase } from '../../aplicacao/obter-empresa.use-case';
import { SalvarModeloUseCase } from '../../aplicacao/salvar-modelo.use-case';
import { TelaModeloEmpresa } from './tela-modelo-empresa';

const empresa = {
  id: 'e1',
  nome: 'Acme Ltda',
  cnpj: '11222333000181',
  criadoEm: '',
};
const modeloInicial = [
  { tipo: 'CPF', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
];

const perfil = (papel: Perfil['papel']): Perfil => ({
  id: 'u1',
  nome: 'Ana',
  email: 'ana@exemplo.com',
  papel,
  escritorio: { id: 'x1', nome: 'Escritório' },
  modulos: ['ADMISSAO'],
});

describe('TelaModeloEmpresa', () => {
  const ler = vi.fn();
  const salvar = vi.fn();

  const montar = async (papel: Perfil['papel']) => {
    TestBed.inject(SessaoStore).definir(perfil(papel));
    const fixture = TestBed.createComponent(TelaModeloEmpresa);
    const elemento = fixture.nativeElement as HTMLElement;
    const estabilizar = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    fixture.detectChanges();
    await estabilizar();
    const botao = (rotulo: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          (b.textContent ?? '').includes(rotulo) ||
          (b.getAttribute('aria-label') ?? '').includes(rotulo),
      );
    return {
      elemento,
      estabilizar,
      texto: () =>
        [
          elemento.textContent ?? '',
          ...[
            ...elemento.querySelectorAll<HTMLInputElement>(
              'input[aria-label="Nome do documento"]',
            ),
          ].map((campo) => campo.value),
        ].join(' '),
      botao,
      clicar: async (rotulo: string) => {
        botao(rotulo)!.click();
        await estabilizar();
      },
      salvarDireto: () =>
        (
          fixture.componentInstance as unknown as {
            servico: { salvar(): Promise<void> };
          }
        ).servico.salvar(),
      digitarTipo: async (valor: string) => {
        const campo = elemento.querySelector<HTMLInputElement>(
          'input[aria-label="Novo documento"]',
        )!;
        campo.value = valor;
        campo.dispatchEvent(new Event('input'));
        await estabilizar();
      },
      renomearLinha: async (i: number, valor: string) => {
        const campo = elemento.querySelectorAll<HTMLInputElement>(
          'input[aria-label="Nome do documento"]',
        )[i];
        campo.value = valor;
        campo.dispatchEvent(new Event('input'));
        await estabilizar();
      },
    };
  };

  beforeEach(() => {
    ler.mockReset();
    salvar.mockReset();
    salvar.mockImplementation((_empresaId: string, itens: unknown) =>
      Promise.resolve(itens),
    );
    ler.mockResolvedValue(modeloInicial);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'e1' }) } },
        },
        {
          provide: ObterEmpresaUseCase,
          useValue: { executar: () => Promise.resolve(empresa) },
        },
        { provide: LerModeloUseCase, useValue: { executar: ler } },
        { provide: SalvarModeloUseCase, useValue: { executar: salvar } },
      ],
    });
  });

  it('ANALISTA vê o modelo só de leitura', async () => {
    const t = await montar('ANALISTA');

    expect(t.texto()).toContain('CPF');
    expect(t.texto()).toContain('Só administradores alteram o modelo.');
    expect(t.botao('Salvar modelo')).toBeUndefined();
    expect(t.botao('Adicionar')).toBeUndefined();
    expect(t.botao('Remover')).toBeUndefined();
  });

  it('ADMIN adiciona um tipo novo e vê a contagem', async () => {
    const t = await montar('ADMIN');

    await t.digitarTipo('cnh_2026');
    await t.clicar('Adicionar');

    expect(t.texto()).toContain('Cnh_2026');
    expect(t.texto()).toContain('3 de 20');
  });

  it('tipo repetido não entra e mostra a mensagem', async () => {
    const t = await montar('ADMIN');

    await t.digitarTipo('CPF');
    await t.clicar('Adicionar');

    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Esse tipo já está na lista. Escolha outro.',
    );
    expect(t.texto()).toContain('2 de 20');
  });

  it('o 21º item é recusado pela tela', async () => {
    ler.mockResolvedValue(
      Array.from({ length: 20 }, (_, i) => ({
        tipo: `DOC_${i}`,
        obrigatorio: false,
      })),
    );
    const t = await montar('ADMIN');

    expect(t.texto()).toContain('20 de 20');
    expect(t.botao('Adicionar')!.disabled).toBe(true);
    expect(
      t.elemento.querySelector<HTMLInputElement>(
        'input[aria-label="Novo documento"]',
      )!.disabled,
    ).toBe(true);
  });

  it('ANALISTA não vê o campo de renomear as linhas', async () => {
    const t = await montar('ANALISTA');

    expect(
      t.elemento.querySelector('input[aria-label="Nome do documento"]'),
    ).toBeNull();
  });

  it('ADMIN renomeia uma linha e o rótulo padrão vira código ao salvar', async () => {
    const t = await montar('ADMIN');

    await t.renomearLinha(1, 'Comprovante de residência');

    expect(t.texto()).toContain('Alterações não salvas.');
    await t.clicar('Salvar modelo');
    expect(salvar).toHaveBeenCalledWith('e1', [
      { tipo: 'CPF', obrigatorio: true },
      { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: false },
    ]);
  });

  it('renomear para um nome repetido barra o salvar e marca a linha', async () => {
    const t = await montar('ADMIN');

    await t.renomearLinha(1, 'CPF');
    await t.clicar('Salvar modelo');

    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Esse tipo já está na lista. Escolha outro.',
    );
    expect(salvar).not.toHaveBeenCalled();

    await t.renomearLinha(1, 'Foto 3x4');
    expect(t.elemento.querySelector('[role="alert"]')).toBeNull();
  });

  it('mostra Alterações não salvas depois de mudar', async () => {
    const t = await montar('ADMIN');
    expect(t.texto()).not.toContain('Alterações não salvas.');

    await t.clicar('Remover');

    expect(t.texto()).toContain('Alterações não salvas.');
  });

  it('salvar duas vezes seguidas faz uma chamada', async () => {
    salvar.mockReturnValue(new Promise(() => undefined));
    const t = await montar('ADMIN');

    t.botao('Salvar modelo')!.click();
    t.botao('Salvar modelo')!.click();
    await t.estabilizar();

    expect(salvar).toHaveBeenCalledTimes(1);
  });

  it('422 do servidor aparece como mensagem e a lista digitada fica', async () => {
    salvar.mockRejectedValue({ status: 422, mensagem: 'tipo repetido' });
    const t = await montar('ADMIN');

    await t.clicar('Salvar modelo');

    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'tipo repetido',
    );
    expect(t.texto()).toContain('CPF');
    expect(t.texto()).toContain('Foto 3x4');
  });

  it('salvo mostra confirmação com a lista do servidor', async () => {
    salvar.mockResolvedValue(modeloInicial);
    const t = await montar('ADMIN');

    await t.clicar('Salvar modelo');

    expect(t.texto()).toContain('Modelo salvo.');
    expect(salvar).toHaveBeenCalledWith('e1', modeloInicial);
  });

  it('não deixa apagar a última linha e barra salvar sem conferência', async () => {
    const t = await montar('ADMIN');

    await t.clicar('Remover'); // sobra 1
    await t.clicar('Remover'); // barrado

    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Adicione pelo menos um documento ao modelo.',
    );
    expect(t.texto()).toContain('Foto 3x4');

    await t.clicar('Salvar modelo');

    expect(salvar).toHaveBeenCalledWith('e1', [
      { tipo: 'FOTO_3X4', obrigatorio: false },
    ]);
  });

  it('422 do servidor mantém o item digitado na lista e mostra a mensagem', async () => {
    salvar.mockRejectedValue({ status: 422, mensagem: 'tipo repetido' });
    const t = await montar('ADMIN');
    await t.digitarTipo('EXTRA');
    await t.clicar('Adicionar');

    await t.clicar('Salvar modelo');

    expect(t.texto()).toContain('Extra');
    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'tipo repetido',
    );
  });

  it('o botão de obrigatório é uma chave que reflete o estado', async () => {
    const t = await montar('ADMIN');
    const chaves = [
      ...t.elemento.querySelectorAll<HTMLButtonElement>('[role="switch"]'),
    ];
    expect(chaves.map((c) => c.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
    ]);

    chaves[1].click();
    await t.estabilizar();

    expect(
      t.elemento
        .querySelectorAll('[role="switch"]')[1]
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(t.texto()).toContain('Alterações não salvas.');
  });

  it('falha ao carregar mostra o erro com Tentar de novo', async () => {
    ler.mockRejectedValueOnce({ status: 500 });
    const t = await montar('ADMIN');

    expect(t.elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Não deu para carregar o modelo.',
    );
    ler.mockResolvedValue(modeloInicial);
    await t.clicar('Tentar de novo');
    expect(t.texto()).toContain('CPF');
  });

  it('salvar sem permissão de administrador não chama o servidor', async () => {
    const t = await montar('ANALISTA');

    await t.salvarDireto();

    expect(salvar).not.toHaveBeenCalled();
  });
});
