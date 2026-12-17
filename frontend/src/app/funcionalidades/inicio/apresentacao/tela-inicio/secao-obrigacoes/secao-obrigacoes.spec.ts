import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { ObrigacaoInicio } from '../../../dominio/inicio';
import { SecaoObrigacoes } from './secao-obrigacoes';

const obrigacoes: ObrigacaoInicio[] = [
  { codigo: 'DCTFWEB', rotulo: 'Entrega da DCTFWeb', venceEm: '2026-12-15' },
  {
    codigo: 'FGTS',
    rotulo: 'Recolhimento do FGTS',
    venceEm: '2026-12-18',
  },
];

describe('SecaoObrigacoes', () => {
  const montar = (lista: ObrigacaoInicio[]) => {
    const fixture = TestBed.createComponent(SecaoObrigacoes);
    fixture.componentRef.setInput('numero', '05');
    fixture.componentRef.setInput('obrigacoes', lista);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o título, o subtítulo e uma linha por obrigação', () => {
    const elemento = montar(obrigacoes);
    expect(elemento.textContent).toContain('Obrigações do mês');
    expect(elemento.textContent).toContain(
      'Datas em dia não útil vêm antecipadas.',
    );
    expect(elemento.querySelectorAll('prax-linha-obrigacao')).toHaveLength(2);
    expect(elemento.textContent).toContain('Entrega da DCTFWeb');
    expect(elemento.textContent).toContain('Vence em 15/12');
    expect(elemento.textContent).toContain('15/12/2026');
  });

  it('cada linha leva o selo de regra em validação', () => {
    const elemento = montar(obrigacoes);
    expect(elemento.querySelectorAll('prax-selo-regra-validacao')).toHaveLength(
      2,
    );
    expect(elemento.textContent).toContain('Regra em validação');
  });

  it('sem nota de antecipação, porque o backend não manda a data original', () => {
    const elemento = montar(obrigacoes);
    expect(elemento.textContent).not.toContain('antecipado');
    expect(elemento.textContent).not.toContain('era ');
  });

  it('lista vazia mostra o texto do design', () => {
    const elemento = montar([]);
    expect(elemento.textContent).toContain('Nenhuma obrigação neste mês.');
    expect(elemento.querySelector('prax-linha-obrigacao')).toBeNull();
  });
});
