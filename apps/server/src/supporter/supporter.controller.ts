import { AuthContext, SessionGuard } from '@dunx/auth';
import {
  Controller,
  HttpStatusCode,
  Post,
  Throttle,
  UseGuards,
  type Input,
} from '@dunx/http';
import { VerifySupporter, type SupporterStatus } from '@gravoth/contracts';
import { MarkPresence } from '../presence/presence.js';
import { Supporters } from './supporters.service.js';

const verify = { body: VerifySupporter, status: HttpStatusCode.OK } as const;

/**
 * The supporter subscription (game 0.15.5): the game's signed-in session (as its build uploads) sends the Play purchase
 * token of the Lantern-bearer subscription, right after Play acknowledges a purchase and at launch at most once a day.
 * The answer is the purchase as Google Play tells it; the account's board rows and pages then carry `supporter: true`
 * while it is paid up. 400 `UNKNOWN_PRODUCT`, 409 `PURCHASE_CLAIMED`, 503 `NOT_CONFIGURED` or `PLAY_UNAVAILABLE`.
 */
@UseGuards(SessionGuard, MarkPresence)
@Controller('supporter')
export class SupporterController {
  constructor(
    private readonly supporters: Supporters,
    private readonly context: AuthContext,
  ) {}

  /** Each call asks Google once: 60 an hour is far above the game's once a day, and keeps a loop off its quota. */
  @Throttle({ limit: 60, windowSeconds: 3600 })
  @Post('/verify', verify)
  check({ body }: Input<typeof verify>): Promise<SupporterStatus> {
    return this.supporters.verify(this.context.require().user.id, body);
  }
}
