import { getSupabase } from "./supabase";
import { uid } from "./format";

const DEMO_LIMIT = 400 * 1024;

/** Returns a value to store in expenses.receipt_url: a storage path (Supabase) or a data URL (demo). */
export async function saveReceipt(file: File): Promise<string> {
  const sb = getSupabase();
  if (sb) {
    const ext = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "bin";
    const path = `${new Date().getFullYear()}/${uid()}.${ext}`;
    const { error } = await sb.storage.from("receipts").upload(path, file, { contentType: file.type });
    if (error) throw new Error(`Receipt upload failed: ${error.message}`);
    return path;
  }
  if (file.size > DEMO_LIMIT) throw new Error("In demo mode receipts must be under 400 KB. Connect Supabase to store larger files.");
  return await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("Could not read that file."));
    r.readAsDataURL(file);
  });
}

export async function receiptHref(value: string): Promise<string | null> {
  if (value.startsWith("data:")) return value;
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.storage.from("receipts").createSignedUrl(value, 60 * 10);
  return data?.signedUrl ?? null;
}
