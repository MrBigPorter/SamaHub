import { Field, ObjectType, Int } from '@nestjs/graphql';

@ObjectType()
export class Group {
  @Field()
  id!: string;

  @Field()
  name!: string;

  @Field({ nullable: true })
  avatar?: string;

  @Field({ nullable: true })
  announcement?: string;

  @Field()
  ownerId!: string;

  @Field(() => Int)
  memberCount!: number;

  @Field()
  createdAt!: Date;

  @Field()
  updatedAt!: Date;
}

@ObjectType()
export class GroupActionResult {
  @Field()
  success!: boolean;

  @Field({ nullable: true })
  message?: string;
}

@ObjectType()
export class GroupJoinRequest {
  @Field()
  id!: string;

  @Field()
  groupId!: string;

  @Field()
  userId!: string;

  @Field({ nullable: true })
  reason?: string;

  @Field()
  status!: string;

  @Field()
  createdAt!: Date;
}
