import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { PessoaPainel } from '../../../dominio/painel';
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
});
