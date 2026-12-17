import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { MetadataScanner } from '@nestjs/core/metadata-scanner';
import { PUBLICA } from './jwt-auth.guard';
import { CHAVE_PAPEIS, CHAVE_QUALQUER_AUTENTICADO } from './papeis';

// Inventario: toda rota de todo controller precisa de anotacao explicita
// (@Publica, @QualquerAutenticado ou @Papeis), na classe ou no metodo. Sem anotacao o guard nega.
const SRC = join(__dirname, '..');
type Alvos = Parameters<Reflector['getAllAndOverride']>[1];

function arquivosController(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosController(caminho);
    return nome.endsWith('.controller.ts') ? [caminho] : [];
  });
}

function controllers(): Type<unknown>[] {
  const classes: Type<unknown>[] = [];
  for (const arquivo of arquivosController(SRC)) {
    // require: import() dinamico exige --experimental-vm-modules neste jest.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const modulo = require(arquivo) as Record<string, unknown>;
    for (const valor of Object.values(modulo)) {
      if (
        typeof valor === 'function' &&
        Reflect.hasMetadata(PATH_METADATA, valor)
      ) {
        classes.push(valor as Type<unknown>);
      }
    }
  }
  return classes;
}

function rotasSemAnotacao(classes: Type<unknown>[]): string[] {
  const reflector = new Reflector();
  const scanner = new MetadataScanner();
  const semAnotacao: string[] = [];
  for (const classe of classes) {
    const prototipo = classe.prototype as Record<string, unknown>;
    for (const metodo of scanner.getAllMethodNames(prototipo)) {
      const handler = prototipo[metodo];
      if (!Reflect.hasMetadata(METHOD_METADATA, handler as object)) continue;
      const alvos = [handler, classe] as Alvos;
      const anotada = [PUBLICA, CHAVE_QUALQUER_AUTENTICADO, CHAVE_PAPEIS].some(
        (chave) => reflector.getAllAndOverride(chave, alvos) !== undefined,
      );
      if (!anotada) semAnotacao.push(`${classe.name}.${metodo}`);
    }
  }
  return semAnotacao;
}

describe('inventario de papeis (padrao negar)', () => {
  it('descobre os controllers do app', () => {
    expect(controllers().length).toBeGreaterThanOrEqual(30);
  });

  it('nenhuma rota fica sem @Publica, @QualquerAutenticado ou @Papeis', () => {
    expect(rotasSemAnotacao(controllers())).toEqual([]);
  });
});
