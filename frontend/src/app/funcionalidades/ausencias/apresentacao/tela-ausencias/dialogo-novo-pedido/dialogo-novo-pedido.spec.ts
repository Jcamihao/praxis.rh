import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { PeriodoSaldo } from '../../../dominio/ausencias';
import { DialogoNovoPedido } from './dialogo-novo-pedido';

const periodo = (fracoes: number, saldo: number): PeriodoSaldo => ({
  aquisitivoInicio: '2022-03-01',
  aquisitivoFim: '2023-02-28',
  direito: 30,
  usado: 30 - saldo,
  previsto: 0,
  saldo,
  fracoes,
});

function montar(periodos: PeriodoSaldo[] | null = [periodo(1, 18)]) {
  TestBed.configureTestingModule({});
  const fixture = TestBed.createComponent(DialogoNovoPedido);
  fixture.componentRef.setInput('pessoas', [
    {
      vinculoId: 'v1',
      nome: 'Ana Ribeiro',
      cargo: 'Product designer',
      dataAdmissao: '2022-03-10',
    },
    {
      vinculoId: 'v2',
      nome: 'Bruno Carvalho',
      cargo: 'Dev back-end',
      dataAdmissao: '2023-08-01',
    },
  ]);
  fixture.componentRef.setInput('hoje', '2026-12-05');
  fixture.componentRef.setInput('periodos', periodos);
  fixture.detectChanges();
  const emitidos: unknown[] = [];
  const escolhas: (string | null)[] = [];
  fixture.componentInstance.salvar.subscribe((p) => emitidos.push(p));
  fixture.componentInstance.escolheu.subscribe((e) => escolhas.push(e));
  const elemento = fixture.nativeElement as HTMLElement;
  const digitar = (seletor: string, valor: string) => {
    const campo = elemento.querySelector<
      HTMLInputElement | HTMLTextAreaElement
    >(seletor);
    if (!campo) throw new Error(`campo ${seletor} não existe`);
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const clicar = (texto: string) => {
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === texto)
      ?.click();
    fixture.detectChanges();
  };
  const escolherAna = () => {
    digitar('#pedido-busca', 'ana');
    [...elemento.querySelectorAll('button')]
      .find((b) => (b.textContent ?? '').includes('Ana Ribeiro'))
      ?.click();
    fixture.detectChanges();
  };
  return {
    fixture,
    elemento,
    emitidos,
    escolhas,
    digitar,
    clicar,
    escolherAna,
  };
}

describe('DialogoNovoPedido', () => {
  it('pede a pessoa, o início e o fim com os textos do design', () => {
    const { elemento, emitidos, clicar } = montar();
    clicar('Criar pedido');
    expect(emitidos).toHaveLength(0);
    const texto = elemento.textContent ?? '';
    expect(texto).toContain('Escolha a pessoa.');
    expect(texto).toContain('Informe o início.');
    expect(texto).toContain('Informe o fim.');
  });

  it('busca sem acento, mostra a pessoa escolhida e avisa quem escolheu', () => {
    const { fixture, elemento, escolhas, digitar, clicar } = montar();
    digitar('#pedido-busca', 'ZZ');
    expect(elemento.textContent).toContain(
      'Nenhuma pessoa com esse nome. Confira a grafia.',
    );
    digitar('#pedido-busca', 'ana');
    [...elemento.querySelectorAll('button')]
      .find((b) => (b.textContent ?? '').includes('Ana Ribeiro'))
      ?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Product designer');
    expect(escolhas).toEqual(['v1']);
    clicar('Trocar');
    expect(escolhas).toEqual(['v1', null]);
  });

  it('mascara as datas, resume o período e mostra saldo e regras de férias', () => {
    const { elemento, escolherAna, digitar } = montar();
    escolherAna();
    digitar('#pedido-inicio', '05012027');
    digitar('#pedido-fim', '16012027');
    const texto = elemento.textContent ?? '';
    expect(
      (elemento.querySelector('#pedido-inicio') as HTMLInputElement).value,
    ).toBe('05/01/2027');
    expect(texto).toContain('12 dias corridos · ter, 05/01 a sáb, 16/01');
    expect(texto).toContain('Saldo de férias');
    expect(texto).toContain('18 dias');
    expect(texto).toContain('Depois deste pedido: 6 dias.');
    expect(texto).toContain('Em até 3 períodos');
  });

  it('mostra o limite do motivo vindo do domínio (200)', () => {
    const { elemento, escolherAna } = montar();
    escolherAna();
    expect(elemento.querySelector('.contador')?.textContent?.trim()).toBe(
      '0/200',
    );
    expect(
      elemento.querySelector<HTMLTextAreaElement>('#pedido-motivo')?.maxLength,
    ).toBe(200);
  });

  it('bloqueia o envio quando o período passa do saldo', () => {
    const { elemento, emitidos, escolherAna, digitar, clicar } = montar();
    escolherAna();
    digitar('#pedido-inicio', '05/01/2027');
    digitar('#pedido-fim', '31/01/2027');
    expect(elemento.textContent).toContain(
      'O período passa do saldo de férias. Encurte o período.',
    );
    clicar('Criar pedido');
    expect(emitidos).toHaveLength(0);
  });

  it('emite o pedido com datas ISO e omite o motivo em branco', () => {
    const { emitidos, escolherAna, digitar, clicar } = montar();
    escolherAna();
    clicar('Atestado');
    digitar('#pedido-inicio', '05/12/2026');
    digitar('#pedido-fim', '06/12/2026');
    digitar('#pedido-motivo', '   ');
    clicar('Criar pedido');
    expect(emitidos).toEqual([
      {
        vinculoId: 'v1',
        tipo: 'ATESTADO',
        inicio: '2026-12-05',
        fim: '2026-12-06',
      },
    ]);
  });

  it('sem os períodos de férias não inventa regra: a API decide', () => {
    const { elemento, emitidos, escolherAna, digitar, clicar } = montar(null);
    escolherAna();
    digitar('#pedido-inicio', '05/01/2027');
    digitar('#pedido-fim', '31/01/2027');
    expect(elemento.textContent).not.toContain('Saldo de férias');
    digitar('#pedido-motivo', 'Viagem');
    clicar('Criar pedido');
    expect(emitidos).toHaveLength(1);
    expect(emitidos[0]).toMatchObject({ observacao: 'Viagem' });
  });
});
