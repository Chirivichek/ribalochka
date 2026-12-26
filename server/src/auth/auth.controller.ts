import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
  Res,
  Body,
  Param,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import type { Request, Response } from 'express';
import ms from 'ms';

import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { RegisterDto } from './dto/register.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { LoginDto } from './dto/login.dto';
import { ResendActivationDto } from './dto/resend-activation.dto';
import { VerifyResetTokenDto } from './dto/verify-reset-token.dto';
import { getCookieOptions } from '../common/utils/cookie.util';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * The XSRF-TOKEN value for this caller, also set as a cookie by
   * CsrfMiddleware on this very request. Cross-origin SPAs (frontend and
   * API on different sites) cannot read that cookie from document.cookie,
   * so they fetch the token here once, cache it, and send it back as the
   * `x-xsrf-token` header (double-submit). GET, so CsrfGuard skips it.
   */
  @Get('csrf')
  csrf(@Req() req: Request) {
    return { token: req.cookies?.['XSRF-TOKEN'] ?? null };
  }

  @Post('refresh')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async refresh(@Req() req: Request, @Res() res: Response) {
    const refreshToken = req.cookies?.Refresh || req.body?.refreshToken;

    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is missing');
    }

    let tokens: Awaited<ReturnType<AuthService['refreshTokens']>>;
    try {
      tokens = await this.authService.refreshTokens(
        refreshToken,
        req.headers['user-agent'],
        req.ip,
      );
    } catch (error) {
      this.clearCookies(res);
      throw error;
    }

    if (!tokens) {
      this.clearCookies(res);
      throw new UnauthorizedException('Invalid refresh token');
    }

    this.setCookies(res, tokens.access_token, tokens.refresh_token);

    const jwtExp = this.configService.get<string>(
      'JWT_ACCESS_TOKEN_EXPIRATION',
    )!;
    const expiresIn = ms(jwtExp as ms.StringValue);

    res.send({
      user: tokens.user,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      success: true,
      expiresIn,
    });
  }

  // No JwtAuthGuard: logout must work with an expired access token,
  // otherwise the Refresh cookie survives and the session comes back.
  @Post('logout')
  async logout(@Req() req: Request, @Res() res: Response) {
    const refreshToken = req.cookies?.Refresh || req.body?.refreshToken;

    if (refreshToken) {
      await this.authService.logout(refreshToken);
    }

    this.clearCookies(res);
    res.send({ success: true });
  }

  @Post('forgot-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    await this.authService.requestPasswordReset(
      dto.email,
      req.headers['user-agent'],
      req.ip,
      dto.language,
    );

    return { message: 'auth.resetLinkSent' };
  }

  @Post('verify-reset-token')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async verifyResetToken(@Body() dto: VerifyResetTokenDto) {
    return await this.authService.verifyPasswordResetToken(dto.token);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.password);

    return { success: true, message: 'auth.passwordUpdated' };
  }

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async register(@Body() dto: RegisterDto) {
    return await this.authService.register(dto);
  }

  @Post('resend-activation')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async resendActivation(@Body() dto: ResendActivationDto) {
    await this.authService.resendActivation(dto.email, dto.language);

    return { success: true, message: 'landing.auth.activationResent' };
  }

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(AuthGuard('local'))
  async login(
    @Body() _dto: LoginDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const user = req.user as {
      id: string;
      email: string;
      role: string;
      language: string;
    };

    const tokens = await this.authService.login(
      user,
      req.headers['user-agent'],
      req.ip,
    );

    this.setCookies(res, tokens.access_token, tokens.refresh_token);

    const jwtExp = this.configService.get<string>(
      'JWT_ACCESS_TOKEN_EXPIRATION',
    )!;
    const expiresIn = ms(jwtExp as ms.StringValue);

    return res.json({
      user,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      success: true,
      expiresIn,
    });
  }

  @Get('activate/:link')
  async activate(@Param('link') link: string, @Res() res: Response) {
    try {
      await this.authService.activate(link);

      return res.redirect(
        `${this.configService.get('CLIENT_URL')}/welcome?activated=true`,
      );
    } catch {
      return res.redirect(
        `${this.configService.get('CLIENT_URL')}/welcome?activationError=true`,
      );
    }
  }

  private setCookies(res: Response, accessToken: string, refreshToken: string) {
    const isProd = this.configService.get('NODE_ENV') === 'production';
    const cookieDomain = this.configService.get<string>('COOKIE_DOMAIN');
    const jwtExp = this.configService.get<string>(
      'JWT_ACCESS_TOKEN_EXPIRATION',
    )!;
    const refreshExp = this.configService.get<string>(
      'JWT_REFRESH_TOKEN_EXPIRATION',
    )!;

    const jwtMs = ms(jwtExp as ms.StringValue);
    const cookieOptions = getCookieOptions(isProd, cookieDomain);

    res.cookie('Authentication', accessToken, {
      httpOnly: true,
      maxAge: jwtMs,
      ...cookieOptions,
    });

    res.cookie('Refresh', refreshToken, {
      httpOnly: true,
      maxAge: ms(refreshExp as ms.StringValue),
      ...cookieOptions,
    });
  }

  private clearCookies(res: Response) {
    const isProd = this.configService.get('NODE_ENV') === 'production';
    const cookieDomain = this.configService.get<string>('COOKIE_DOMAIN');

    // Same attributes as setCookies (path/domain/sameSite/secure/
    // partitioned), otherwise the browser treats these as different
    // cookies and the session cookie survives logout.
    const cookieOptions = getCookieOptions(isProd, cookieDomain);

    res.clearCookie('Authentication', {
      httpOnly: true,
      ...cookieOptions,
    });

    res.clearCookie('Refresh', {
      httpOnly: true,
      ...cookieOptions,
    });
  }
}
