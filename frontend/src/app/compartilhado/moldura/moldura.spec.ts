import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import type { Perfil } from '../../funcionalidades/auth/dominio/perfil';
import { RepositorioSessao } from '../../funcionalidades/auth/aplicacao/repositorio-sessao';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { Moldura } from './moldura';

describe('Moldura', () => {
  const base: Perfil = {
    id: 'u1',
    nome: 'Ana',
    email: 'ana@escritorio.com',
    papel: 'ANALISTA',
    escritorio: { id: 'e1', nome: 'Escritório' },
    modulos: ['PESSOAS', 'ADMISSAO'],
  };
  const sair = vi.fn<() => Promise<void>>();
  const sairDeTodos = vi.fn<() => Promise<void>>();
  let irPara: MockInstance<Router['navigate']>;

  beforeEach(() => {
    sair.mockReset();
    sairDeTodos.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair, sairDeTodos } },
      ],
    });
    irPara = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
  });

  const montar = (perfil: Perfil) => {
    TestBed.inject(SessaoStore).definir(perfil);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture;
  };

  const rotulosDaBarra = (painel: HTMLElement) =>
    [...painel.querySelectorAll('.barra a')].map((a) => a.textContent?.trim());

  const linksDoGrupo = (painel: HTMLElement, id: string) =>
    [...painel.querySelectorAll(`#${id} a`)].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);

  it('barra do celular mostra Início, Pessoas, Ponto, Ausências e Férias coletivas com os módulos', () => {
    const painel = montar({
      ...base,
      modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS'],
    }).nativeElement as HTMLElement;

    expect(rotulosDaBarra(painel)).toEqual([
      'Início',
      'Pessoas',
      'Ponto',
      'Ausências',
      'Férias coletivas',
    ]);
    expect(painel.querySelector('.nome')?.textContent?.trim()).toBe('Ana');
    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Analista',
    );
  });

  it('cada aba da barra tem ícone e rótulo, como o nav do Mobile', () => {
    const painel = montar({
      ...base,
      modulos: ['PESSOAS', 'PONTO', 'FERIAS'],
    }).nativeElement as HTMLElement;

    const abas = [...painel.querySelectorAll('.barra a')];
    expect(abas).toHaveLength(5);
    expect(
      abas.every(
        (a) => a.querySelector('prax-icone') && a.querySelector('span'),
      ),
    ).toBe(true);
  });

  it('sem módulo, a barra fica vazia e Lembretes segue no desktop e no menu', () => {
    const painel = montar({ ...base, modulos: [] })
      .nativeElement as HTMLElement;

    expect(rotulosDaBarra(painel)).toEqual([]);
    expect(painel.querySelector('.pill a[href="/lembretes"]')).not.toBeNull();
  });

  it('pílula segue a ordem da referência: Início, Admissões, Cadastros, Tempo, Folha, Lembretes', () => {
    const painel = montar({
      ...base,
      modulos: ['PESSOAS', 'ADMISSAO', 'PONTO', 'FERIAS', 'FOLHA'],
    }).nativeElement as HTMLElement;
    const itens = [
      ...painel.querySelectorAll('.pill > a, .pill .grupo > button'),
    ].map((el) => el.textContent?.trim());

    expect(itens).toEqual([
      'Início',
      'Admissões',
      'Cadastros',
      'Tempo',
      'Folha',
      'Lembretes',
    ]);
  });

  it('com o módulo DP, o grupo DP entra entre Folha e Lembretes com os itens do design', () => {
    const painel = montar({
      ...base,
      papel: 'ADMIN',
      modulos: ['PESSOAS', 'FOLHA', 'DP'],
    }).nativeElement as HTMLElement;
    const itens = [
      ...painel.querySelectorAll('.pill > a, .pill .grupo > button'),
    ].map((el) => el.textContent?.trim());

    expect(itens).toEqual(['Início', 'Cadastros', 'Folha', 'DP', 'Lembretes']);
    expect(linksDoGrupo(painel, 'grupo-dp')).toEqual([
      ['Painel de saúde', '/dp'],
      ['Afastamentos', '/dp/afastamentos'],
      ['ASO', '/dp/aso'],
      ['CAT', '/dp/cat'],
      ['PGR', '/dp/pgr'],
      ['Checklists', '/dp/checklists'],
      ['Periodicidade', '/dp/periodicidade'],
      ['Calendário', '/dp/calendario'],
      ['Conferência', '/dp/conferencia'],
      ['Desligamentos', '/dp/desligamentos'],
    ]);
  });

  it('sem o módulo DP, Calendário, Conferência e Desligamentos não aparecem', () => {
    const painel = montar({ ...base, papel: 'ADMIN', modulos: ['PESSOAS'] })
      .nativeElement as HTMLElement;

    expect(painel.querySelector('a[href="/dp/calendario"]')).toBeNull();
    expect(painel.querySelector('a[href="/dp/conferencia"]')).toBeNull();
    expect(painel.querySelector('a[href="/dp/desligamentos"]')).toBeNull();
  });

  it('PGR só aparece para o administrador', () => {
    const painel = montar({ ...base, modulos: ['PESSOAS', 'DP'] })
      .nativeElement as HTMLElement;

    expect(
      linksDoGrupo(painel, 'grupo-dp').map(([rotulo]) => rotulo),
    ).not.toContain('PGR');
  });

  it('sem o módulo DP, não há grupo DP nem item no menu do celular', () => {
    const fixture = montar({ ...base, modulos: ['PESSOAS'] });
    const painel = fixture.nativeElement as HTMLElement;
    (painel.querySelector('button.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(painel.querySelector('#grupo-dp')).toBeNull();
    expect(painel.querySelector('#menu-conta a[href="/dp"]')).toBeNull();
  });

  it('no celular, o DP aparece no menu da conta, ao lado de Lembretes', () => {
    const fixture = montar({ ...base, modulos: ['PESSOAS', 'DP'] });
    const painel = fixture.nativeElement as HTMLElement;
    (painel.querySelector('button.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();

    const link = painel.querySelector('#menu-conta a[href="/dp"]');
    expect(link?.textContent?.trim()).toBe('DP');
    expect(link?.classList.contains('so-celular')).toBe(true);
  });

  it('o item da página aberta fica ativo e com aria-current', async () => {
    @Component({ template: '' })
    class Vazia {}
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: '**', component: Vazia }]);
    const fixture = montar({ ...base, modulos: ['PESSOAS', 'DP'] });
    await router.navigateByUrl('/dp/aso');
    fixture.detectChanges();
    const painel = fixture.nativeElement as HTMLElement;

    const atual = [...painel.querySelectorAll('#grupo-dp a')]
      .filter((a) => a.getAttribute('aria-current') === 'page')
      .map((a) => a.getAttribute('href'));
    expect(atual).toEqual(['/dp/aso']);
    expect(
      painel.querySelector('#grupo-dp a[href="/dp/aso"]')?.classList,
    ).toContain('ativa');
    expect(
      painel.querySelector('#grupo-dp a[href="/dp"]')?.classList,
    ).not.toContain('ativa');
    expect(
      painel.querySelector('.pill .grupo:has(#grupo-dp)')?.classList,
    ).toContain('ativa');
  });

  it('agrupa a navegação do desktop em menus e abre/fecha o grupo', () => {
    const fixture = montar({
      ...base,
      modulos: ['PESSOAS', 'ADMISSAO', 'PONTO'],
    });
    const painel = fixture.nativeElement as HTMLElement;
    const botoes = [...painel.querySelectorAll('.pill .grupo > button')];
    expect(botoes.map((b) => b.textContent?.trim())).toEqual([
      'Admissões',
      'Cadastros',
      'Tempo',
    ]);

    const cadastros = botoes[1] as HTMLButtonElement;
    cadastros.click();
    fixture.detectChanges();
    expect(cadastros.getAttribute('aria-expanded')).toBe('true');
    expect(painel.querySelector('#grupo-cadastros')?.textContent).toContain(
      'Empresas',
    );

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(cadastros.getAttribute('aria-expanded')).toBe('false');
  });

  it('Admissões tem Visão geral, Todas as admissões e Nova admissão', () => {
    const painel = montar({ ...base, modulos: ['ADMISSAO'] })
      .nativeElement as HTMLElement;

    expect(linksDoGrupo(painel, 'grupo-admissoes')).toEqual([
      ['Visão geral', '/admissoes/inicio'],
      ['Todas as admissões', '/admissoes'],
      ['Nova admissão', '/admissoes/nova'],
    ]);
  });

  it('Cadastros tem Pessoas, Nova pessoa e Empresas', () => {
    const painel = montar({ ...base, modulos: ['PESSOAS', 'ADMISSAO'] })
      .nativeElement as HTMLElement;

    expect(linksDoGrupo(painel, 'grupo-cadastros')).toEqual([
      ['Pessoas', '/pessoas'],
      ['Nova pessoa', '/pessoas/nova'],
      ['Empresas', '/empresas'],
    ]);
  });

  it('Tempo tem Ponto, Ausências e Férias coletivas', () => {
    const painel = montar({ ...base, modulos: ['PONTO', 'FERIAS'] })
      .nativeElement as HTMLElement;

    expect(linksDoGrupo(painel, 'grupo-tempo')).toEqual([
      ['Ponto', '/ponto'],
      ['Ausências', '/ausencias'],
      ['Férias coletivas', '/ferias-coletivas'],
    ]);
  });

  it('Folha só aparece com o módulo FOLHA e lista as telas sem id', () => {
    const sem = montar({ ...base, modulos: ['PESSOAS'] })
      .nativeElement as HTMLElement;
    expect(sem.querySelector('#grupo-folha')).toBeNull();

    const com = montar({ ...base, modulos: ['FOLHA'] })
      .nativeElement as HTMLElement;
    expect(linksDoGrupo(com, 'grupo-folha')).toEqual([
      ['Competências', '/folha'],
      ['13º salário', '/folha/decimo-terceiro'],
      ['Rescisão', '/folha/rescisao'],
      ['Custos', '/folha/custos'],
      ['Convenções', '/folha/convencoes'],
    ]);
  });

  it('mostra o papel de administrador', () => {
    const painel = montar({ ...base, papel: 'ADMIN' })
      .nativeElement as HTMLElement;

    expect(painel.querySelector('.papel')?.textContent?.trim()).toBe(
      'Administrador',
    );
  });

  describe('faixa de assinatura', () => {
    it('administrador vê o aviso de fatura com Pagar', () => {
      const painel = montar({
        ...base,
        papel: 'ADMIN',
        acesso: {
          situacao: 'AVISO',
          diasDeAtraso: 0,
          urlPagamento: 'https://pagamento.exemplo/f',
        },
      }).nativeElement as HTMLElement;

      const faixa = painel.querySelector('.faixa-acesso') as HTMLElement;
      expect(faixa.textContent).toContain(
        'Fatura em atraso. Em 2 dias a conta vira somente leitura.',
      );
      expect(faixa.getAttribute('role')).toBe('status');
      expect(faixa.querySelector('a.pagar')?.getAttribute('href')).toBe(
        'https://pagamento.exemplo/f',
      );
    });

    it('analista vê o texto de administrador e não vê Pagar', () => {
      const painel = montar({
        ...base,
        acesso: {
          situacao: 'SOMENTE_LEITURA',
          diasDeAtraso: 2,
          urlPagamento: 'https://pagamento.exemplo/f',
        },
      }).nativeElement as HTMLElement;

      const faixa = painel.querySelector('.faixa-acesso') as HTMLElement;
      expect(faixa.textContent).toContain('Fale com o administrador da conta.');
      expect(faixa.getAttribute('role')).toBe('alert');
      expect(faixa.querySelector('a.pagar')).toBeNull();
    });

    it('conta liberada não mostra faixa', () => {
      const painel = montar({
        ...base,
        acesso: { situacao: 'LIBERADO', diasDeAtraso: 0, urlPagamento: null },
      }).nativeElement as HTMLElement;

      expect(painel.querySelector('.faixa-acesso')).toBeNull();
    });
  });

  it('sair chama o servidor, limpa a sessão e vai ao login', async () => {
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      painel.querySelector('#menu-conta .separada') as HTMLButtonElement
    ).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sair).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(SessaoStore).autenticado()).toBe(false);
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });

  it('menu da conta lista Configurações, Empresas e modelos, Sair e Sair de todos', () => {
    const fixture = montar({ ...base, papel: 'ADMIN' });
    const painel = fixture.nativeElement as HTMLElement;
    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();

    const itens = [
      ...painel.querySelectorAll('#menu-conta [role="menuitem"]'),
    ].map((i) => i.textContent?.trim());
    expect(itens).toEqual([
      'Admissões',
      'Lembretes',
      'Usuários',
      'Configurações',
      'Empresas e modelos',
      'Sair',
      'Sair de todos os dispositivos',
    ]);
    expect(painel.querySelector('#menu-conta')?.textContent).not.toMatch(
      /Área do candidato|Sem acesso|Login/,
    );
  });

  it('Usuários aparece no menu da conta só para administrador', () => {
    const fixture = montar({ ...base, papel: 'ANALISTA' });
    const painel = fixture.nativeElement as HTMLElement;
    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(painel.querySelector('#menu-conta')?.textContent).not.toContain(
      'Usuários',
    );
  });

  it('abre o menu da conta com nome, e-mail e as saídas', () => {
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;
    const botao = painel.querySelector('.perfil') as HTMLButtonElement;

    botao.click();
    fixture.detectChanges();
    const menu = painel.querySelector('#menu-conta') as HTMLElement;
    expect(botao.getAttribute('aria-expanded')).toBe('true');
    expect(menu.textContent).toContain('ana@escritorio.com');
    expect(menu.textContent).toContain('Sair de todos os dispositivos');
    expect(menu.textContent).not.toContain('Empresas e modelos');
  });

  it('Empresas e modelos aparece só para administrador', () => {
    const fixture = montar({ ...base, papel: 'ADMIN' });
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(painel.querySelector('#menu-conta')?.textContent).toContain(
      'Empresas e modelos',
    );
  });

  it('Sair de todos os dispositivos chama o servidor e vai ao login', async () => {
    sairDeTodos.mockResolvedValue(undefined);
    const fixture = montar(base);
    const painel = fixture.nativeElement as HTMLElement;

    (painel.querySelector('.perfil') as HTMLButtonElement).click();
    fixture.detectChanges();
    const itens = [...painel.querySelectorAll('#menu-conta [role="menuitem"]')];
    (
      itens.find((i) =>
        i.textContent?.includes('todos os dispositivos'),
      ) as HTMLButtonElement
    ).click();
    await new Promise((resolver) => setTimeout(resolver, 0));

    expect(sairDeTodos).toHaveBeenCalledTimes(1);
    expect(sair).not.toHaveBeenCalled();
    expect(irPara).toHaveBeenCalledWith(['/login']);
  });

  const montarComAviso = (aviso: string | null) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RepositorioSessao, useValue: { sair, sairDeTodos } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap(aviso ? { aviso } : {})),
            snapshot: {
              queryParamMap: convertToParamMap(aviso ? { aviso } : {}),
            },
          },
        },
      ],
    });
    TestBed.inject(SessaoStore).definir(base);
    const fixture = TestBed.createComponent(Moldura);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra o aviso de acesso quando a guarda devolve com aviso=acesso', () => {
    const painel = montarComAviso('acesso');

    expect(painel.querySelector('.aviso-acesso')?.textContent).toContain(
      'Este módulo não está liberado para você. Fale com o administrador.',
    );
  });

  it('sem o parâmetro, não mostra aviso', () => {
    const painel = montarComAviso(null);

    expect(painel.querySelector('.aviso-acesso')).toBeNull();
  });

  describe('aviso de dias do teste', () => {
    const comAgora = (agora: string, testeAte: string | null) => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(agora));
      try {
        return montar({ ...base, testeAte }).nativeElement as HTMLElement;
      } finally {
        vi.useRealTimers();
      }
    };

    it('conta sem testeAte nunca vê o aviso', () => {
      const painel = montar({ ...base, testeAte: null })
        .nativeElement as HTMLElement;
      expect(painel.querySelector('.aviso-teste')).toBeNull();
    });

    it('mostra os dias restantes com 3 ou mais dias sem destaque de atenção', () => {
      const painel = comAgora(
        '2026-12-19T12:00:00-03:00',
        '2026-12-24T12:00:00-03:00',
      );
      const aviso = painel.querySelector('.aviso-teste');
      expect(aviso?.textContent?.trim()).toBe(
        'Faltam 5 dias do seu teste grátis.',
      );
      expect(aviso?.classList.contains('perto')).toBe(false);
    });

    it('nos últimos 3 dias ganha destaque', () => {
      const painel = comAgora(
        '2026-12-19T12:00:00-03:00',
        '2026-12-22T12:00:00-03:00',
      );
      const aviso = painel.querySelector('.aviso-teste');
      expect(aviso?.textContent?.trim()).toBe(
        'Faltam 3 dias do seu teste grátis.',
      );
      expect(aviso?.classList.contains('perto')).toBe(true);
    });

    it('com 1 dia usa o singular', () => {
      const painel = comAgora(
        '2026-12-19T12:00:00-03:00',
        '2026-12-20T12:00:00-03:00',
      );
      const aviso = painel.querySelector('.aviso-teste');
      expect(aviso?.textContent?.trim()).toBe(
        'Falta 1 dia do seu teste grátis.',
      );
      expect(aviso?.classList.contains('perto')).toBe(true);
    });

    it('teste vencido não mostra aviso (o servidor já bloqueia)', () => {
      const painel = comAgora(
        '2026-12-19T12:00:00-03:00',
        '2026-12-18T12:00:00-03:00',
      );
      expect(painel.querySelector('.aviso-teste')).toBeNull();
    });
  });
});
