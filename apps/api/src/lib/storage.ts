import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  ServerSideEncryption,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { env } from "../env.js";

export interface PresignedUpload {
  url: string;
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface PresignedDownload {
  url: string;
  expiresAt: Date;
}

export interface ObjectMetadata {
  contentLength: number;
  contentType: string | null;
}

export interface ObjectStorage {
  presignUpload(input: {
    key: string;
    contentType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<PresignedUpload>;
  presignDownload(input: {
    key: string;
    fileName: string;
    contentType: string;
    expiresInSeconds: number;
  }): Promise<PresignedDownload>;
  headObject(key: string): Promise<ObjectMetadata | null>;
  putObject(input: {
    key: string;
    body: string;
    contentType: string;
    encrypt?: boolean;
  }): Promise<void>;
  deleteObject(key: string): Promise<void>;
}

function sanitizeDispositionFileName(fileName: string): string {
  return fileName.replace(/["\r\n\\/]/g, "_");
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as {
    name?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };

  return (
    candidate.name === "NotFound" ||
    candidate.name === "NoSuchKey" ||
    candidate.Code === "NoSuchKey" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

export function createS3ObjectStorage(
  client: S3Client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }),
): ObjectStorage {
  return {
    async presignUpload({ key, contentType, sizeBytes, expiresInSeconds }) {
      const command = new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      });
      const url = await getSignedUrl(client, command, {
        expiresIn: expiresInSeconds,
        signableHeaders: new Set(["content-type"]),
      });

      return {
        url,
        headers: { "Content-Type": contentType },
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      };
    },

    async presignDownload({ key, fileName, contentType, expiresInSeconds }) {
      const command = new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: `attachment; filename="${sanitizeDispositionFileName(fileName)}"`,
      });
      const url = await getSignedUrl(client, command, { expiresIn: expiresInSeconds });

      return {
        url,
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      };
    },

    async headObject(key) {
      try {
        const head = await client.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));

        return {
          contentLength: head.ContentLength ?? 0,
          contentType: head.ContentType ?? null,
        };
      } catch (error) {
        if (isNotFound(error)) {
          return null;
        }

        throw error;
      }
    },

    async putObject({ key, body, contentType, encrypt }) {
      await client.send(
        new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: key,
          Body: body,
          ContentType: contentType,
          ...(encrypt ? { ServerSideEncryption: ServerSideEncryption.AES256 } : {}),
        }),
      );
    },

    async deleteObject(key) {
      await client.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    },
  };
}

export const objectStorage = createS3ObjectStorage();
