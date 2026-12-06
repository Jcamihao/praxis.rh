import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { PessoaPainel } from '../../../dominio/painel';
import { Viewport } from '../../../../../compartilhado/viewport';
import { LinhaPessoa } from './linha-pessoa';

const pessoa: PessoaPainel = {
  pessoaId: 'p1',
  vinculoId: 'v1',
  nome: 'Bruno Reis',
  cargo: 'Gerente',
  situacaoDia: 'ATRASADO',
  entrada: '09:10',
  atrasoMin: 10,
  dataAdmissao: '2026-03-02',
  gestor: { vinculoId: 'v9', nome: 'Carla Dias' },
  saldoFeriasDias: 12,
  bancoHorasMin: -90,
};

describe('LinhaPessoa', () => {
  const montar = (expandida: boolean) => {
    const fixture = TestBed.createComponent(LinhaPessoa);
    fixture.componentRef.setInput('pessoa', pessoa);
    fixture.componentRef.setInput('expandida', expandida);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o status com texto e o aria-expanded da linha', () => {
    const elemento = montar(false);
    expect(elemento.textContent).toContain('Atrasado');
    expect(
      elemento.querySelector('button')?.getAttribute('aria-expanded'),
    ).toBe('false');
    expect(elemento.querySelector('dl')).toBeNull();
  });

  it('abre os detalhes com data no formato brasileiro e banco negativo', () => {
    const elemento = montar(true);
    expect(
      elemento.querySelector('button')?.getAttribute('aria-expanded'),
    ).toBe('true');
    expect(elemento.textContent).toContain('02/03/2026');
    expect(elemento.textContent).toContain('Carla Dias');
    expect(elemento.textContent).toContain('12 dias');
    expect(elemento.textContent).toContain('-1h 30min');
  });

  it('desktop: cargo e horário em colunas, etiqueta pastel de Atrasado', () => {
    const elemento = montar(false);
    expect(elemento.querySelector('.cargo')?.textContent).toBe('Gerente');
    expect(elemento.querySelector('.entrada')?.textContent).toBe('09:10');
    expect(elemento.querySelector('.etiqueta')?.className).toContain(
      'atrasado',
    );
  });

  it('celular: situação e horário sob o nome, e o cargo só no detalhe aberto', () => {
    TestBed.inject(Viewport).celular.set(true);
    const fechada = montar(false);
    expect(fechada.querySelector('.cargo')).toBeNull();
    expect(fechada.querySelector('.situacao')?.textContent).toContain(
      'Atrasado09:10',
    );
    const aberta = montar(true);
    expect(aberta.querySelector('.cargo-detalhe')?.textContent).toContain(
      'Gerente',
    );
  });
});
