import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { NotificationService } from './notification.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Resolver()
export class NotificationResolver {
  constructor(private readonly notificationService: NotificationService) {}

  /**
   * Register a push notification token for the authenticated user.
   */
  @Mutation(() => Boolean, { name: 'registerPushToken' })
  async registerPushToken(
    @CurrentUser() user: any,
    @Args('pushToken') pushToken: string,
    @Args('platform') platform: string,
  ): Promise<boolean> {
    return this.notificationService.registerPushToken(
      user.id,
      pushToken,
      platform,
    );
  }

  /**
   * Remove a push notification token.
   */
  @Mutation(() => Boolean, { name: 'unregisterPushToken' })
  async unregisterPushToken(
    @CurrentUser() user: any,
    @Args('pushToken') pushToken: string,
  ): Promise<boolean> {
    return this.notificationService.unregisterPushToken(user.id, pushToken);
  }
}
