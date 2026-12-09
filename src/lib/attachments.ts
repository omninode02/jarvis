import { supabase } from "@/integrations/supabase/client";

export type AttachmentKind = "upload" | "voice";

const BUCKETS: Record<AttachmentKind, string> = {
  upload: "assistant-uploads",
  voice: "voice-recordings",
};

export type StoredAttachment = {
  id: string;
  bucket: string;
  path: string;
  fileName: string;
};

/** Uploads a file into the signed-in user's private folder and records its metadata. */
export async function uploadAttachment(
  userId: string,
  file: File | Blob,
  kind: AttachmentKind = "upload",
  fileName?: string,
): Promise<StoredAttachment> {
  const bucket = BUCKETS[kind];
  const name = fileName ?? (file instanceof File ? file.name : `recording-${Date.now()}.webm`);
  const path = `${userId}/${crypto.randomUUID()}-${name.replace(/[^\w.-]+/g, "_")}`;

  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      user_id: userId,
      bucket,
      storage_path: path,
      file_name: name,
      mime_type: file.type || null,
      size_bytes: file.size,
      kind,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  return { id: data.id, bucket, path, fileName: name };
}

/** Short-lived signed URL for playing back or downloading a private file. */
export async function attachmentUrl(bucket: string, path: string, expiresIn = 3600) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function deleteAttachment(id: string, bucket: string, path: string) {
  await supabase.storage.from(bucket).remove([path]);
  await supabase.from("attachments").delete().eq("id", id);
}
