import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Migration roda como dono do banco, sem escritorio no contexto. Em tabela com FORCE ROW LEVEL
// SECURITY um UPDATE ou DELETE de dados nao enxerga linha nenhuma (zero linhas, sem erro) e uma
// CHECK ou FK adicionada depois falha na producao quando ja ha dado (deploy da v0.6.0). Toda
// migration que mexe em dado de tabela com FORCE precisa soltar a trava (NO FORCE) antes e
// refazer (FORCE) depois, na mesma transacao.
const PASTA = join(__dirname, '..', '..', 'prisma', 'migrations');

function migrations(): { nome: string; sql: string }[] {
  return readdirSync(PASTA, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({
      nome: d.name,
      sql: readFileSync(join(PASTA, d.name, 'migration.sql'), 'utf8'),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

function tabelasComForce(todas: { sql: string }[]): Set<string> {
  const tabelas = new Set<string>();
  for (const { sql } of todas) {
    for (const m of sql.matchAll(
      /ALTER TABLE "(\w+)" FORCE ROW LEVEL SECURITY/g,
    )) {
      tabelas.add(m[1]);
    }
  }
  return tabelas;
}

describe('migrations que alteram dado de tabela com FORCE ROW LEVEL SECURITY', () => {
  const todas = migrations();
  const comForce = tabelasComForce(todas);

  it('o inventario encontra as migrations e as tabelas com FORCE', () => {
    expect(todas.length).toBeGreaterThan(50);
    expect(comForce.has('Checklist')).toBe(true);
    expect(comForce.has('Usuario')).toBe(true);
  });

  it('soltam a trava antes do UPDATE ou DELETE e refazem depois', () => {
    const problemas: string[] = [];
    for (const { nome, sql } of todas) {
      const linhas = sql.split('\n');
      for (const [i, linha] of linhas.entries()) {
        const m = /^(?:UPDATE|DELETE FROM) "(\w+)"/.exec(linha);
        if (!m || !comForce.has(m[1])) continue;
        const tabela = m[1];
        const soltou = linhas
          .slice(0, i)
          .some((l) =>
            l.includes(`ALTER TABLE "${tabela}" NO FORCE ROW LEVEL SECURITY`),
          );
        const refez = linhas
          .slice(i + 1)
          .some((l) =>
            l.includes(`ALTER TABLE "${tabela}" FORCE ROW LEVEL SECURITY`),
          );
        if (!soltou || !refez) problemas.push(`${nome}: ${linha.slice(0, 80)}`);
      }
    }
    expect(problemas).toEqual([]);
  });
});
