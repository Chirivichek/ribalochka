import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';

import { CsrfMiddleware } from './csrf.middleware';

type FakeRes = Pick<Response, 'cookie'>;

const makeMiddleware = (env: Record<string, string>) => {
  const config = {
    get: (key: string) => env[key],
  } as unknown as ConfigService;
  return new CsrfMiddleware(config);
};

const makeRes = () => {
  const cookie = jest.fn();
  return { res: { cookie } as unknown as FakeRes, cookie };
};

describe('CsrfMiddleware', () => {
  it('mints a token, exposes it on the request and sets the cookie', () => {
    const middleware = makeMiddleware({ NODE_ENV: 'production' });
    const req = { cookies: {} } as Request;
    const { res, cookie } = makeRes();
    const next = jest.fn() as unknown as NextFunction;

    middleware.use(req, res as Response, next);

    const token = req.cookies['XSRF-TOKEN'];
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    // The token handed to GET /auth/csrf is the cookie value just set, so
    // the double-submit header a cross-origin client sends back matches.
    expect(cookie).toHaveBeenCalledWith(
      'XSRF-TOKEN',
      token,
      expect.objectContaining({
        httpOnly: false,
        secure: true,
        sameSite: 'none',
        partitioned: true,
        path: '/',
      }),
    );
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('leaves an existing cookie untouched', () => {
    const middleware = makeMiddleware({ NODE_ENV: 'production' });
    const req = {
      cookies: { 'XSRF-TOKEN': 'already-there' },
    } as unknown as Request;
    const { res, cookie } = makeRes();

    middleware.use(req, res as Response, jest.fn() as unknown as NextFunction);

    expect(req.cookies['XSRF-TOKEN']).toBe('already-there');
    expect(cookie).not.toHaveBeenCalled();
  });
});
