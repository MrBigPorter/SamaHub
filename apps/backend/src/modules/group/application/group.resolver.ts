import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GroupService } from './group.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Group, GroupActionResult, GroupJoinRequest } from './group.dto';

@Resolver()
export class GroupResolver {
  constructor(private groupService: GroupService) {}

  @Mutation(() => Group, { name: 'createGroup' })
  async createGroup(
    @CurrentUser() user: any,
    @Args('name') name: string,
    @Args('memberIds', { type: () => [String] }) memberIds: string[],
  ) {
    return this.groupService.createGroup(user.id, name, memberIds);
  }

  @Query(() => Group, { name: 'group' })
  async getGroup(
    @CurrentUser() user: any,
    @Args('id') id: string,
  ) {
    return this.groupService.getGroup(id);
  }

  @Query(() => [Group], { name: 'searchGroups' })
  async searchGroups(
    @CurrentUser() user: any,
    @Args('q') q: string,
  ) {
    return this.groupService.searchGroups(q, user.id);
  }

  @Mutation(() => GroupActionResult, { name: 'inviteToGroup' })
  async inviteToGroup(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('userIds', { type: () => [String] }) userIds: string[],
  ) {
    return this.groupService.inviteToGroup(groupId, user.id, userIds);
  }

  @Mutation(() => Boolean, { name: 'leaveGroup' })
  async leaveGroup(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
  ) {
    return this.groupService.leaveGroup(groupId, user.id);
  }

  @Mutation(() => Boolean, { name: 'kickMember' })
  async kickMember(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('userId') targetUserId: string,
  ) {
    return this.groupService.kickMember(groupId, user.id, targetUserId);
  }

  @Mutation(() => GroupActionResult, { name: 'muteMember' })
  async muteMember(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('userId') targetUserId: string,
    @Args('durationMinutes') durationMinutes: number,
  ) {
    return this.groupService.muteMember(groupId, user.id, targetUserId, durationMinutes);
  }

  @Mutation(() => Boolean, { name: 'transferOwner' })
  async transferOwner(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('userId') newOwnerId: string,
  ) {
    return this.groupService.transferOwner(groupId, user.id, newOwnerId);
  }

  @Mutation(() => Boolean, { name: 'setAdmin' })
  async setAdmin(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('userId') targetUserId: string,
    @Args('role') role: string,
  ) {
    return this.groupService.setAdmin(groupId, user.id, targetUserId, role);
  }

  @Mutation(() => Group, { name: 'updateGroup' })
  async updateGroup(
    @CurrentUser() user: any,
    @Args('id') id: string,
    @Args('name', { nullable: true }) name?: string,
    @Args('avatar', { nullable: true }) avatar?: string,
    @Args('announcement', { nullable: true }) announcement?: string,
    @Args('joinNeedApproval', { nullable: true }) joinNeedApproval?: boolean,
    @Args('isMuteAll', { nullable: true }) isMuteAll?: boolean,
  ) {
    return this.groupService.updateGroup(id, user.id, { name, avatar, announcement, joinNeedApproval, isMuteAll });
  }

  @Mutation(() => Boolean, { name: 'disbandGroup' })
  async disbandGroup(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
  ) {
    return this.groupService.disbandGroup(groupId, user.id);
  }

  @Mutation(() => GroupJoinRequest, { name: 'applyToGroup' })
  async applyToGroup(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
    @Args('reason', { nullable: true }) reason?: string,
  ) {
    return this.groupService.applyToGroup(user.id, groupId, reason);
  }

  @Query(() => [GroupJoinRequest], { name: 'getJoinRequests' })
  async getJoinRequests(
    @CurrentUser() user: any,
    @Args('groupId') groupId: string,
  ) {
    return this.groupService.getJoinRequests(user.id, groupId);
  }

  @Mutation(() => GroupActionResult, { name: 'handleJoinRequest' })
  async handleJoinRequest(
    @CurrentUser() user: any,
    @Args('requestId') requestId: string,
    @Args('action') action: string,
  ) {
    return this.groupService.handleJoinRequest(user.id, requestId, action as 'accept' | 'reject');
  }
}
