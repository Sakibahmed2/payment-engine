import { readFile } from "fs/promises";

type UploadableFile = {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
};

type MediaStorageUploadData = {
  id?: string;
  originalName?: string;
  mimeType?: string;
  path?: string;
  url?: string;
  size?: number;
  provider?: string;
  createdAt?: string;
};

const buildUploadUrl = (folder?: string): string => {
  const baseUrl = String(process.env.MEDIA_STORAGE_API_URL || "").replace(
    /\/+$/,
    "",
  );
  if (!baseUrl) {
    throw new Error(
      "MEDIA_STORAGE_API_URL is missing. Set it in .env before uploading media",
    );
  }

  const rawUploadPath = String(
    process.env.MEDIA_STORAGE_UPLOAD_PATH || "/api/v1/upload",
  ).trim();
  const uploadPath = rawUploadPath.startsWith("/")
    ? rawUploadPath
    : `/${rawUploadPath}`;

  const url = new URL(`${baseUrl}${uploadPath}`);
  if (folder?.trim()) {
    url.searchParams.set("folder", folder.trim());
  }
  return url.toString();
};

const assertMediaStorageConfig = (): { clientKey: string; apiKey: string } => {
  const clientKey = String(process.env.MEDIA_STORAGE_CLIENT || "").trim();
  const apiKey = String(process.env.MEDIA_STORAGE_SECRET || "").trim();

  if (!clientKey || !apiKey) {
    throw new Error(
      "Media storage credentials are missing. Set MEDIA_STORAGE_CLIENT and MEDIA_STORAGE_SECRET in .env",
    );
  }

  return { clientKey, apiKey };
};

const parseJsonSafe = async (response: Response): Promise<any> => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

export const uploadImageToMediaStorage = async (
  file: UploadableFile,
  folder = "manual-payments",
): Promise<MediaStorageUploadData> => {
  if (!file?.buffer?.length) {
    throw new Error("Uploaded screenshot is empty");
  }

  const mimeType = String(file.mimetype || "").toLowerCase();
  if (!mimeType.startsWith("image/")) {
    throw new Error("Screenshot must be an image file");
  }

  const { clientKey, apiKey } = assertMediaStorageConfig();
  const url = buildUploadUrl(folder);

  const formData = new FormData();
  const safeName = (file.originalname || "manual-proof-image").trim();
  const blob = new Blob([file.buffer as any], {
    type: mimeType || "application/octet-stream",
  });
  formData.append("file", blob, safeName);
  formData.append("folder", folder);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "x-client-key": clientKey,
      "x-api-key": apiKey,
    },
    body: formData,
    signal: AbortSignal.timeout(15000),
  });

  const payload = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(
      payload?.message ||
        `Failed to upload screenshot (media service responded with ${response.status})`,
    );
  }

  if (!payload?.success || !payload?.data?.url) {
    throw new Error("Media storage response did not include a valid file URL");
  }

  return payload.data as MediaStorageUploadData;
};

export const uploadImagePathToMediaStorage = async (
  filePath: string,
  options?: {
    originalname?: string;
    mimetype?: string;
    folder?: string;
  },
): Promise<MediaStorageUploadData> => {
  const buffer = await readFile(filePath);
  return uploadImageToMediaStorage(
    {
      buffer,
      originalname: options?.originalname,
      mimetype: options?.mimetype,
      size: buffer.length,
    },
    options?.folder || "manual-payments",
  );
};
