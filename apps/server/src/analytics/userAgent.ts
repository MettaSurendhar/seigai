import type { DeviceInfo } from "@signstage/shared";

/** Coarse device facts from a User-Agent string. The full string is never stored. */
export function parseUserAgent(ua = ""): DeviceInfo {
  const s = ua.toLowerCase();
  const ipad = s.includes("ipad") || (s.includes("macintosh") && s.includes("mobile/"));
  const tablet = ipad || (s.includes("android") && !s.includes("mobile")) || s.includes("tablet");
  const mobile = !tablet && /mobi|iphone|ipod|android/.test(s);
  const os = /iphone|ipad|ipod/.test(s) || ipad ? "iOS"
    : s.includes("android") ? "Android"
    : s.includes("windows") ? "Windows"
    : s.includes("cros") ? "ChromeOS"
    : s.includes("mac os") || s.includes("macintosh") ? "macOS"
    : s.includes("linux") ? "Linux"
    : "Other";
  const browser = s.includes("edg/") ? "Edge"
    : s.includes("samsungbrowser") ? "Samsung Internet"
    : s.includes("opr/") || s.includes("opera") ? "Opera"
    : s.includes("firefox") || s.includes("fxios") ? "Firefox"
    : s.includes("crios") || s.includes("chrome") ? "Chrome"
    : s.includes("safari") ? "Safari"
    : "Other";
  return { type: tablet ? "tablet" : mobile ? "mobile" : "desktop", os, browser };
}
