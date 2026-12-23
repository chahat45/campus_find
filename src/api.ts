import type { User } from "./types";
export const session = () => {
  try {
    return JSON.parse(
      sessionStorage.getItem("campusfind.session") || "null",
    ) as User | null;
  } catch {
    return null;
  }
};
export function storeSession(user: User | null) {
  if (user) sessionStorage.setItem("campusfind.session", JSON.stringify(user));
  else sessionStorage.removeItem("campusfind.session");
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const user = session();
  const headers = new Headers(options.headers);
  if (user?.token) headers.set("Authorization", "Bearer " + user.token);
  if (options.body) headers.set("Content-Type", "application/json");
  const r = await fetch("/api" + path, { ...options, headers });
  const data = await r
    .json()
    .catch(() => ({ message: "Unexpected server response." }));
  if (!r.ok) {
    if (r.status === 401 && user) {
      storeSession(null);
      window.dispatchEvent(new Event("campusfind:logout"));
    }
    throw new Error(data.message || "Request failed.");
  }
  return data as T;
}
export const send = (method: string, data?: unknown): RequestInit => ({
  method,
  ...(data === undefined ? {} : { body: JSON.stringify(data) }),
});
export async function encodeImage(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Choose a JPG, PNG or WEBP image.");
  if (file.size > 15 * 1024 * 1024)
    throw new Error("Choose an image under 15 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image conversion unavailable.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.65, 0.45, 0.25]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length < 930000) return data;
    }
    throw new Error("Image is too large after compression.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
