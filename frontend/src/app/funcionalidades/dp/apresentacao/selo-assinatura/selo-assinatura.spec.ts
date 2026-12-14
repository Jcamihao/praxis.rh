import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { SituacaoSelo } from '../../dominio/assinatura';
import { SeloAssinatura } from './selo-assinatura';

function montar(situacao: SituacaoSelo, rotulo: string | null = null) {
  const fixture = TestBed.createComponent(SeloAssinatura);
  fixture.componentRef.setInput('situacao', situacao);
  fixture.componentRef.setInput('rotulo', rotulo);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SeloAssinatura', () => {
  it('cada estado mostra ícone e o texto do domínio', () => {
    const esperado: Record<SituacaoSelo, string> = {
      ok: 'Assinado',
      none: 'Sem assinatura',
      alterado: 'Alterado depois de assinar',
      invalido: 'Selo não conferido',
      corrigido: 'Corrigido',
    };
    for (const [situacao, texto] of Object.entries(esperado)) {
      const el = montar(situacao as SituacaoSelo);
      expect(el.textContent).toContain(texto);
      expect(el.querySelector('prax-icone')).not.toBeNull();
      expect(el.querySelector('.marca')).toBeNull();
    }
  });

  it('aceita texto próprio', () => {
    expect(montar('ok', 'Conteúdo íntegro').textContent).toContain(
      'Conteúdo íntegro',
    );
  });
});
