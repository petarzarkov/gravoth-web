import { Module, provide } from '@dunx/core';
import { AccountsModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import {
  GooglePlayDeveloperApi,
  PlayDeveloperApi,
} from './play-developer-api.js';
import { SupporterController } from './supporter.controller.js';
import { Supporters } from './supporters.service.js';

/**
 * The supporter subscription online (game 0.15.5): `POST /api/supporter/verify` checks a Play purchase token with the
 * Google Play Developer API (`GooglePlayDeveloperApi`, a suite's stand-in in its place) and keeps the account's
 * entitlement; the boards, the player pages and the build cards read it through `supporter-sql.ts`.
 */
@Module({
  imports: [AccountsModule, DatabaseModule],
  controllers: [SupporterController],
  providers: [
    provide(PlayDeveloperApi, { useClass: GooglePlayDeveloperApi }),
    Supporters,
  ],
  exports: [PlayDeveloperApi],
})
export class SupporterModule {}
