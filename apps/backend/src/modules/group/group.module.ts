import { Module } from '@nestjs/common';
import { GroupService } from './application/group.service';
import { GroupResolver } from './application/group.resolver';

@Module({
  providers: [GroupService, GroupResolver],
  exports: [GroupService],
})
export class GroupModule {}
