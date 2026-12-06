import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  carregarServico,
  configurarTela,
  detalheExemplo,
  vinculoExemplo,
} from '../apoio-testes';
import { SecaoAdmissoes } from './secao-admissoes';

describe('SecaoAdmissoes', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  async function montar(extra = {}) {
    await carregarServico(detalheExemplo(extra));
    const fixture = TestBed.createComponent(SecaoAdmissoes);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('linha com empresa do vínculo, cargo, início, situação em palavras e Abrir', async () => {
    const el = await montar({
      vinculos: [{ ...vinculoExemplo, admissaoId: 'a1' }],
      admissoes: [
        {
          id: 'a1',
          cargo: 'Vendedora',
          status: 'EM_CONFERENCIA',
          dataInicio: '2026-12-15',
        },
      ],
    });
    const texto = el.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(texto).toContain('Admissões.');
    expect(texto).toContain('Admissões ligadas a esta pessoa.');
    expect(texto).toContain('Padaria Trigo');
    expect(texto).toContain('Vendedora · início 15/12/2026');
    expect(texto).toContain('Em conferência');
    expect(texto).not.toContain('EM_CONFERENCIA');
    const abrir = el.querySelector('a.abrir') as HTMLAnchorElement;
    expect(abrir.getAttribute('href')).toBe('/admissoes/a1');
    expect(el.querySelector('.etiqueta.st-EM_CONFERENCIA')).not.toBeNull();
  });

  it('admissão sem vínculo ligado mostra o cargo como título', async () => {
    const el = await montar({
      admissoes: [
        {
          id: 'a2',
          cargo: 'Auxiliar',
          status: 'EXPORTADA',
          dataInicio: '2026-03-06',
        },
      ],
    });
    expect(el.querySelector('.titulo-linha')?.textContent).toBe('Auxiliar');
    expect(el.querySelector('.detalhe')?.textContent?.trim()).toBe(
      'início 06/03/2026',
    );
  });

  it('sem admissão mostra o vazio do design com o botão Nova admissão', async () => {
    const el = await montar();
    expect(el.textContent).toContain('Nenhuma admissão ligada a esta pessoa.');
    const acao = el.querySelector('a.acao-azul') as HTMLAnchorElement;
    expect(acao.textContent).toContain('Nova admissão');
    expect(acao.getAttribute('href')).toBe('/admissoes/nova');
  });
});
