import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { ContactService } from './contact.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Contact, FriendRequest } from './contact.dto';
import { UserProfile } from '../../identity/application/auth.dto';

@Resolver()
export class ContactResolver {
  constructor(private contactService: ContactService) {}

  @Query(() => [Contact], { name: 'contacts' })
  async listContacts(@CurrentUser() user: any) {
    return this.contactService.listContacts(user.id);
  }

  @Query(() => [UserProfile], { name: 'searchUsers' })
  async searchUsers(
    @CurrentUser() user: any,
    @Args('q') q: string,
  ) {
    return this.contactService.searchUsers(q, user.id);
  }

  @Mutation(() => FriendRequest, { name: 'sendFriendRequest' })
  async sendFriendRequest(
    @CurrentUser() user: any,
    @Args('userId') targetUserId: string,
    @Args('message', { nullable: true }) message?: string,
  ) {
    return this.contactService.sendFriendRequest(user.id, targetUserId, message);
  }

  @Mutation(() => FriendRequest, { name: 'handleFriendRequest' })
  async handleFriendRequest(
    @CurrentUser() user: any,
    @Args('requestId') requestId: string,
    @Args('accept') accept: boolean,
  ) {
    return this.contactService.handleFriendRequest(user.id, requestId, accept);
  }

  @Query(() => [FriendRequest], { name: 'friendRequests' })
  async listFriendRequests(@CurrentUser() user: any) {
    return this.contactService.listFriendRequests(user.id);
  }

  @Mutation(() => Boolean, { name: 'removeContact' })
  async removeContact(
    @CurrentUser() user: any,
    @Args('contactId') contactId: string,
  ) {
    return this.contactService.removeContact(user.id, contactId);
  }

  @Mutation(() => Boolean, { name: 'blockContact' })
  async blockContact(
    @CurrentUser() user: any,
    @Args('contactId') contactId: string,
  ) {
    return this.contactService.blockContact(user.id, contactId);
  }

  @Mutation(() => Boolean, { name: 'unblockContact' })
  async unblockContact(
    @CurrentUser() user: any,
    @Args('contactId') contactId: string,
  ) {
    return this.contactService.unblockContact(user.id, contactId);
  }
}
