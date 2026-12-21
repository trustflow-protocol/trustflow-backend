import { Module, Injectable } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { NonceStoreService } from './nonce-store.service';
import { RefreshTokenStoreService } from './refresh-token-store.service';
import { NotificationService } from '../notification/notification.service';
import { config, JWT_ALGORITHM, JWT_AUDIENCE } from '../config/env.config';

/**
 * In-memory idempotency store for the auth module (#1171).
 *
 * A caller that submits the same idempotency key twice receives the first recorded
 * outcome on every subsequent call instead of triggering a duplicate side effect.
 */
@Injectable()
export class AuthIdempotencyStore {
  private readonly store = new Map<string, unknown>();

  /**
   * Returns the previously stored outcome for `key` if one exists, otherwise
   * invokes `fn`, persists the result, and returns it.
   */
  async resolve<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (this.store.has(key)) {
      return this.store.get(key) as T;
    }
    const result = await fn();
    this.store.set(key, result);
    return result;
  }
}

@Module({
  imports: [
    PassportModule,
    // registerAsync's useFactory is evaluated when Nest instantiates this module's
    // providers (during app bootstrap), not when this file is imported — unlike
    // register(), which would read config.JWT_SECRET as soon as the class is
    // declared, before validateEnv() has necessarily run (see #428).
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: config.JWT_SECRET,
        signOptions: { algorithm: JWT_ALGORITHM, audience: JWT_AUDIENCE, expiresIn: '24h' },
      }),
    }),
  ],
  controllers: [AuthController],
  // NotificationService (not NotificationModule — its `imports: [MilestoneNotificationsModule]`
  // pulls in a `socket.io` import that isn't installed, see milestone-notifications.gateway.ts)
  // is provided directly so RefreshTokenStoreService can alert a wallet when a rotated refresh
  // token is replayed (#1035).
  providers: [
    AuthService,
    JwtStrategy,
    NonceStoreService,
    RefreshTokenStoreService,
    NotificationService,
    AuthIdempotencyStore,
  ],
  exports: [AuthService, AuthIdempotencyStore],
})
export class AuthModule {}
