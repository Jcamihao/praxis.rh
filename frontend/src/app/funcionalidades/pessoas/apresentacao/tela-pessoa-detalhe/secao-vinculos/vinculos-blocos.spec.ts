import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  carregarServico,
  casos,
  configurarTela,
  detalheExemplo,
  vinculoExemplo,
} from '../apoio-testes';
import { VinculosPessoaService } from './vinculos-pessoa.service';
import { SecaoVinculos } from './secao-vinculos';

const historicoExemplo = [
  {
    id: 'a1',
    campo: 'AREA',
    valorAnterior: 'Marketing',
    valorNovo: 'Comercial',
    vigenteDesde: '2025-04-01',
    criadoEm: '2025-03-25T12:00:00.000Z',
  },
  {
    id: 'a2',
    campo: 'GESTOR',
    valorAnterior: 'g1',
    valorNovo: 'g2',
    vigenteDesde: '2026-08-01',
    criadoEm: '2026-07-28T12:00:00.000Z',
  },
];

const excecaoExemplo = {
  id: 'e1',
  tipo: 'ESTABILIDADE_MATERNIDADE',
  motivo: 'Motivo sensível de teste',
  ilegivel: false,
  dataDesligamento: '2026-02-01',
  janelaFim: '2026-07-07',
  criadoPorId: 'u1',
  criadoEm: '2026-02-02T13:00:00.000Z',
};

describe('blocos de leitura do vínculo (Vínculos)', () => {
  beforeEach(() => {
    configurarTela();
  });
  afterEach(() => vi.restoreAllMocks());

  async function montar() {
    const servico = await carregarServico(detalheExemplo());
    const fixture = TestBed.createComponent(SecaoVinculos);
    // O serviço é do componente (providers da seção): pega a instância dele, não a da raiz.
    const leitura = fixture.debugElement.injector.get(VinculosPessoaService);
    // A detecção roda dentro da espera: a leitura começa no primeiro ciclo e termina por sinal.
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(leitura.carregando()).toBe(false);
    });
    return {
      servico,
      fixture,
      leitura,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  describe('01 Vínculo atual', () => {
    it('mostra empresa, cargo, área, gestor e admissão do vínculo que o hero resume', async () => {
      const { el } = await montar();
      expect(pares(el, '.atual .linha')).toEqual([
        ['Empresa', 'Padaria Trigo'],
        ['Cargo', 'Vendedora'],
        ['Área', 'Comercial'],
        ['Gestor', 'Sem gestor'],
        ['Admissão', '05/01/2026'],
      ]);
    });

    it('sem estabilidade não mostra a faixa', async () => {
      const { el } = await montar();
      expect(el.querySelector('.faixa')).toBeNull();
    });

    it('com estabilidade mostra a data até quando vai', async () => {
      casos.estabilidade.mockResolvedValue({
        emEstabilidade: true,
        janelas: [
          {
            inicio: '2020-01-01',
            fim: '2020-02-01',
            estabilidadeAte: '2020-07-07',
          },
          {
            inicio: '2000-01-01',
            fim: '2099-12-31',
            estabilidadeAte: '2099-03-07',
          },
        ],
      });
      const { el } = await montar();
      expect(el.querySelector('.faixa')?.textContent).toContain(
        'Em estabilidade até 07/03/2099.',
      );
    });

    it('Alterar cargo e Desligar abrem a edição do vínculo', async () => {
      const { servico, el } = await montar();
      const atalhos = [
        ...el.querySelectorAll<HTMLButtonElement>('.atalhos button'),
      ];
      expect(atalhos.map((b) => b.textContent?.trim())).toEqual([
        'Alterar cargo',
        'Desligar',
      ]);
      const iniciar = vi.spyOn(servico, 'iniciarEdicaoVinculo');
      atalhos[1].click();
      expect(iniciar).toHaveBeenCalledWith(vinculoExemplo);
    });
  });

  describe('02 Histórico contratual', () => {
    it('lista do mais novo ao mais antigo, com o ponto azul só no mais novo', async () => {
      casos.historico.mockResolvedValue(historicoExemplo);
      const { el } = await montar();
      const eventos = [...el.querySelectorAll('.evento')];
      expect(
        eventos.map((e) => e.querySelector('.titulo')?.textContent),
      ).toEqual([
        'Gestor: Gestor definido → Gestor definido',
        'Área: Marketing → Comercial',
      ]);
      expect(eventos.map((e) => e.classList.contains('atual'))).toEqual([
        true,
        false,
      ]);
      expect(eventos[1].querySelector('.subtitulo')?.textContent).toBe(
        'Vigente desde 01/04/2025 · criado em 25/03/2025',
      );
    });

    it('sem alterações mostra o texto de vazio', async () => {
      const { el } = await montar();
      expect(el.textContent).toContain(
        'Nenhuma alteração de cargo, área ou gestor ainda.',
      );
    });

    it('falha do histórico mostra o aviso e Tentar de novo recarrega', async () => {
      casos.historico.mockRejectedValueOnce({ status: 500 });
      const { el, leitura } = await montar();
      expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
        'Não deu para carregar o histórico. Tente de novo.',
      );
      casos.historico.mockResolvedValue([]);
      (el.querySelector('.estado button') as HTMLButtonElement).click();
      await vi.waitFor(() => expect(leitura.erroHistorico()).toBeNull());
      expect(casos.historico).toHaveBeenCalled();
    });

    it('Como era neste dia: data inválida não chega à API', async () => {
      const { leitura } = await montar();
      await leitura.consultarNaData('v1', '31/02/2026');
      expect(casos.naData).not.toHaveBeenCalled();
      expect(leitura.erroConsulta()).toBe('Data inválida. Use dd/mm/aaaa.');
    });

    it('Como era neste dia: mostra cargo, área e gestor da data', async () => {
      const { leitura, fixture, el } = await montar();
      await leitura.consultarNaData('v1', '07/03/2026');
      fixture.detectChanges();
      expect(casos.naData).toHaveBeenCalledWith('v1', '2026-03-07');
      expect(pares(el, '.resultado .linha')).toEqual([
        ['Cargo', 'Vendedora'],
        ['Área', '—'],
        ['Gestor', 'Sem gestor'],
      ]);
    });

    it('Como era neste dia: data antes da admissão (400) mostra a frase de aviso', async () => {
      casos.naData.mockRejectedValue({ status: 400 });
      const { leitura } = await montar();
      await leitura.consultarNaData('v1', '01/01/2025');
      expect(leitura.erroConsulta()).toBe('Data anterior à admissão.');
      expect(leitura.consulta()).toBeNull();
    });
  });

  describe('03 Exceções', () => {
    it('sem exceções mostra o texto curto de vazio', async () => {
      const { el } = await montar();
      expect(el.textContent).toContain('Nenhuma exceção registrada.');
    });

    it('o motivo não aparece até o clique em Ver motivo', async () => {
      casos.excecoes.mockResolvedValue([excecaoExemplo]);
      const { el, leitura, fixture } = await montar();
      expect(el.textContent).toContain('Justa causa em estabilidade');
      expect(el.textContent).toContain('Registrada em 02/02/2026');
      expect(el.textContent).toContain('Dado sensível');
      expect(el.textContent).not.toContain('Motivo sensível de teste');

      (el.querySelector('.ver') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(el.textContent).toContain('Motivo sensível de teste');
      expect(leitura.motivosVisiveis().has('e1')).toBe(true);
    });

    it('motivo ilegível mostra a frase de ilegível, sem o texto cifrado', async () => {
      casos.excecoes.mockResolvedValue([
        { ...excecaoExemplo, motivo: null, ilegivel: true },
      ]);
      const { el, leitura, fixture } = await montar();
      leitura.alternarMotivo('e1');
      fixture.detectChanges();
      expect(el.textContent).toContain('Motivo ilegível.');
    });

    it('403 nas exceções mostra o aviso de acesso no bloco', async () => {
      casos.excecoes.mockRejectedValue({ status: 403 });
      const { el } = await montar();
      expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
        'Só administradores e analistas veem as exceções.',
      );
    });
  });

  it('sem vínculo nenhum os blocos não aparecem', async () => {
    await carregarServico(detalheExemplo({ vinculos: [] }));
    const fixture = TestBed.createComponent(SecaoVinculos);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.atual'),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.evento'),
    ).toBeNull();
    expect(casos.historico).not.toHaveBeenCalled();
  });
});

/** Pares [rótulo, valor] de cada linha: o texto cola rótulo e valor sem espaço (espaços de template somem). */
function pares(el: HTMLElement, seletor: string): string[][] {
  return [...el.querySelectorAll(seletor)].map((linha) => [
    linha.querySelector('dt')?.textContent?.trim() ?? '',
    linha.querySelector('dd')?.textContent?.trim() ?? '',
  ]);
}
