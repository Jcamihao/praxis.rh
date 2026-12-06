// Testes do scan de segredos. Rodar: npm run test:scan
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { varrer } from './scan-segredos.mjs';

// 64 caracteres hexadecimais: formato de chave mestra. Fake, so para o teste.
const HEX64 = 'a1'.repeat(32);

test('.env.example real (so nomes, valores vazios) passa no scan', () => {
  const conteudo = readFileSync(
    new URL('../.env.example', import.meta.url),
    'utf8',
  );
  const achados = varrer([{ arquivo: 'backend/.env.example', conteudo }]);
  assert.deepEqual(achados, []);
});

test('.env.example com PRAXIS_RH_MASTER_KEY + 64 hex e achado', () => {
  const conteudo = 'PRAXIS_RH_MASTER_KEY=' + HEX64 + '\n';
  const achados = varrer([{ arquivo: 'backend/.env.example', conteudo }]);
  assert.ok(achados.length > 0, 'chave real colada no exemplo tem de ser pega');
  assert.ok(achados[0].startsWith('backend/.env.example:1:'));
});

test('.env.example com PRAXIS_RH_JWT_SECRET de 40 caracteres e achado', () => {
  const conteudo = 'PRAXIS_RH_JWT_SECRET=' + 'x'.repeat(40) + '\n';
  const achados = varrer([{ arquivo: 'backend/.env.example', conteudo }]);
  assert.ok(achados.length > 0);
});

test('achado nao imprime o valor, so arquivo:linha:tipo', () => {
  const conteudo = 'PRAXIS_RH_MASTER_KEY=' + HEX64 + '\n';
  const achados = varrer([{ arquivo: 'backend/.env.example', conteudo }]);
  for (const a of achados) assert.ok(!a.includes(HEX64));
});
