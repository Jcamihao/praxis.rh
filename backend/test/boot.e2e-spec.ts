import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';

describe('boot da app base', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
    configurarApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /saude e publico e devolve status ok', async () => {
    const res = await request(app.getHttpServer()).get('/saude').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('rota inexistente devolve 404 sem stack', async () => {
    const res = await request(app.getHttpServer())
      .get('/rota-inexistente')
      .expect(404);
    expect(res.body).toMatchObject({ statusCode: 404 });
    expect(JSON.stringify(res.body)).not.toMatch(/stack|\.ts:\d+/);
  });
});
