import { Args, Mutation, Query, Resolver, Context } from '@nestjs/graphql';
import { FileService } from './file.service';
import { PresignedUrlResponse, FileRecord, UploadTokenResponse } from './file.dto';

@Resolver()
export class FileResolver {
  constructor(private readonly fileService: FileService) {}

  /**
   * Generate a presigned URL for client-side file upload.
   * Returns: { url, key, cdnUrl, isPrivate }
   */
  @Query(() => PresignedUrlResponse, { name: 'generatePresignedUrl' })
  async generatePresignedUrl(
    @Args('module') module: string,
    @Args('fileName') fileName: string,
    @Args('mimeType') mimeType: string,
    @Context() context: any,
  ) {
    const userId =
      context?.req?.user?.id || context?.req?.user?.sub || 'anonymous';
    return this.fileService.generatePresignedUrl(
      userId,
      fileName,
      mimeType,
      module,
    );
  }

  /**
   * Confirm a file upload by checking its existence in storage.
   */
  @Mutation(() => FileRecord, { name: 'confirmUpload' })
  async confirmUpload(
    @Args('key') key: string,
    @Args('module') module: string,
    @Context() context: any,
  ) {
    const userId =
      context?.req?.user?.id || context?.req?.user?.sub || undefined;
    return this.fileService.confirmUpload(key, module, userId);
  }

  /**
   * Get a download/view URL for a stored file.
   * - Public modules: returns permanent CDN URL
   * - Private modules: returns a temporary signed URL (5 min)
   */
  @Query(() => String, { name: 'getDownloadUrl' })
  async getDownloadUrl(
    @Args('key') key: string,
    @Args('module', { defaultValue: 'common' }) module: string,
    @Context() context: any,
  ) {
    const userId =
      context?.req?.user?.id || context?.req?.user?.sub || undefined;
    return this.fileService.getDownloadUrl(key, module, userId);
  }

  /**
   * Get file size without downloading.
   */
  @Query(() => Number, { name: 'fileSize' })
  async getFileSize(
    @Args('key') key: string,
    @Args('module', { defaultValue: 'common' }) module: string,
  ) {
    return this.fileService.getFileSize(key, module);
  }

  // ─── Legacy / Backward Compatible ───────────────────────

  /**
   * @deprecated Use generatePresignedUrl instead.
   */
  @Query(() => UploadTokenResponse, { name: 'uploadToken' })
  async getUploadToken(
    @Args('module') module: string,
    @Args('fileName') fileName: string,
    @Args('mimeType') mimeType: string,
  ) {
    return this.fileService.getUploadToken(module, fileName, mimeType);
  }
}
