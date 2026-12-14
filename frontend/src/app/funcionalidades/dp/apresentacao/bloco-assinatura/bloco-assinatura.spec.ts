import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { SituacaoAssinatura } from '../../dominio/assinatura';
import { BlocoAssinatura } from './bloco-assinatura';

const HASH = 'a'.repeat(64);
const SEM: SituacaoAssinatura = { hashAtual: HASH, assinatura: null };

function montar(entrada: {
  situacao: SituacaoAssinatura;
  ehAdmin: boolean;
  corrigido?: boolean;
}) {
  const fixture = TestBed.createComponent(BlocoAssinatura);
  fixture.componentRef.setInput('tipo', 'ASO');
  fixture.componentRef.setInput('situacao', entrada.situacao);
  fixture.componentRef.setInput('ehAdmin', entrada.ehAdmin);
  fixture.componentRef.setInput('corrigido', entrada.corrigido ?? false);
  fixture.detectChanges();
  const pedidos: number[] = [];
  fixture.componentInstance.assinar.subscribe(() => pedidos.push(1));
  return { el: fixture.nativeElement as HTMLElement, pedidos };
}

describe('BlocoAssinatura', () => {
  it('ADMIN sem assinatura vê o botão e ele pede o modal', () => {
    const { el, pedidos } = montar({ situacao: SEM, ehAdmin: true });
    expect(el.textContent).toContain('Ainda sem assinatura.');
    const botao = el.querySelector('button.azul') as HTMLButtonElement;
    expect(botao.textContent).toContain('Assinar');
    botao.click();
    expect(pedidos).toHaveLength(1);
  });

  it('ANALISTA vê o motivo e nenhum botão', () => {
    const { el } = montar({ situacao: SEM, ehAdmin: false });
    expect(el.querySelector('button')).toBeNull();
    expect(el.textContent).toContain('Só administradores assinam.');
  });

  it('assinado: mostra quem assinou e Conteúdo íntegro', () => {
    const { el } = montar({
      ehAdmin: true,
      situacao: {
        hashAtual: HASH,
        assinatura: {
          id: 'x',
          tipo: 'ASO',
          alvoId: 'a',
          hashConteudo: HASH,
          assinadoPorId: 'u',
          assinadoPorNome: 'Marina Alves',
          assinadoEm: '2026-12-10T13:42:00.000Z',
          valida: true,
          motivo: null,
        },
      },
    });
    expect(el.textContent).toContain('Assinado por Marina Alves em');
    expect(el.textContent).toContain('Conteúdo íntegro');
    expect(el.querySelector('button')).toBeNull();
  });

  it('conteúdo alterado: aviso rosa com o texto do servidor', () => {
    const { el } = montar({
      ehAdmin: true,
      situacao: {
        hashAtual: 'b'.repeat(64),
        assinatura: {
          id: 'x',
          tipo: 'ASO',
          alvoId: 'a',
          hashConteudo: HASH,
          assinadoPorId: 'u',
          assinadoPorNome: 'Marina Alves',
          assinadoEm: '2026-12-10T13:42:00.000Z',
          valida: false,
          motivo: 'CONTEUDO_ALTERADO',
        },
      },
    });
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'O conteúdo mudou depois da assinatura.',
    );
    expect(el.textContent).toContain('Alterado depois de assinar');
  });

  it('ASO corrigido: selo Corrigido, motivo e sem botão', () => {
    const { el } = montar({ situacao: SEM, ehAdmin: true, corrigido: true });
    expect(el.textContent).toContain('Corrigido');
    expect(el.textContent).toContain('ASO corrigido não pode ser assinado.');
    expect(el.querySelector('button')).toBeNull();
  });
});
