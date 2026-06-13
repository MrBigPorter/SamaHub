import { Field, ObjectType, Int } from '@nestjs/graphql';

@ObjectType()
export class PresignedUrlResponse {
  @Field()
  url!: string;

  @Field()
  key!: string;

  @Field({ nullable: true })
  cdnUrl?: string;

  @Field()
  isPrivate!: boolean;
}

@ObjectType()
export class FileRecord {
  @Field()
  id!: string;

  @Field()
  key!: string;

  @Field()
  module!: string;

  @Field()
  mimeType!: string;

  @Field(() => Int)
  size!: number;

  @Field({ nullable: true })
  cdnUrl?: string;

  @Field()
  createdAt!: Date;
}

@ObjectType()
export class UploadTokenResponse {
  @Field()
  token!: string;

  @Field()
  key!: string;

  @Field()
  url!: string;
}
