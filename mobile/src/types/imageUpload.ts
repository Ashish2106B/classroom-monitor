import type { SessionImage } from './domain';

export type ImageUploadState = {
  status: 'selected' | 'validating' | 'uploading' | 'uploaded' | 'failed';
  message: string | null;
  diagnosticMessage?: string | null;
  image: SessionImage | null;
};
