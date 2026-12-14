import { Injectable } from '@nestjs/common';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import {
  normalizarSegredo,
  permiteSegredoDeTeste,
  SEGREDOS_CONHECIDOS,
} from '../comum/segredos-conhecidos';

// Formato: v1.<kid>.<iv>.<tag>.<ct>, cada parte em base64url.
// kid = id da chave mestra que cifrou o valor. Sem chaveiro, e sempre k1.
const VERSAO = 'v1';
const KID_UNICO = 'k1';
const KID_RE = /^k[0-9]+$/;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEX_RE = /^[0-9a-fA-F]{64}$/;
// Rotulo do selo: congelado como o da chave (mudar invalida todas as assinaturas gravadas).
const ROTULO_HKDF_SELO = 'praxis-rh|selo-assinatura|v1';
const HEX_SELO_RE = /^[0-9a-f]{64}$/;

// HKDF-SHA256: IKM = a chave mestra do kid, salt vazio (RFC 5869: vira 32 bytes zero),
// info = praxis-rh|escritorio|<escritorioId>, 32 bytes de saida.
// ROTULO CRIPTOGRAFICO CONGELADO desde o primeiro commit: ele entra na derivacao da chave de cada
// escritorio; mudar qualquer caractere troca todas as chaves e torna ilegivel todo dado e todo
// backup ja cifrado. NUNCA mude sem uma migracao que recifre tudo. O teste de vetor conhecido
// (HKDF e GCM feitos em Python, independentes) protege isso.
export function derivarChaveEscritorio(
  masterKey: Buffer,
  escritorioId: string,
): Buffer {
  return Buffer.from(
    hkdfSync(
      'sha256',
      masterKey,
      Buffer.alloc(0),
      `praxis-rh|escritorio|${escritorioId}`,
      32,
    ),
  );
}

// AAD canonico de um campo cifrado: tabela|coluna|id|escritorioId. Vai para o GCM:
// cifrado copiado para outra linha, coluna ou escritorio nao decifra. Parte vazia ou com
// '|' quebraria a forma canonica (duas listas diferentes, mesma string): recusa.
export function aadDe(
  tabela: string,
  coluna: string,
  id: string,
  escritorioId?: string,
): string {
  const partes = [tabela, coluna, id];
  if (escritorioId !== undefined) partes.push(escritorioId);
  for (const p of partes) {
    if (typeof p !== 'string' || p === '' || p.includes('|')) {
      throw new Error('aad invalido');
    }
  }
  return partes.join('|');
}

function exigirAad(aad: unknown): asserts aad is string {
  if (typeof aad !== 'string' || aad === '') throw new Error('aad invalido');
}

// O GCM autentica tambem versao e kid: 'v1.<kid>|' + aad.
function aadGcm(kid: string, aad: string): Buffer {
  return Buffer.from(`${VERSAO}.${kid}|${aad}`, 'utf8');
}

// Le o kid do proprio valor (sem decifrar). Formato ruim = erro generico.
export function kidDe(valor: unknown): string {
  if (typeof valor !== 'string') throw new Error('falha ao decifrar');
  const partes = valor.split('.');
  if (partes.length !== 5 || partes[0] !== VERSAO || !KID_RE.test(partes[1])) {
    throw new Error('falha ao decifrar');
  }
  return partes[1];
}

// Env vazia conta como ausente (o .env.example traz as variaveis vazias).
function lerEnv(nome: string): string | undefined {
  const v = process.env[nome];
  return v === undefined || v.trim() === '' ? undefined : v;
}

// Mensagens nunca repetem o valor da chave: so o nome da variavel (e o kid).
function validarChave(hex: string, nome: string): Buffer {
  if (!HEX_RE.test(hex)) {
    throw new Error(
      `${nome} invalida: precisa ser 32 bytes em hex (gere com: npm run chave:gerar)`,
    );
  }
  const master = Buffer.from(hex, 'hex');
  // Fraca: menos de 16 bytes distintos (cobre bytes todos iguais, 64 zeros do exemplo antigo e
  // `00..01`) ou chave que esta nas suites de teste (so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1).
  const deTeste = SEGREDOS_CONHECIDOS.masterDeTeste.some(
    (k) => k === normalizarSegredo(hex),
  );
  if (deTeste ? !permiteSegredoDeTeste() : new Set(master).size < 16) {
    throw new Error(
      `${nome} fraca (poucos bytes distintos, valor de exemplo ou de teste): gere com npm run chave:gerar`,
    );
  }
  return master;
}

function exigirEscritorioId(
  escritorioId: unknown,
): asserts escritorioId is string {
  if (typeof escritorioId !== 'string' || escritorioId === '') {
    throw new Error('escritorioId invalido');
  }
}

// Base64url estrito: rejeita caracteres invalidos e codificacao nao canonica.
// Tamanho errado de iv/tag nao precisa de checagem: authTagLength e a
// autenticacao do GCM ja rejeitam.
function decodificar(parte: string): Buffer {
  const buf = Buffer.from(parte, 'base64url');
  if (buf.toString('base64url') !== parte) throw new Error();
  return buf;
}

@Injectable()
export class CriptografiaService {
  // kid -> chave mestra (so as que estao no ambiente).
  private readonly mestras = new Map<string, Buffer>();
  // kid do que CIFRA. Os demais kids so decifram.
  private readonly atual: string;
  // `${kid}|${escritorioId}` -> chave derivada por escritorio (cache).
  private readonly derivadas = new Map<string, Buffer>();

  constructor() {
    const unica = lerEnv('PRAXIS_RH_MASTER_KEY');
    const lista = lerEnv('PRAXIS_RH_MASTER_KEYS');
    const atual = lerEnv('PRAXIS_RH_MASTER_KEY_ATUAL');
    if (lista === undefined) {
      if (atual !== undefined) {
        throw new Error(
          'PRAXIS_RH_MASTER_KEY_ATUAL so vale junto com PRAXIS_RH_MASTER_KEYS',
        );
      }
      this.mestras.set(
        KID_UNICO,
        validarChave(unica ?? '', 'PRAXIS_RH_MASTER_KEY'),
      );
      this.atual = KID_UNICO;
      return;
    }
    if (unica !== undefined) {
      throw new Error(
        'PRAXIS_RH_MASTER_KEY e PRAXIS_RH_MASTER_KEYS definidas juntas: deixe so PRAXIS_RH_MASTER_KEYS',
      );
    }
    if (atual === undefined) {
      throw new Error(
        'PRAXIS_RH_MASTER_KEY_ATUAL obrigatoria quando PRAXIS_RH_MASTER_KEYS existir',
      );
    }
    for (const item of lista.split(',').map((s) => s.trim())) {
      const i = item.indexOf(':');
      const kid = i < 0 ? '' : item.slice(0, i);
      if (!KID_RE.test(kid)) {
        throw new Error(
          'PRAXIS_RH_MASTER_KEYS invalida: use kid:hex separados por virgula, com kid no formato k<numero>',
        );
      }
      if (this.mestras.has(kid)) {
        throw new Error(`PRAXIS_RH_MASTER_KEYS: kid ${kid} repetido`);
      }
      this.mestras.set(
        kid,
        validarChave(item.slice(i + 1), `PRAXIS_RH_MASTER_KEYS (kid ${kid})`),
      );
    }
    const atualAparada = atual.trim();
    if (!KID_RE.test(atualAparada) || !this.mestras.has(atualAparada)) {
      throw new Error(
        'PRAXIS_RH_MASTER_KEY_ATUAL nao existe em PRAXIS_RH_MASTER_KEYS',
      );
    }
    this.atual = atualAparada;
  }

  private chave(kid: string, mestra: Buffer, escritorioId: string): Buffer {
    const id = `${kid}|${escritorioId}`;
    let k = this.derivadas.get(id);
    if (!k) {
      k = derivarChaveEscritorio(mestra, escritorioId);
      this.derivadas.set(id, k);
    }
    return k;
  }

  // Selo HMAC-SHA256 de uma mensagem canonica (assinatura eletronica simples). Formato
  // v1.<kid>.<hex>; a subchave e derivada da chave do escritorio com rotulo proprio, separada da
  // chave de cifragem. O kid vai no selo: depois de rotacao o selo antigo ainda confere.
  selar(escritorioId: string, mensagem: string): string {
    exigirEscritorioId(escritorioId);
    return `${VERSAO}.${this.atual}.${this.hmacDoSelo(this.atual, escritorioId, mensagem)}`;
  }

  verificarSelo(escritorioId: string, mensagem: string, selo: string): boolean {
    exigirEscritorioId(escritorioId);
    const partes = selo.split('.');
    if (partes.length !== 3 || partes[0] !== VERSAO) return false;
    const kid = partes[1];
    if (!KID_RE.test(kid) || !this.mestras.has(kid)) return false;
    const esperado = Buffer.from(
      this.hmacDoSelo(kid, escritorioId, mensagem),
      'hex',
    );
    if (!HEX_SELO_RE.test(partes[2])) return false;
    return timingSafeEqual(Buffer.from(partes[2], 'hex'), esperado);
  }

  private hmacDoSelo(
    kid: string,
    escritorioId: string,
    mensagem: string,
  ): string {
    const mestra = this.mestras.get(kid) as Buffer;
    const subchave = Buffer.from(
      hkdfSync(
        'sha256',
        this.chave(kid, mestra, escritorioId),
        Buffer.alloc(0),
        ROTULO_HKDF_SELO,
        32,
      ),
    );
    return createHmac('sha256', subchave)
      .update(mensagem, 'utf8')
      .digest('hex');
  }

  // aad: use aadDe(tabela, coluna, id, escritorioId). O mesmo valor no decifrar.
  cifrar(escritorioId: string, texto: string, aad: string): string {
    return this.cifrarBytes(escritorioId, Buffer.from(texto, 'utf8'), aad);
  }

  decifrar(escritorioId: string, valor: string, aad: string): string {
    return this.decifrarBytes(escritorioId, valor, aad).toString('utf8');
  }

  cifrarBytes(escritorioId: string, dados: Buffer, aad: string): string {
    exigirEscritorioId(escritorioId);
    exigirAad(aad);
    const kid = this.atual;
    const mestra = this.mestras.get(kid) as Buffer;
    const iv = randomBytes(IV_BYTES);
    const c = createCipheriv(
      'aes-256-gcm',
      this.chave(kid, mestra, escritorioId),
      iv,
      { authTagLength: TAG_BYTES },
    );
    c.setAAD(aadGcm(kid, aad));
    const ct = Buffer.concat([c.update(dados), c.final()]);
    return [
      VERSAO,
      kid,
      iv.toString('base64url'),
      c.getAuthTag().toString('base64url'),
      ct.toString('base64url'),
    ].join('.');
  }

  decifrarBytes(escritorioId: string, valor: string, aad: string): Buffer {
    exigirEscritorioId(escritorioId);
    exigirAad(aad);
    try {
      const kid = kidDe(valor);
      // Kid que nao esta no ambiente: erro generico. Nunca cai para a atual.
      const mestra = this.mestras.get(kid);
      if (!mestra) throw new Error();
      const partes = valor.split('.');
      const iv = decodificar(partes[2]);
      const tag = decodificar(partes[3]);
      const ct = decodificar(partes[4]);
      const d = createDecipheriv(
        'aes-256-gcm',
        this.chave(kid, mestra, escritorioId),
        iv,
        { authTagLength: TAG_BYTES },
      );
      d.setAuthTag(tag);
      d.setAAD(aadGcm(kid, aad));
      return Buffer.concat([d.update(ct), d.final()]);
    } catch {
      throw new Error('falha ao decifrar');
    }
  }

  // Kid que cifra agora: destino da recifragem.
  kidAtual(): string {
    return this.atual;
  }

  // Migra um valor para a chave atual: decifra com o kid do proprio valor e cifra com a atual.
  // Ja na atual, devolve igual.
  recifrarValor(escritorioId: string, valor: string, aad: string): string {
    exigirEscritorioId(escritorioId);
    exigirAad(aad);
    if (kidDe(valor) === this.atual) return valor;
    return this.cifrarBytes(
      escritorioId,
      this.decifrarBytes(escritorioId, valor, aad),
      aad,
    );
  }
}
