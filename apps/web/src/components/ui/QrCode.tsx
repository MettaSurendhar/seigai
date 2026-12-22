import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** QR code as inline SVG on white, so phones can scan it in light or dark mode. */
export function QrCode({ text, className = "" }: { text: string; className?: string }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }, [text]);
  return <div role="img" aria-label={`QR code for ${text}`} className={`rounded-xl bg-white p-2 ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
