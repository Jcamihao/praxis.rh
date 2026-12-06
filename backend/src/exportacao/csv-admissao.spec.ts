import { gerarCsvAdmissao, LinhaExportacao } from './csv-admissao';

const BOM = String.fromCharCode(0xfeff);
const CABECALHO =
  'empresa,nome,cpf,rg,nascimento,endereco,telefone,cargo,dataInicio';
const PREFIXO = 'Praxis Ltda,Maria Silva,52998224725,12.345.678-9,1990-04-12,';
const SUFIXO = ',11999990000,Analista,2027-01-04';

function linhaBase(
  sobrescritos: Partial<LinhaExportacao> = {},
): LinhaExportacao {
  return {
    empresa: 'Praxis Ltda',
    nome: 'Maria Silva',
    cpf: '52998224725',
    rg: '12.345.678-9',
    nascimento: '1990-04-12',
    endereco: 'Rua A, 10',
    telefone: '11999990000',
    cargo: 'Analista',
    dataInicio: '2027-01-04',
    ...sobrescritos,
  };
}

function registros(csv: string): string[] {
  return csv.slice(BOM.length).split('\r\n');
}

function enderecoNaLinha(endereco: string): string {
  return registros(gerarCsvAdmissao(linhaBase({ endereco: endereco })))[1];
}

describe('gerarCsvAdmissao: estrutura', () => {
  it('começa com BOM UTF-8', () => {
    expect(gerarCsvAdmissao(linhaBase()).startsWith(BOM)).toBe(true);
  });

  it('primeira linha é o cabeçalho fixo', () => {
    expect(registros(gerarCsvAdmissao(linhaBase()))[0]).toBe(CABECALHO);
  });

  it('gera saída exata com CRLF e termina com CRLF', () => {
    expect(gerarCsvAdmissao(linhaBase())).toBe(
      BOM +
        CABECALHO +
        '\r\n' +
        'Praxis Ltda,Maria Silva,52998224725,12.345.678-9,1990-04-12,"Rua A, 10",11999990000,Analista,2027-01-04\r\n',
    );
  });

  it('não usa LF solto como fim de linha', () => {
    const csv = gerarCsvAdmissao(linhaBase());
    expect(csv.split('\r\n').some((parte) => parte.includes('\n'))).toBe(false);
  });

  it('campo vazio fica vazio, sem aspas', () => {
    expect(registros(gerarCsvAdmissao(linhaBase({ rg: '' })))[1]).toBe(
      'Praxis Ltda,Maria Silva,52998224725,,1990-04-12,"Rua A, 10",11999990000,Analista,2027-01-04',
    );
  });

  it('preserva acentos', () => {
    expect(enderecoNaLinha('José Ação')).toBe(PREFIXO + 'José Ação' + SUFIXO);
  });
});

describe('gerarCsvAdmissao: escape RFC 4180', () => {
  it('vírgula obriga aspas', () => {
    expect(enderecoNaLinha('Rua A, 10')).toBe(PREFIXO + '"Rua A, 10"' + SUFIXO);
  });

  it('aspas são duplicadas e o campo vai entre aspas', () => {
    expect(enderecoNaLinha('Casa "azul"')).toBe(
      PREFIXO + '"Casa ""azul"""' + SUFIXO,
    );
  });

  it('LF dentro do campo vai entre aspas', () => {
    expect(enderecoNaLinha('Linha1\nLinha2')).toBe(
      PREFIXO + '"Linha1\nLinha2"' + SUFIXO,
    );
  });

  it('CRLF dentro do campo vai entre aspas e não quebra a linha lógica', () => {
    const csv = gerarCsvAdmissao(linhaBase({ endereco: 'Rua\r\nBloco 2' }));
    expect(csv).toBe(
      BOM + CABECALHO + '\r\n' + PREFIXO + '"Rua\r\nBloco 2"' + SUFIXO + '\r\n',
    );
  });
});

describe('gerarCsvAdmissao: proteção contra fórmula', () => {
  it('"=" no início ganha apóstrofo', () => {
    expect(enderecoNaLinha('=1+1')).toBe(PREFIXO + "'=1+1" + SUFIXO);
  });

  it('"+" no início ganha apóstrofo', () => {
    expect(enderecoNaLinha('+55 11')).toBe(PREFIXO + "'+55 11" + SUFIXO);
  });

  it('"@" no início ganha apóstrofo', () => {
    expect(enderecoNaLinha('@x')).toBe(PREFIXO + "'@x" + SUFIXO);
  });

  it('tab no início ganha apóstrofo', () => {
    expect(enderecoNaLinha('\tcmd')).toBe(PREFIXO + "'\tcmd" + SUFIXO);
  });

  it('CR no início ganha apóstrofo e vai entre aspas', () => {
    expect(enderecoNaLinha('\rX')).toBe(PREFIXO + '"\'\rX"' + SUFIXO);
  });

  it('"-" no início ganha apóstrofo (telefone "-5")', () => {
    const linha = registros(gerarCsvAdmissao(linhaBase({ telefone: '-5' })))[1];
    expect(linha).toBe(
      'Praxis Ltda,Maria Silva,52998224725,12.345.678-9,1990-04-12,"Rua A, 10",\'-5,Analista,2027-01-04',
    );
  });

  it('"=" com aspas: apóstrofo primeiro, depois escape', () => {
    expect(enderecoNaLinha('="x"')).toBe(PREFIXO + '"\'=""x"""' + SUFIXO);
  });

  it('fórmula e vírgula: apóstrofo antes do escape de vírgula', () => {
    expect(enderecoNaLinha('=a,b')).toBe(PREFIXO + '"\'=a,b"' + SUFIXO);
  });

  it('sinal no meio do texto não é neutralizado', () => {
    expect(enderecoNaLinha('a-b=c')).toBe(PREFIXO + 'a-b=c' + SUFIXO);
  });

  it('apóstrofo já existente no início não é duplicado nem removido', () => {
    expect(enderecoNaLinha("'=1")).toBe(PREFIXO + "'=1" + SUFIXO);
  });

  it('LF no início ganha apóstrofo e vai entre aspas', () => {
    expect(enderecoNaLinha('\nX')).toBe(PREFIXO + '"\'\nX"' + SUFIXO);
  });

  it('espaço antes de "=" não é neutralizado (aceito: não vira fórmula)', () => {
    expect(enderecoNaLinha(' =1')).toBe(PREFIXO + ' =1' + SUFIXO);
  });

  it('string só com espaços não é alterada nem entre aspas', () => {
    expect(enderecoNaLinha('   ')).toBe(PREFIXO + '   ' + SUFIXO);
  });
});

describe('gerarCsvAdmissao: valores vazios e caracteres NUL', () => {
  it('string vazia fica vazia', () => {
    expect(enderecoNaLinha('')).toBe(PREFIXO + '' + SUFIXO);
  });

  it('NUL é removido do meio do valor', () => {
    expect(enderecoNaLinha('Rua\x00 A')).toBe(PREFIXO + 'Rua A' + SUFIXO);
  });

  it('NUL antes de "=" é removido antes de neutralizar', () => {
    expect(enderecoNaLinha('\x00=1')).toBe(PREFIXO + "'=1" + SUFIXO);
  });
});
