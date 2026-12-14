import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { configurarApp, OPCOES_APP } from './configurar-app';

class DtoTeste {
  @IsString()
  nome!: string;
}

let chamadasLivre = 0;

@Controller()
class CtrlTeste {
  @Get('ping')
  ping() {
    return { ok: true };
  }

  @Post('dto')
  dto(@Body() b: DtoTeste) {
    return b;
  }

  // Corpo sem DTO: so o parser decide se chega aqui.
  @Post('livre')
  livre(@Body() b: unknown) {
    chamadasLivre++;
    return { recebido: typeof b };
  }
}

// Mesma forma da rota real do anexo do ASO: so ela recebe o limite maior.
@Controller()
class CtrlAnexoAso {
  @Post('dp/asos/:id/anexo')
  anexo(@Body() b: { conteudoBase64?: string }) {
    return { tamanho: b.conteudoBase64?.length ?? 0 };
  }
}

@Module({ controllers: [CtrlTeste, CtrlAnexoAso] })
class ModTeste {}

async function criar() {
  const mod = await Test.createTestingModule({ imports: [ModTeste] }).compile();
  const app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
  return app;
}

const aninhado = (n: number) => '['.repeat(n) + ']'.repeat(n);
const CORPO_400 = {
  statusCode: 400,
  message: 'JSON invalido',
  error: 'Bad Request',
};

describe('configurarApp', () => {
  it('nao envia x-powered-by', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer()).get('/ping').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    await app.close();
  });

  it('helmet: x-content-type-options nosniff presente', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer()).get('/ping').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    await app.close();
  });

  it('ValidationPipe recusa campo extra e aceita o valido', async () => {
    const app = await criar();
    const http = app.getHttpServer();
    await request(http).post('/dto').send({ nome: 'a', extra: 1 }).expect(400);
    await request(http).post('/dto').send({ nome: 'a' }).expect(201);
    await app.close();
  });

  it('corpo JSON de 2 MB devolve 413 com corpo fixo', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post('/livre')
      .send({ nome: 'a'.repeat(2 * 1024 * 1024) })
      .expect(413);
    expect(res.body).toEqual({
      statusCode: 413,
      message: 'Corpo muito grande',
      error: 'Payload Too Large',
    });
    await app.close();
  });

  it('profundidade 32 passa; 33 devolve 400 fixo', async () => {
    const app = await criar();
    const http = app.getHttpServer();
    const post = (corpo: string) =>
      request(http)
        .post('/livre')
        .set('Content-Type', 'application/json')
        .send(corpo);
    await post(`{"a":${aninhado(31)}}`).expect(201);
    const res = await post(`{"a":${aninhado(32)}}`).expect(400);
    expect(res.body).toEqual(CORPO_400);
    await app.close();
  });

  it('content-type nao JSON com corpo devolve 415 e o handler nao roda', async () => {
    const app = await criar();
    const antes = chamadasLivre;
    const res = await request(app.getHttpServer())
      .post('/livre')
      .type('text/plain')
      .send('ola mundo');
    expect(res.status).toBe(415);
    expect(chamadasLivre).toBe(antes);
    await app.close();
  });

  it('form urlencoded nunca chega ao handler', async () => {
    const app = await criar();
    const antes = chamadasLivre;
    const res = await request(app.getHttpServer())
      .post('/livre')
      .type('form')
      .send('email=a%40b.com&senha=senha-forte-123');
    expect([400, 415]).toContain(res.status);
    expect(chamadasLivre).toBe(antes);
    await app.close();
  });

  it('JSON malformado devolve 400 generico, sem ecoar o corpo', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post('/dto')
      .set('Content-Type', 'application/json')
      .send('{"nome":"a","senha": SENHA-SECRETA-123}')
      .expect(400);
    expect(res.body).toEqual(CORPO_400);
    expect(JSON.stringify(res.body)).not.toContain('SENHA-SECRETA');
    await app.close();
  });

  it('charset diferente de utf-8 devolve 415 antes de contar profundidade', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post('/livre')
      .set('Content-Type', 'application/json; charset=utf-16le')
      .serialize((b: Buffer) => b as unknown as string)
      .send(Buffer.from('{"a":1}', 'utf16le') as unknown as string)
      .expect(415);
    expect(res.body).toMatchObject({ statusCode: 415 });
    await app.close();
  });
});

describe('configurarApp: limite do anexo do ASO', () => {
  const ID = '6f1c2a3e-8b7d-4c6e-9a1f-0d2e3f4a5b6c';
  const ROTA = `/dp/asos/${ID}/anexo`;
  const MB = 1024 * 1024;

  it('anexo de ~4 MB em base64 passa', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post(ROTA)
      .send({ conteudoBase64: 'A'.repeat(4 * MB) })
      .expect(201);
    expect(res.body).toEqual({ tamanho: 4 * MB });
    await app.close();
  });

  it('corpo acima do limite do anexo devolve 413 com corpo fixo', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post(ROTA)
      .send({ conteudoBase64: 'A'.repeat(7 * MB) })
      .expect(413);
    expect(res.body).toEqual({
      statusCode: 413,
      message: 'Corpo muito grande',
      error: 'Payload Too Large',
    });
    await app.close();
  });

  it('outra rota JSON continua em 1 MB: 2 MB devolve 413', async () => {
    const app = await criar();
    await request(app.getHttpServer())
      .post('/livre')
      .send({ nome: 'a'.repeat(2 * MB) })
      .expect(413);
    await app.close();
  });

  it('profundidade 33 na rota do anexo devolve 400 fixo', async () => {
    const app = await criar();
    const res = await request(app.getHttpServer())
      .post(ROTA)
      .set('Content-Type', 'application/json')
      .send(`{"conteudoBase64":${aninhado(33)}}`)
      .expect(400);
    expect(res.body).toEqual(CORPO_400);
    await app.close();
  });
});
