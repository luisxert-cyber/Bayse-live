import { DetailedError, Upload } from 'tus-js-client';
import { publicEnv } from '@/lib/env';
import { REPLAY_BUCKET } from '@/lib/video';

/** Send the MP4 directly to private storage in resumable chunks. */
export async function uploadReplay(file: File, accessToken: string, uploadKey: string, onProgress: (percent: number) => void) {
  const endpoint = new URL('/storage/v1/upload/resumable', publicEnv.supabaseUrl);
  if (/^[a-z0-9]+\.supabase\.co$/.test(endpoint.hostname)) {
    endpoint.hostname = endpoint.hostname.replace('.supabase.co', '.storage.supabase.co');
  }
  const metadata = { bucketName: REPLAY_BUCKET, objectName: `${crypto.randomUUID()}.mp4`, contentType: 'video/mp4' };
  const fingerprint = JSON.stringify([endpoint.href, REPLAY_BUCKET, uploadKey, file.name, file.size, file.lastModified]);
  return new Promise<string>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: endpoint.href,
      headers: { authorization: `Bearer ${accessToken}`, apikey: publicEnv.supabaseAnonKey },
      metadata,
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 1000, 3000, 5000],
      fingerprint: async () => fingerprint,
      removeFingerprintOnSuccess: true,
      onProgress: (sent, total) => onProgress(Math.round(sent / total * 100)),
      onSuccess: () => resolve(metadata.objectName),
      onError: (error) => reject(new Error(error instanceof DetailedError && error.originalResponse?.getStatus() === 413 ? 'too_large' : 'upload')),
    });
    void upload.findPreviousUploads().then(([previous]) => {
      if (previous?.metadata.objectName && /^[0-9a-f-]+\.mp4$/.test(previous.metadata.objectName)) {
        metadata.objectName = previous.metadata.objectName;
        upload.resumeFromPreviousUpload(previous);
      }
      upload.start();
    }).catch(reject);
  });
}
