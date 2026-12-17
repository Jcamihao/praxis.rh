/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  AbrirCompetenciaUseCase,
  ListarCompetenciasUseCase,
} from '../../aplicacao/folha.use-cases';
import type { Competencia } from '../../dominio/folha';
import {
  TelaFolhaCompetenciasService,
  type LinhaMesFolha,
} from './tela-folha-competencias.service';

const competencia = (
  mes: number,
  estado: Competencia['estado'],
): Competencia => ({
  id: `c${mes}`,
  empresaClienteId: 'e1',
  ano: new Date().getFullYear(),
  mes,
  estado,
  consolidadaEm: null,
  fechadaEm: null,
  motivoReabertura: null,
});

describe('TelaFolhaCompetenciasService', () => {
  let servico: TelaFolhaCompetenciasService;
  let listar: ReturnType<typeof vi.fn>;
  let abrir: ReturnType<typeof vi.fn>;
  let navegar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    listar = vi.fn(async () => [
      competencia(1, 'FECHADA'),
      competencia(2, 'CALCULADA'),
    ]);
    abrir = vi.fn(async (_e: string, _a: number, mes: number) =>
      competencia(mes, 'ABERTA'),
    );
    navegar = vi.fn(async () => true);
    TestBed.configureTestingModule({
      providers: [
        TelaFolhaCompetenciasService,
        {
          provide: ListarTodasEmpresasUseCase,
          useValue: {
            executar: async () => [
              { id: 'e1', nome: 'Padaria', cnpj: '', criadoEm: '' },
              { id: 'e2', nome: 'Acme', cnpj: '', criadoEm: '' },
            ],
          },
        },
        { provide: ListarCompetenciasUseCase, useValue: { executar: listar } },
        { provide: AbrirCompetenciaUseCase, useValue: { executar: abrir } },
        { provide: Router, useValue: { navigate: navegar } },
      ],
    });
    servico = TestBed.inject(TelaFolhaCompetenciasService);
  });

  afterEach(() => vi.clearAllMocks());

  it('carrega a primeira empresa e os meses do ano', async () => {
    await servico.iniciar();
    expect(servico.empresaId()).toBe('e1');
    expect(servico.meses()).toHaveLength(12);
    expect(servico.fechadas()).toBe(1);
    expect(servico.calculadas()).toBe(1);
  });

  it('abre com a empresa da consulta (link "Folha por empresa")', async () => {
    await servico.iniciar('e2');
    expect(servico.empresaId()).toBe('e2');
  });

  it('empresa da consulta inexistente cai na primeira', async () => {
    await servico.iniciar('zz');
    expect(servico.empresaId()).toBe('e1');
  });

  it('mês sem competência cria a competência e recarrega a lista', async () => {
    await servico.iniciar();
    const linha = servico.meses().find((m) => m.mes === 3) as LinhaMesFolha;
    await servico.acionar(linha);
    expect(abrir).toHaveBeenCalledWith('e1', new Date().getFullYear(), 3);
    expect(listar).toHaveBeenCalledTimes(2);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('modal: mês já existente mostra o erro e não chama o backend', async () => {
    await servico.iniciar();
    servico.abrirModal();
    await servico.criarCompetencia(2);
    expect(servico.erroModal()).toBe('Essa competência já existe.');
    expect(abrir).not.toHaveBeenCalled();
    expect(servico.modalAberto()).toBe(true);
  });

  it('modal: mês novo cria, fecha o modal e avisa', async () => {
    await servico.iniciar();
    servico.abrirModal();
    await servico.criarCompetencia(3);
    expect(abrir).toHaveBeenCalledWith('e1', new Date().getFullYear(), 3);
    expect(servico.modalAberto()).toBe(false);
    expect(servico.aviso()).toBe('Competência de março criada.');
  });

  it('modal: sugere o primeiro mês sem competência', async () => {
    await servico.iniciar();
    expect(servico.mesSugerido()).toBe(3);
  });

  it('mês com competência abre a tela dela com empresa e ano na query', async () => {
    await servico.iniciar();
    const linha = servico.meses().find((m) => m.mes === 2) as LinhaMesFolha;
    await servico.acionar(linha);
    expect(abrir).not.toHaveBeenCalled();
    expect(navegar).toHaveBeenCalledWith(['/folha/competencias', 'c2'], {
      queryParams: {
        empresaClienteId: 'e1',
        ano: String(new Date().getFullYear()),
      },
    });
  });
});
