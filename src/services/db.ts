import { imageType } from "./media";
import "react-native-url-polyfill/auto";
import { createClient, processLock } from "@supabase/supabase-js";
import * as Secure from "expo-secure-store";
import * as Picker from "expo-image-picker";
import { AppState } from "react-native";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(
  url?.startsWith("https://") && key?.startsWith("sb_publishable_"),
);
const volatile = new Map<string, string>();
let remember = true;
export function rememberSession(enabled: boolean) {
  remember = enabled;
}
export const db = createClient(
  url || "https://placeholder.supabase.co",
  key || "unset",
  {
    auth: {
      storage: {
        getItem: async (k: string) =>
          volatile.get(k) ?? (remember ? await Secure.getItemAsync(k) : null),
        setItem: async (k: string, v: string) => {
          if (remember) {
            volatile.delete(k);
            await Secure.setItemAsync(k, v);
          } else {
            volatile.set(k, v);
            await Secure.deleteItemAsync(k);
          }
        },
        removeItem: async (k: string) => {
          volatile.delete(k);
          await Secure.deleteItemAsync(k);
        },
      },
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  },
);
AppState.addEventListener("change", (s) =>
  s === "active" ? db.auth.startAutoRefresh() : db.auth.stopAutoRefresh(),
);
export async function result(q: PromiseLike<any>) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
export type Draft = { uri: string; path: string; save: () => Promise<string> };
export function saveImage(image: Draft | string) {
  return typeof image === "string" ? Promise.resolve(image) : image.save();
}
let selecting = false;
export async function pickImage(
  bucket: string,
  uid: string,
): Promise<Draft | undefined> {
  if (selecting) return;
  selecting = true;
  try {
    const pick = await Picker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
      allowsEditing: false,
    });
    if (pick.canceled) return;
    const a = pick.assets[0],
      limit = bucket === "charts" ? 16 : 5;
    const checkSize = (bytes: number) => {
      if (bytes > limit * 1024 * 1024)
        throw Error("Choose an image up to " + limit + " MB.");
    };
    checkSize(a.fileSize ?? 0);
    const file = await (await fetch(a.uri)).arrayBuffer();
    checkSize(file.byteLength);
    const contentType = imageType(file);
    const path =
      uid +
      "/" +
      Date.now() +
      "-" +
      Math.random().toString(36).slice(2) +
      "." +
      contentType.slice(6);
    let attempted = false;
    async function send() {
      const retry = attempted;
      attempted = true;
      const { error } = await db.storage
        .from(bucket)
        .upload(path, file, { contentType, upsert: false });
      // A timeout can hide a successful first write. Never rely on file size alone.
      if (
        retry &&
        error &&
        (String((error as { statusCode?: string }).statusCode) === "409" ||
          error.message.includes("already exists"))
      ) {
        const { data } = await db.storage
          .from(bucket)
          .createSignedUrl(path, 60);
        if (data?.signedUrl) {
          const response = await fetch(data.signedUrl);
          if (response.ok) {
            const remote = new Uint8Array(await response.arrayBuffer());
            if (
              remote.length === file.byteLength &&
              new Uint8Array(file).every((byte, i) => remote[i] === byte)
            )
              return path;
          }
        }
      }
      if (error)
        throw Error(
          "Upload failed. Check your connection and access, then try again.",
        );
      return path;
    }
    // Keep one destination even if an upload or the subsequent DB write is retried.
    let pending: Promise<string> | undefined;
    return {
      uri: a.uri,
      path,
      save: () =>
        (pending ??= send().catch((error) => {
          pending = undefined;
          throw error;
        })),
    };
  } finally {
    selecting = false;
  }
}
export async function upload(bucket: string, uid: string) {
  const draft = await pickImage(bucket, uid);
  return draft?.save();
}

export async function googleEnabled() {
  if (!configured || !key) return false;
  const response = await fetch(url + "/auth/v1/settings", {
    headers: { apikey: key },
  });
  return response.ok && (await response.json()).external?.google === true;
}
