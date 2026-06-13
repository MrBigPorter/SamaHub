import {
  Injectable,
  Logger,
  BadRequestException,
  InternalServerErrorException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

export interface UploadTokenResult {
  url: string;
  key: string;
  cdnUrl: string | null;
  isPrivate: boolean;
}

export interface FileInfo {
  key: string;
  bucket: string;
  mimeType: string;
  size: number;
  publicUrl: string;
  module: string;
  originalName: string;
}

@Injectable()
export class FileService {
  private readonly logger = new Logger(FileService.name);

  // Storage mode: r2 | s3 | dual
  private readonly storageMode: string;

  // R2 Client (always created — at least as fallback/backup)
  private readonly r2Client: S3Client;
  private readonly r2PublicBucket: string;
  private readonly r2PrivateBucket: string;
  private readonly r2PublicDomain: string;

  // S3 Client (created only in s3 or dual mode)
  private s3Client!: S3Client;
  private readonly s3PublicBucket: string;
  private readonly s3PrivateBucket: string;
  private readonly s3PublicDomain: string;
  private readonly s3Region: string;

  // Backward compatibility: custom S3-compatible endpoint (MinIO, DigitalOcean Spaces)
  private readonly s3Endpoint: string | undefined;

  constructor(private readonly configService: ConfigService) {
    // 1. Storage mode
    this.storageMode = this.configService.get<string>('STORAGE_MODE', 'r2');

    // 2. R2 Client (always created — required even in s3/dual mode for backup)
    const r2AccountId = this.configService.get<string>('CF_R2_ACCOUNT_ID', '');
    const r2AccessKeyId = this.configService.get<string>(
      'CF_R2_ACCESS_KEY_ID',
      '',
    );
    const r2SecretAccessKey = this.configService.get<string>(
      'CF_R2_SECRET_ACCESS_KEY',
      '',
    );
    this.r2Client = new S3Client({
      region: 'auto',
      ...(r2AccountId
        ? { endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com` }
        : {}),
      ...(r2AccessKeyId && r2SecretAccessKey
        ? { credentials: { accessKeyId: r2AccessKeyId, secretAccessKey: r2SecretAccessKey } }
        : {}),
    });
    this.r2PublicBucket = this.configService.get<string>(
      'R2_BUCKET_PUBLIC',
      'samahub-images',
    );
    this.r2PrivateBucket = this.configService.get<string>(
      'R2_BUCKET_PRIVATE',
      'samahub-private',
    );
    this.r2PublicDomain = this.configService.get<string>(
      'CF_R2_PUBLIC_DOMAIN',
      '',
    );

    // 3. S3 Client (s3 or dual mode only)
    this.s3Region = this.configService.get<string>('S3_REGION', 'ap-southeast-1');
    this.s3PublicBucket = this.configService.get<string>(
      'S3_BUCKET_PUBLIC',
      'samahub-images-prod',
    );
    this.s3PrivateBucket = this.configService.get<string>(
      'S3_BUCKET_PRIVATE',
      'samahub-private-prod',
    );
    this.s3PublicDomain = this.configService.get<string>(
      'S3_PUBLIC_DOMAIN',
      '',
    );
    this.s3Endpoint = this.configService.get<string>('S3_ENDPOINT');

    if (this.storageMode === 's3' || this.storageMode === 'dual') {
      const accessKeyId = this.configService.get<string>(
        'S3_ACCESS_KEY_ID',
        '',
      );
      const secretAccessKey = this.configService.get<string>(
        'S3_SECRET_ACCESS_KEY',
        '',
      );

      this.s3Client = new S3Client({
        region: this.s3Region,
        ...(accessKeyId && secretAccessKey
          ? { credentials: { accessKeyId, secretAccessKey } }
          : {}),
        ...(this.s3Endpoint
          ? { endpoint: this.s3Endpoint, forcePathStyle: true }
          : {}),
      });
    }

    this.logger.log(
      `FileService initialized — storageMode=${this.storageMode}`,
    );
  }

  // ─── Private Helpers ──────────────────────────────────────

  /** Return the primary S3Client based on current storage mode */
  private getActiveClient(): S3Client {
    if (this.storageMode === 'r2') return this.r2Client;
    return this.s3Client; // s3 or dual mode use S3 as primary
  }

  /** Return the primary public domain based on current storage mode */
  private getActiveDomain(): string {
    if (this.storageMode === 'r2') return this.r2PublicDomain;
    return this.s3PublicDomain; // s3/dual mode use CloudFront
  }

  /**
   * Determine bucket config (public/private) based on module.
   * Private modules: ticket, kyc, contract — require signed URLs.
   */
  private getBucketConfig(module: string): {
    bucket: string;
    isPrivate: boolean;
  } {
    const privateModules = ['ticket', 'kyc', 'contract'];
    const isPrivate = privateModules.includes(module);

    if (this.storageMode === 'r2') {
      return {
        bucket: isPrivate ? this.r2PrivateBucket : this.r2PublicBucket,
        isPrivate,
      };
    }
    // s3 or dual mode: primary storage is S3
    return {
      bucket: isPrivate ? this.s3PrivateBucket : this.s3PublicBucket,
      isPrivate,
    };
  }

  /**
   * Assert that the given key is owned by the user (for private modules).
   * Key format is expected to be: uploads/{module}/{userId}/{file}
   */
  private assertOwnedKey(key: string, module: string, userId: string) {
    const normalized = (key || '').replace(/^\/+/, '');
    const allowedPrefixes = [`uploads/${module}/${userId}/`];
    const ok = allowedPrefixes.some((p) => normalized.startsWith(p));
    if (!ok) {
      throw new ConflictException('File key not owned by current user');
    }
  }

  /**
   * Internal method to upload a buffer/file.
   * - r2  mode: writes only to R2
   * - s3  mode: writes only to S3
   * - dual mode: writes to S3 (primary) + R2 (backup)
   */
  private async internalPutToS3(
    body: Buffer | Uint8Array | Blob | string,
    key: string,
    bucket: string,
    contentType: string,
  ) {
    const activeClient = this.getActiveClient();
    const putCommand = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    });

    try {
      await activeClient.send(putCommand);
      this.logger.log(`File uploaded successfully to ${bucket}/${key}`);
    } catch (error) {
      this.logger.error('Internal Upload Error', error);
      throw new InternalServerErrorException('Internal Upload Error');
    }

    // Dual mode: sync to R2 as backup (non-blocking)
    if (this.storageMode === 'dual') {
      try {
        const r2Bucket =
          bucket === this.s3PublicBucket
            ? this.r2PublicBucket
            : this.r2PrivateBucket;
        await this.r2Client.send(
          new PutObjectCommand({
            Bucket: r2Bucket,
            Key: key,
            Body: body,
            ContentType: contentType,
          }),
        );
        this.logger.log(`Dual: Synced to R2 ${r2Bucket}/${key}`);
      } catch (r2Error) {
        // Dual-write failure does not block the main flow
        this.logger.warn(`Dual: Failed to sync to R2 — ${String(r2Error)}`);
      }
    }
  }

  // ─── Public API ───────────────────────────────────────────

  /**
   * Generate a presigned URL for client-side upload.
   * The client PUTs directly to this URL without exposing credentials.
   */
  async generatePresignedUrl(
    userId: string,
    fileName: string,
    mimeType: string,
    module: string = 'common',
  ): Promise<UploadTokenResult> {
    if (!fileName || !mimeType) {
      throw new BadRequestException('fileName and mimeType are required');
    }

    const allowedModules = ['avatar', 'message', 'group', 'post', 'ticket', 'kyc', 'common'];
    if (!allowedModules.includes(module)) {
      throw new BadRequestException(
        `Invalid module "${module}". Allowed: ${allowedModules.join(', ')}`,
      );
    }

    const { bucket, isPrivate } = this.getBucketConfig(module);

    // Generate unique key: uploads/{module}/{userId}/{uuid}_{sanitizedName}
    const ext = fileName.split('.').pop() || '';
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const key = `uploads/${module}/${userId}/${uuidv4()}_${sanitizedName}`;

    try {
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: mimeType,
      });

      const presignedUrl = await getSignedUrl(this.getActiveClient(), command, {
        expiresIn: 600, // 10 minutes
      });

      // Public modules: return permanent CDN URL
      let cdnUrl: string | null = null;
      if (!isPrivate) {
        const domain = this.getActiveDomain().replace(/\/$/, '');
        if (domain) {
          cdnUrl = `${domain}/${key}`;
        }
      }

      return {
        url: presignedUrl,
        key,
        cdnUrl,
        isPrivate,
      };
    } catch (error) {
      this.logger.error(
        `Failed to generate presigned URL: ${(error as Error).message}`,
      );
      throw new InternalServerErrorException(
        'Failed to generate upload presigned URL',
      );
    }
  }

  /**
   * Confirm that a file was uploaded to S3/R2 and return its metadata.
   */
  async confirmUpload(
    key: string,
    module: string,
    userId?: string,
  ): Promise<FileInfo> {
    if (!key || !module) {
      throw new BadRequestException('key and module are required');
    }

    const { bucket, isPrivate } = this.getBucketConfig(module);

    // For private modules, verify key ownership
    if (isPrivate && userId) {
      this.assertOwnedKey(key, module, userId);
    }

    try {
      const command = new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      });

      const headResult = await this.getActiveClient().send(command);

      // Build public URL
      let publicUrl: string;
      if (!isPrivate) {
        const domain = this.getActiveDomain().replace(/\/$/, '');
        publicUrl = domain ? `${domain}/${key}` : `${this.getPublicUrlBase()}/${key}`;
      } else {
        // Private files: return a signed GET URL
        publicUrl = await this.getDownloadUrl(key, module, userId);
      }

      return {
        key,
        bucket,
        mimeType: headResult.ContentType || 'application/octet-stream',
        size: headResult.ContentLength || 0,
        publicUrl,
        module,
        originalName: key.split('_').slice(1).join('_') || key,
      };
    } catch (error) {
      this.logger.warn(
        `File not found in storage: ${key} — ${(error as Error).message}`,
      );
      throw new BadRequestException(
        `File not found at key: ${key}. Did the upload complete?`,
      );
    }
  }

  /**
   * Generate a download/view URL.
   * - Public modules: return permanent CDN URL
   * - Private modules: return a time-limited signed GET URL
   */
  async getDownloadUrl(
    key: string,
    module: string = 'common',
    userId?: string,
  ): Promise<string> {
    if (!key) {
      throw new BadRequestException('key is required');
    }

    // Compat: if key is already a full URL, return as-is
    if (key.startsWith('http')) return key;

    const normalized = key.replace(/^\/+/, '');
    const { bucket, isPrivate } = this.getBucketConfig(module);

    if (!isPrivate) {
      const domain = this.getActiveDomain().replace(/\/$/, '');
      if (domain) {
        return `${domain}/${normalized}`;
      }
      // Fallback to raw S3 URL if no CDN domain configured
      return `${this.getPublicUrlBase()}/${normalized}`;
    }

    // Private module: check ownership
    if (userId) {
      this.assertOwnedKey(normalized, module, userId);
    }

    // Generate a 5-minute signed GET URL
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });

    try {
      return await getSignedUrl(this.getActiveClient(), command, {
        expiresIn: 300, // 5 minutes
      });
    } catch (error) {
      this.logger.error(
        `Failed to generate download URL for key: ${key}`,
        error,
      );
      throw new InternalServerErrorException(
        'Failed to generate download URL',
      );
    }
  }

  /**
   * Backward-compatible alias: getUploadToken → generatePresignedUrl
   * @deprecated Use generatePresignedUrl instead.
   */
  async getUploadToken(
    module: string,
    fileName: string,
    mimeType: string,
  ): Promise<{ presignedUrl: string; key: string; publicUrl: string }> {
    const result = await this.generatePresignedUrl(
      'anonymous',
      fileName,
      mimeType,
      module,
    );
    return {
      presignedUrl: result.url,
      key: result.key,
      publicUrl: result.cdnUrl || result.url,
    };
  }

  /**
   * Get file size from storage without downloading.
   */
  async getFileSize(
    key: string,
    module: string = 'common',
  ): Promise<number> {
    const { bucket } = this.getBucketConfig(module);
    try {
      const command = new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      });
      const response = await this.getActiveClient().send(command);
      return response.ContentLength ?? 0;
    } catch (error) {
      this.logger.warn(
        `Failed to get file size for ${bucket}/${key}: ${String(error)}`,
      );
      return 0;
    }
  }

  /**
   * Get file buffer from storage.
   */
  async getFileBuffer(
    key: string,
    module: string = 'common',
    userId?: string,
  ): Promise<Buffer> {
    const { bucket, isPrivate } = this.getBucketConfig(module);
    if (isPrivate && userId) {
      this.assertOwnedKey(key, module, userId);
    }

    try {
      const command = new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      });
      const response = await this.getActiveClient().send(command);
      return Buffer.from(await response.Body!.transformToByteArray());
    } catch (error) {
      this.logger.error(
        `Failed to get file buffer for ${bucket}/${key}: ${String(error)}`,
      );
      throw new InternalServerErrorException('Failed to get file buffer');
    }
  }

  /**
   * Upload a buffer directly to storage.
   */
  async uploadBuffer(
    key: string,
    buffer: Buffer,
    mimeType: string,
    module: string = 'common',
  ) {
    const { bucket } = this.getBucketConfig(module);
    await this.internalPutToS3(buffer, key, bucket, mimeType);
    return { key };
  }

  /**
   * Upload a file to the public bucket (backward compatibility).
   */
  async uploadToPublicBucket(
    key: string,
    buffer: Buffer,
    mimeType: string,
  ) {
    const bucket =
      this.storageMode === 'r2'
        ? this.r2PublicBucket
        : this.s3PublicBucket;
    await this.internalPutToS3(buffer, key, bucket, mimeType);
  }

  /** Build a fallback public URL base (no CDN) */
  private getPublicUrlBase(): string {
    if (this.s3Endpoint) {
      return `${this.s3Endpoint}/${this.s3PublicBucket}`;
    }
    return `https://${this.s3PublicBucket}.s3.${this.s3Region}.amazonaws.com`;
  }
}
