import { describe, expect, it } from 'vitest';
import {
  modulosContratados,
  modulosParaCriar,
  montarAlteracao,
  podeDesativar,
  podeEditarModulos,
  podeReenviarConvite,
  rotuloModulos,
  validarNovoUsuario,
  type Usuario,
} from './usuario';

const usuario = (extra: Partial<Usuario>): Usuario => ({
  id: 'u1',
  nome: 'Ana',
  email: 'ana@empresa.com',
  papel: 'ANALISTA',
  estado: 'ATIVO',
  criadoEm: '2026-12-01T10:00:00.000Z',
  conviteExpiraEm: null,
  modulos: null,
  ...extra,
});

describe('regras de usuários', () => {
  it('não desativa o próprio usuário nem quem já está desativado', () => {
    expect(podeDesativar(usuario({ id: 'eu' }), 'eu')).toBe(false);
    expect(podeDesativar(usuario({ estado: 'DESATIVADO' }), 'outro')).toBe(
      false,
    );
    expect(podeDesativar(usuario({ estado: 'PENDENTE' }), 'outro')).toBe(true);
  });

  it('reenviar convite vale só para pendente', () => {
    expect(podeReenviarConvite(usuario({ estado: 'PENDENTE' }))).toBe(true);
    expect(podeReenviarConvite(usuario({ estado: 'ATIVO' }))).toBe(false);
  });

  it('ninguém edita os próprios módulos', () => {
    expect(podeEditarModulos(usuario({ id: 'eu' }), 'eu')).toBe(false);
    expect(podeEditarModulos(usuario({ id: 'outro' }), 'eu')).toBe(true);
  });

  it('rótulo de módulos: nulo ou vazio é Todos, senão a lista', () => {
    expect(rotuloModulos(null)).toBe('Todos');
    expect(rotuloModulos([])).toBe('Todos');
    expect(rotuloModulos(['PESSOAS', 'DP'])).toBe('Pessoas, DP');
  });

  it('só os módulos contratados entram, na ordem do catálogo', () => {
    expect(modulosContratados(['FOLHA', 'PESSOAS'])).toEqual([
      'PESSOAS',
      'FOLHA',
    ]);
  });

  it('criar: nenhum módulo ou ADMIN não manda módulos', () => {
    expect(modulosParaCriar('ANALISTA', [])).toBeUndefined();
    expect(modulosParaCriar('ADMIN', ['PONTO'])).toBeUndefined();
    expect(modulosParaCriar('ANALISTA', ['PONTO'])).toEqual(['PONTO']);
  });

  it('alteração manda só o que mudou', () => {
    const atual = usuario({ modulos: ['PONTO'] });
    expect(
      montarAlteracao(atual, { papel: 'ANALISTA', modulos: ['PONTO'] }, true),
    ).toEqual({});
    expect(
      montarAlteracao(atual, { papel: 'ADMIN', modulos: [] }, true),
    ).toEqual({ papel: 'ADMIN' });
    expect(
      montarAlteracao(atual, { papel: 'ANALISTA', modulos: ['FOLHA'] }, true),
    ).toEqual({
      modulos: ['FOLHA'],
    });
  });

  it('módulos não entram quando o campo não é editável', () => {
    const atual = usuario({ modulos: null });
    expect(
      montarAlteracao(atual, { papel: 'ANALISTA', modulos: ['DP'] }, false),
    ).toEqual({});
  });

  it('nulo e vazio contam como sem restrição na comparação', () => {
    const atual = usuario({ modulos: null });
    expect(
      montarAlteracao(atual, { papel: 'ANALISTA', modulos: [] }, true),
    ).toEqual({});
  });

  it('valida nome e e-mail do novo usuário', () => {
    expect(validarNovoUsuario('  ', 'a@b.com')).toEqual({
      nome: 'Informe o nome.',
    });
    expect(validarNovoUsuario('Ana', 'sem-arroba')).toEqual({
      email: 'E-mail inválido.',
    });
    expect(validarNovoUsuario('Ana', '')).toEqual({
      email: 'Informe o e-mail.',
    });
    expect(validarNovoUsuario('Ana', 'ana@empresa.com')).toEqual({});
  });
  it('recusa nome e e-mail acima do limite', () => {
    expect(validarNovoUsuario('a'.repeat(121), 'a@b.com')).toEqual({
      nome: 'Use até 120 caracteres.',
    });
    expect(validarNovoUsuario('a'.repeat(120), 'a@b.com')).toEqual({});
    expect(validarNovoUsuario('Ana', `${'a'.repeat(250)}@b.com`)).toEqual({
      email: 'E-mail inválido.',
    });
  });
});
