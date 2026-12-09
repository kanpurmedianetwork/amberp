import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import fs from 'fs';
import { config } from '../config';

export class R2Service {
  private static client: S3Client | null = null;
  private static isInitialized = false;
  private static activeEndpoint = '';
  public static lastError = '';
  private static lastError = '';

  public static getLastError(): string {
    return this.lastError;
  }

  public static isConfigured(): boolean {
    return Boolean(config.r2AccountId && config.r2AccessKeyId && config.r2SecretAccessKey);
  }

  private static resolveEndpoint(): string {
    const explicit = (config.r2Endpoint || '').trim().replace(/\/+$/, '');
    if (explicit) return explicit;
    return `https://${config.r2AccountId}.r2.cloudflarestorage.com`;
  }

  private static buildClient(endpoint: string): S3Client {
    return new S3Client({
      region: 'auto',
      endpoint,
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: config.r2AccessKeyId.trim(),
        secretAccessKey: config.r2SecretAccessKey.trim(),
      },
    });
  }

  private static getClient(): S3Client | null {
    if (this.isInitialized) return this.client;

    if (this.isConfigured()) {
      try {
        this.activeEndpoint = this.resolveEndpoint();
        this.client = this.buildClient(this.activeEndpoint);
        console.log(`[R2 Storage] Connected to Cloudflare R2 (Bucket: ${config.r2BucketName}, Endpoint: ${this.activeEndpoint})`);
      } catch (err: any) {
        console.warn('[R2 Storage] Failed to initialize Cloudflare R2:', err.message);
      }
    } else {
      console.log('[R2 Storage] Cloudflare R2 credentials not set in .env. Falling back to local disk storage.');
    }

    this.isInitialized = true;
    return this.client;
  }

  public static async uploadBuffer(
    fileBuffer: Buffer,
    destinationKey: string,
    contentType: string = 'application/pdf'
  ): Promise<string | null> {
    let s3 = this.getClient();
    if (!s3 || !config.r2BucketName || !fileBuffer || fileBuffer.length === 0) {
      return null;
    }

    const command = new PutObjectCommand({
      Bucket: config.r2BucketName,
      Key: destinationKey,
      Body: fileBuffer,
      ContentType: contentType,
    });

    try {
      this.lastError = '';
      await s3.send(command);
    } catch (err: any) {
      const isNoSuchBucket =
        err?.name === 'NoSuchBucket' ||
        err?.Code === 'NoSuchBucket' ||
        /NoSuchBucket/i.test(String(err?.message || ''));
      const euEndpoint = `https://${config.r2AccountId}.eu.r2.cloudflarestorage.com`;
      if (isNoSuchBucket && !config.r2Endpoint && this.activeEndpoint !== euEndpoint) {
        try {
          this.activeEndpoint = euEndpoint;
          this.client = this.buildClient(euEndpoint);
          s3 = this.client;
          await s3.send(command);
        } catch (retryErr: any) {
          this.lastError = `${retryErr?.name || 'Error'}: ${retryErr?.message || 'R2 EU upload failed'}`;
          console.warn(`[R2 Storage] Error uploading ${destinationKey} to Cloudflare R2 (EU):`, retryErr.message);
          return null;
        }
      } else {
        this.lastError = `${err?.name || 'Error'}: ${err?.message || 'R2 upload failed'} (endpoint=${this.activeEndpoint}, bucket=${config.r2BucketName})`;
        console.warn(`[R2 Storage] Error uploading ${destinationKey} to Cloudflare R2:`, err.message);
        return null;
      }
    }

    console.log(`[R2 Storage] Successfully uploaded ${destinationKey} to Cloudflare R2 bucket: ${config.r2BucketName}`);

    if (config.r2PublicUrl) {
      const cleanBase = config.r2PublicUrl.replace(/\/+$/, '');
      return `${cleanBase}/${destinationKey}`;
    }

    return `https://${config.r2BucketName}.${config.r2AccountId}.r2.cloudflarestorage.com/${destinationKey}`;
  }

  public static async uploadFile(
    localFilePath: string,
    destinationKey: string,
    contentType: string = 'application/pdf'
  ): Promise<string | null> {
    if (!fs.existsSync(localFilePath)) {
      console.warn(`[R2 Storage] File not found at path: ${localFilePath}`);
      return null;
    }
    const fileBuffer = fs.readFileSync(localFilePath);
    return this.uploadBuffer(fileBuffer, destinationKey, contentType);
  }
}
