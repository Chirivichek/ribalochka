import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';

import { getCookieOptions } from '../../common/utils/cookie.util';

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  constructor(private readonly configService: ConfigService) {}

  use(req: Request, res: Response, next: NextFunction) {
    if (!req.cookies['XSRF-TOKEN']) {
      const token = randomBytes(32).toString('hex');
      const isProd = this.configService.get('NODE_ENV') === 'production';
      const cookieDomain = this.configService.get<string>('COOKIE_DOMAIN');

      // Expose the fresh token on the request too: `GET /auth/csrf`
      // returns it in the body for cross-origin clients, whose JS cannot
      // read this cookie via document.cookie (it belongs to the API
      // domain, e.g. Heroku, not the frontend's Workers domain).
      req.cookies = { ...req.cookies, 'XSRF-TOKEN': token };

      res.cookie('XSRF-TOKEN', token, {
        httpOnly: false, // Same-origin clients read it; cross-origin use /auth/csrf
        ...getCookieOptions(isProd, cookieDomain),
      });
    }
    next();
  }
}
