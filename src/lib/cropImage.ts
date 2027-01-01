import { Platform } from "react-native";
import type { PageData } from "./backend";
import type { Rect } from "../../supabase/functions/_shared/types.ts";

/**
 * Crop the exact normalized rectangle (0..1) from a slide/page image into a crisp JPEG data URI
 * so Snip-to-Ask sends the actual graph/diagram/formula pixels directly to Vision AI!
 */
export async function cropPageRegion(image: PageData["image"], rect: Rect): Promise<string | undefined> {
  if (Platform.OS !== "web" || typeof document === "undefined") return undefined;

  let src = "";
  if (typeof image === "object" && image && "uri" in image) {
    src = image.uri;
  } else if (typeof image === "string") {
    src = image;
  } else if (typeof image === "number") {
    // Expo web bundled assets sometimes resolve via Image.resolveAssetSource or asset registry
    try {
      const rn = require("react-native") as { Image?: { resolveAssetSource?: (s: number) => { uri?: string } } };
      src = rn.Image?.resolveAssetSource?.(image)?.uri ?? "";
    } catch {
      src = "";
    }
  }
  if (!src) return undefined;

  return new Promise((resolve) => {
    try {
      const img = new window.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const iw = img.naturalWidth || img.width;
          const ih = img.naturalHeight || img.height;
          if (!iw || !ih) return resolve(undefined);

          const sx = Math.max(0, Math.floor(rect.x * iw));
          const sy = Math.max(0, Math.floor(rect.y * ih));
          const sw = Math.max(24, Math.min(iw - sx, Math.ceil(rect.w * iw)));
          const sh = Math.max(24, Math.min(ih - sy, Math.ceil(rect.h * ih)));

          // Keep output crisp (~880px max edge) while tiny enough for instant Vision upload
          const maxDim = 880;
          const scale = Math.min(2, maxDim / Math.max(sw, sh));
          const cw = Math.max(48, Math.round(sw * scale));
          const ch = Math.max(48, Math.round(sh * scale));

          const canvas = document.createElement("canvas");
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(undefined);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
          resolve(canvas.toDataURL("image/jpeg", 0.88));
        } catch {
          resolve(undefined);
        }
      };
      img.onerror = () => resolve(undefined);
      img.src = src;
    } catch {
      resolve(undefined);
    }
  });
}
