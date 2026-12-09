import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pdfHolerite } from './holerite-pdf';
import {
  holeriteBase,
  holeriteComVerbas,
  verbasAlternadas,
} from './holerite-fixtura-teste';

const MODULO = resolve(__dirname, 'holerite-pdf.ts');
const SCRIPT = `const { pdfHolerite } = require(process.env.HOLERITE_MODULO);
const h = JSON.parse(process.env.HOLERITE_JSON);
process.stdout.write(require('node:crypto').createHash('sha256').update(pdfHolerite(h)).digest('hex'));`;

function hashEmOutroProcesso(json: unknown): string {
  return execFileSync(
    process.execPath,
    ['-r', 'ts-node/register/transpile-only', '-e', SCRIPT],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        HOLERITE_MODULO: MODULO,
        HOLERITE_JSON: JSON.stringify(json),
      },
    },
  );
}

describe('pdfHolerite em processos diferentes', () => {
  it('gera o mesmo SHA-256 em dois processos e no processo de teste', () => {
    const h = holeriteComVerbas(verbasAlternadas(40));
    const primeiro = hashEmOutroProcesso(h);
    const segundo = hashEmOutroProcesso(h);
    const local = createHash('sha256').update(pdfHolerite(h)).digest('hex');
    expect(primeiro).toMatch(/^[0-9a-f]{64}$/);
    expect(primeiro).toBe(segundo);
    expect(primeiro).toBe(local);
  }, 120000);

  it('holerite base tambem e identico entre processos', () => {
    const local = createHash('sha256')
      .update(pdfHolerite(holeriteBase()))
      .digest('hex');
    expect(hashEmOutroProcesso(holeriteBase())).toBe(local);
  }, 120000);
});
