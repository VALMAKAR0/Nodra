import { Capacitor } from "@capacitor/core";

const native = () => Capacitor.isNativePlatform();

export async function blobToBase64(b: Blob): Promise<string> {
  const url: string = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
  return url.slice(url.indexOf(",") + 1);
}

export function base64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export type Saved = { where: string; uri?: string } | null;

// Im Browser: normaler Download. In der App: in „Dokumente/Nodra“ speichern, sonst über Teilen anbieten.
export async function saveFile(blob: Blob, name: string): Promise<Saved> {
  if (!native()) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return { where: "Downloads" };
  }
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const data = await blobToBase64(blob);
  try {
    const r = await Filesystem.writeFile({ path: `Nodra/${name}`, data, directory: Directory.Documents, recursive: true });
    return { where: "Dokumente/Nodra", uri: r.uri };
  } catch {
    const r = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
    await shareUri(r.uri, name);
    return { where: "Teilen", uri: r.uri };
  }
}

export async function shareUri(uri: string, title: string) {
  const { Share } = await import("@capacitor/share");
  await Share.share({ title, files: [uri], dialogTitle: title });
}

export async function shareFile(blob: Blob, name: string) {
  if (!native()) {
    await saveFile(blob, name);
    return;
  }
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const r = await Filesystem.writeFile({ path: name, data: await blobToBase64(blob), directory: Directory.Cache });
  await shareUri(r.uri, name);
}

export const canShare = () => native();
