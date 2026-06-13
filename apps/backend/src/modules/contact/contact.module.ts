import { Module } from '@nestjs/common';
import { ContactService } from './application/contact.service';
import { ContactResolver } from './application/contact.resolver';

@Module({
  providers: [ContactService, ContactResolver],
  exports: [ContactService],
})
export class ContactModule {}
