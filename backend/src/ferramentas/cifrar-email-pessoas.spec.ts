import type { CriptografiaService } from '../criptografia/criptografia.service';
import {
  cifrarEmailsDoEscritorio,
  formatarSaida,
  houveFalha,
  LOTE,
  lerArgumentos,
  somarResumos,
  type PessoaComEmail,
  type RepositorioEmails,
} from './cifrar-email-pessoas';
import { ErroDeUso } from './criar-escritorio';

const ESCRITORIO = '11111111-1111-4111-8111-111111111111';
const CRIPTO = {
  cifrar: (_e: string, texto: string) =>
    `v1.k1.${Buffer.from(texto).toString('base64url')}`,
} as unknown as CriptografiaService;

// Repositorio falso: guarda a tabela em memoria e respeita o cursor e a comparacao do UPDATE.
function falso(
  linhas: PessoaComEmail[],
  opcoes: { falhaEm?: string; mudaAntes?: string } = {},
) {
  const tabela = new Map(linhas.map((l) => [l.id, l.email]));
  const repositorio: RepositorioEmails = {
    lerLote: (cursor) =>
      Promise.resolve(
        [...tabela.entries()]
          .filter(
            ([id, email]) =>
              email.includes('@') && (cursor === null || id > cursor),
          )
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .slice(0, LOTE)
          .map(([id, email]) => ({ id, email })),
      ),
    trocarEmail: (id, antigo, novo) => {
      if (id === opcoes.falhaEm) return Promise.reject(new Error('banco caiu'));
      if (id === opcoes.mudaAntes) tabela.set(id, 'outro@x.test');
      if (tabela.get(id) !== antigo) return Promise.resolve(0);
      tabela.set(id, novo);
      return Promise.resolve(1);
    },
  };
  return { repositorio, tabela };
}

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('cifrarEmailsDoEscritorio: nenhum e-mail na saida', () => {
  const canais = ['log', 'info', 'warn', 'error', 'debug'] as const;

  it('nem no caminho feliz nem no de falha o e-mail vai para o console', async () => {
    const espioes = canais.map((c) =>
      jest.spyOn(console, c).mockImplementation(() => undefined),
    );
    try {
      const { repositorio } = falso(
        [
          { id: id(1), email: 'segredo.um@x.test' },
          { id: id(2), email: 'segredo.dois@x.test' },
        ],
        { falhaEm: id(2) },
      );
      await cifrarEmailsDoEscritorio(repositorio, CRIPTO, ESCRITORIO, false);
      await cifrarEmailsDoEscritorio(repositorio, CRIPTO, ESCRITORIO, true);
      const impresso = JSON.stringify(espioes.flatMap((e) => e.mock.calls));
      expect(impresso).not.toContain('segredo');
      expect(impresso).not.toContain('@');
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });
});

describe('cifrarEmailsDoEscritorio', () => {
  it('cifra todos os e-mails em claro e a segunda rodada nao grava nada', async () => {
    const { repositorio, tabela } = falso([
      { id: id(1), email: 'a@x.test' },
      { id: id(2), email: 'b@x.test' },
    ]);
    const primeira = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      false,
    );
    expect(primeira).toEqual({
      lidas: 2,
      cifradas: 2,
      jaCifradas: 0,
      falhas: 0,
    });
    expect([...tabela.values()].every((v) => !v.includes('@'))).toBe(true);
    const segunda = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      false,
    );
    expect(segunda).toEqual({
      lidas: 0,
      cifradas: 0,
      jaCifradas: 0,
      falhas: 0,
    });
  });

  it('dry-run conta e nao grava', async () => {
    const { repositorio, tabela } = falso([{ id: id(1), email: 'a@x.test' }]);
    const resumo = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      true,
    );
    expect(resumo).toEqual({ lidas: 1, cifradas: 0, jaCifradas: 0, falhas: 0 });
    expect(tabela.get(id(1))).toBe('a@x.test');
  });

  it('gravacao concorrente troca o valor: compara-e-troca conta como ja cifrada e nao sobrescreve', async () => {
    const { repositorio, tabela } = falso([{ id: id(1), email: 'a@x.test' }], {
      mudaAntes: id(1),
    });
    const resumo = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      false,
    );
    expect(resumo).toEqual({ lidas: 1, cifradas: 0, jaCifradas: 1, falhas: 0 });
    expect(tabela.get(id(1))).toBe('outro@x.test');
  });

  it('falha em uma pessoa nao para as outras e so conta', async () => {
    const { repositorio } = falso(
      [
        { id: id(1), email: 'a@x.test' },
        { id: id(2), email: 'b@x.test' },
      ],
      { falhaEm: id(1) },
    );
    const resumo = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      false,
    );
    expect(resumo).toEqual({ lidas: 2, cifradas: 1, jaCifradas: 0, falhas: 1 });
  });

  it('percorre mais de um lote pelo cursor', async () => {
    const linhas = Array.from({ length: LOTE + 5 }, (_, i) => ({
      id: id(i + 1),
      email: `p${i}@x.test`,
    }));
    const { repositorio, tabela } = falso(linhas);
    const resumo = await cifrarEmailsDoEscritorio(
      repositorio,
      CRIPTO,
      ESCRITORIO,
      false,
    );
    expect(resumo.cifradas).toBe(LOTE + 5);
    expect([...tabela.values()].some((v) => v.includes('@'))).toBe(false);
  });
});

describe('lerArgumentos e saida', () => {
  const UUID = '11111111-1111-4111-8111-111111111111';
  const OUTRO = '22222222-2222-4222-8222-222222222222';

  it('aceita um --escritorio e --dry-run opcional', () => {
    expect(lerArgumentos(['--escritorio', UUID])).toEqual({
      escritorioIds: [UUID],
      dryRun: false,
    });
    expect(lerArgumentos(['--dry-run', '--escritorio', UUID])).toEqual({
      escritorioIds: [UUID],
      dryRun: true,
    });
  });

  it('aceita --escritorio repetido', () => {
    expect(
      lerArgumentos(['--escritorio', UUID, '--escritorio', OUTRO])
        .escritorioIds,
    ).toEqual([UUID, OUTRO]);
  });

  it('sem nenhum --escritorio: erro de uso que explica como pegar os ids', () => {
    let mensagem = '';
    try {
      lerArgumentos(['--dry-run']);
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroDeUso);
      mensagem = (erro as Error).message;
    }
    expect(mensagem).toContain('--escritorio');
    expect(mensagem).toContain('select id from');
    expect(mensagem).toContain('superusuario');
  });

  it('uuid ruim: erro sem ecoar o valor', () => {
    let mensagem = '';
    try {
      lerArgumentos(['--escritorio', 'segredo-123']);
    } catch (erro) {
      mensagem = (erro as Error).message;
    }
    expect(mensagem).toBe('escritorio invalido: use o uuid do escritorio');
    expect(mensagem).not.toContain('segredo');
  });

  it('saida so tem contagens; falha vira codigo 1', () => {
    const resumo = { lidas: 3, cifradas: 2, jaCifradas: 0, falhas: 1 };
    expect(formatarSaida(resumo, false)).toBe(
      'lidas=3 cifradas=2 ja_cifradas=0 falhas=1',
    );
    expect(formatarSaida(resumo, true)).toMatch(/^dry-run /);
    expect(houveFalha(resumo)).toBe(true);
    expect(houveFalha({ ...resumo, falhas: 0 })).toBe(false);
  });

  it('somarResumos totaliza escritorios', () => {
    expect(
      somarResumos(
        { lidas: 1, cifradas: 1, jaCifradas: 0, falhas: 0 },
        { lidas: 2, cifradas: 0, jaCifradas: 1, falhas: 1 },
      ),
    ).toEqual({ lidas: 3, cifradas: 1, jaCifradas: 1, falhas: 1 });
  });
});
