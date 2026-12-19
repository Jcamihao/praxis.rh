import { TestBed } from '@angular/core/testing';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RepositorioInicio } from '../aplicacao/repositorio-inicio';
import { RepositorioInicioHttp } from './repositorio-inicio.http';

describe('RepositorioInicioHttp', () => {
  let repositorio: RepositorioInicio;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RepositorioInicio, useClass: RepositorioInicioHttp },
      ],
    });
    repositorio = TestBed.inject(RepositorioInicio);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('faz GET /inicio e devolve o corpo como está', async () => {
    const corpo = {
      data: '2026-12-05',
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      pedidos: null,
      chegadas: [],
      pedidosPendentes: [],
      pendenciasPonto: [],
      lembretes: { atrasados: 0, hoje: 1, proximos7Dias: 2 },
    };
    const pendente = repositorio.obter();
    const req = http.expectOne('/inicio');
    expect(req.request.method).toBe('GET');
    req.flush(corpo);
    expect(await pendente).toEqual(corpo);
  });

  it('lê folha, obrigações e custo no formato do backend', async () => {
    const corpo = {
      data: '2026-12-11',
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      pedidos: null,
      chegadas: [],
      pedidosPendentes: [],
      pendenciasPonto: [],
      lembretes: { atrasados: 0, hoje: 0, proximos7Dias: 0 },
      folha: {
        empresas: [
          {
            empresaClienteId: 'e1',
            nome: 'Padaria Trigo Bom Ltda.',
            ano: 2026,
            mes: 11,
            estado: 'CONSOLIDADA',
            prazo: '2026-12-07',
            atrasada: true,
          },
          {
            empresaClienteId: 'e2',
            nome: 'Studio Forma Arquitetura Ltda.',
            ano: 2026,
            mes: 11,
            estado: 'SEM_COMPETENCIA',
            prazo: '2026-12-07',
            atrasada: false,
          },
        ],
        truncado: false,
      },
      obrigacoes: [
        {
          codigo: 'DCTFWEB',
          rotulo: 'Entrega da DCTFWeb',
          venceEm: '2026-12-15',
        },
      ],
      custo: {
        competencia: { ano: 2026, mes: 11 },
        empresasNaCompetencia: 5,
        empresasComFolha: 3,
        heCentavos: 481237,
        absenteismoBps: 235,
        rotatividade12mBps: null,
      },
    };
    const pendente = repositorio.obter();
    http.expectOne('/inicio').flush(corpo);
    expect(await pendente).toEqual(corpo);
  });

  it('aceita os três campos novos nulos (módulos desligados)', async () => {
    const corpo = {
      data: '2026-12-11',
      naEmpresa: null,
      atrasos: null,
      ausentes: null,
      pedidos: null,
      chegadas: [],
      pedidosPendentes: [],
      pendenciasPonto: [],
      lembretes: { atrasados: 0, hoje: 0, proximos7Dias: 0 },
      folha: null,
      obrigacoes: null,
      custo: null,
    };
    const pendente = repositorio.obter();
    http.expectOne('/inicio').flush(corpo);
    const dados = await pendente;
    expect(dados.folha).toBeNull();
    expect(dados.obrigacoes).toBeNull();
    expect(dados.custo).toBeNull();
  });
});
