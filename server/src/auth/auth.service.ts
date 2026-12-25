import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { add } from 'date-fns';
import ms from 'ms';
import * as bcrypt from 'bcrypt';

import { RedisService } from '../common/redis/redis.service';
import { AuthEntity } from './entities/auth.entity';
import { RegisterDto } from './dto/register.dto';
import { DEFAULT_AVATAR } from '../common/configs/starter-kit';
import { getBanKeyTtl } from '../common/utils/ban.util';
import { normalizeEmail } from '../common/utils/email.util';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    private readonly authEntity: AuthEntity,
  ) {}

  private async assertNotBanned(userId: string) {
    const ban = await this.authEntity.findActiveBan(userId);
    if (!ban) return;

    await this.redis.set(`ban:${userId}`, ban.reason, {
      ex: getBanKeyTtl(ban.expiresAt),
    });
    throw new UnauthorizedException(
      `landing.auth.errors.accountBanned:::${ban.reason}`,
    );
  }

  async validateUser(
    email: string,
    pass: string,
  ): Promise<Record<string, unknown> | null> {
    const user = await this.authEntity.findUserByEmail(email);
    if (!user) {
      throw new UnauthorizedException('landing.auth.errors.userNotFound');
    }

    if (!user.password) {
      // Legacy password-less accounts (e.g. ex-Google) cannot log in by password.
      throw new UnauthorizedException('landing.auth.errors.incorrectPassword');
    }

    const isMatch = await bcrypt.compare(pass, user.password);
    if (!isMatch) {
      throw new UnauthorizedException('landing.auth.errors.incorrectPassword');
    }

    if (!user.isActivated) {
      throw new UnauthorizedException('landing.auth.errors.emailNotActivated');
    }

    await this.assertNotBanned(user.id);

    const { password: _password, ...result } = user;
    return result;
  }

  async register(dto: RegisterDto) {
    const candidate = await this.authEntity.findUserByEmail(dto.email);

    if (candidate) {
      throw new BadRequestException('landing.auth.errors.userAlreadyExists');
    }

    const hashPassword = await bcrypt.hash(dto.password, 10);

    // No activation email: a new account can sign in right away.
    await this.authEntity.createUser({
      email: normalizeEmail(dto.email),
      password: hashPassword,
      username: dto.username,
      avatar: DEFAULT_AVATAR,
      isActivated: true,
      language: dto.language,
    });

    // Never return the user record: it holds the password hash.
    return { success: true, message: 'landing.auth.registerSuccess' };
  }

  async resendActivation(_email: string, _language?: string) {
    // Kept for API compatibility: accounts are active from registration,
    // so there is no letter left to resend.
  }

  async activate(activationLink: string) {
    const user = await this.authEntity.findUserByActivationLink(activationLink);

    if (!user) {
      throw new BadRequestException(
        'landing.auth.errors.invalidActivationLink',
      );
    }

    await this.authEntity.updateUser(user.id, {
      isActivated: true,
      activationLink: null,
    });
  }

  async login(
    user: {
      id: string;
      email: string;
      role: string;
      language: string;
      username?: string | null;
      avatar?: string | null;
    },
    userAgent?: string,
    ip?: string,
  ) {
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      language: user.language,
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = await this.generateRefreshToken(
      user.id,
      userAgent,
      ip,
    );

    const { id, email, role, language, username, avatar } = user;

    return {
      access_token: accessToken,
      refresh_token: refreshToken.token,
      role,
      user: { id, email, role, language, username, avatar },
    };
  }

  async generateRefreshToken(userId: string, userAgent?: string, ip?: string) {
    await this.authEntity.cleanUpRefreshTokens(userId, 5);

    const token = randomBytes(40).toString('hex');
    const expiresIn = this.configService.get<string>(
      'JWT_REFRESH_TOKEN_EXPIRATION',
    )!;
    const expiresAt = add(new Date(), {
      seconds: ms(expiresIn as ms.StringValue) / 1000,
    });

    return await this.authEntity.createRefreshToken({
      token,
      user: { connect: { id: userId } },
      userAgent,
      ip,
      expiresAt,
    });
  }

  async logout(refreshToken: string) {
    await this.authEntity.deleteRefreshToken(refreshToken).catch(() => null);
  }

  async refreshTokens(refreshToken: string, userAgent?: string, ip?: string) {
    const savedToken = await this.authEntity.findRefreshToken(refreshToken);

    if (
      !savedToken ||
      savedToken.expiresAt < new Date() ||
      savedToken.revokedAt
    ) {
      if (savedToken) {
        await this.authEntity.deleteRefreshTokenById(savedToken.id);
      }
      return null;
    }

    const banReason = await this.redis.get(`ban:${savedToken.userId}`);
    if (banReason) {
      await this.authEntity.deleteRefreshTokenById(savedToken.id);
      throw new ForbiddenException(`ACCOUNT_BANNED:::${banReason}`);
    }

    // A refresh token works once: whoever deletes the row wins, a parallel
    // request with the same token gets nothing.
    const { count } = await this.authEntity.deleteRefreshTokenById(
      savedToken.id,
    );
    if (count === 0) return null;

    return await this.login(savedToken.user, userAgent, ip);
  }

  async requestPasswordReset(
    email: string,
    userAgent?: string,
    ip?: string,
    language?: string,
  ) {
    const user = await this.authEntity.findUserByEmail(email);
    if (!user) return;

    await this.authEntity.deletePasswordResetTokensByUser(user.id);

    const token = randomBytes(32).toString('hex');
    const expiresIn = this.configService.get<string>(
      'JWT_RESET_TOKEN_EXPIRATION',
    )!;
    const expiresAt = add(new Date(), {
      seconds: ms(expiresIn as ms.StringValue) / 1000,
    });

    await this.authEntity.createPasswordResetToken({
      token,
      user: { connect: { id: user.id } },
      expiresAt,
      userAgent,
      ip,
    });

    // No mail service in a local/community setup: the token is stored and
    // the link is only surfaced in non-production logs, where the operator
    // running the server is the one who can use it.
    void language;
    if (this.configService.get<string>('NODE_ENV') !== 'production') {
      const resetLink = `${this.configService.get<string>('CLIENT_URL') ?? 'http://localhost:5173'}/reset-password?token=${token}`;
      this.logger.warn(`Password reset link for ${user.email}: ${resetLink}`);
    }
  }

  async verifyPasswordResetToken(token: string) {
    const resetToken = await this.authEntity.findPasswordResetToken(token);

    if (!resetToken || resetToken.expiresAt < new Date()) {
      throw new UnauthorizedException('landing.auth.errors.invalidResetToken');
    }

    return { sub: resetToken.userId, email: resetToken.user.email };
  }

  async resetPassword(token: string, newPass: string) {
    const payload = await this.verifyPasswordResetToken(token);
    const hashPassword = await bcrypt.hash(newPass, 10);

    await this.authEntity.executePasswordResetTx(payload.sub, hashPassword);
  }
}
