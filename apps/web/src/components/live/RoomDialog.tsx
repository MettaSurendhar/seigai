import { forwardRef, useMemo } from "react";
import qrcode from "qrcode-generator";

/** Room code, link and QR code for the audience. Esc closes it (native dialog). */
export const RoomDialog = forwardRef<HTMLDialogElement, { roomCode: string }>(function RoomDialog({ roomCode }, ref) {
  const link = `${location.origin}/r/${roomCode}`;
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }, [link]);
  return (
    <dialog ref={ref} aria-labelledby="room-dialog-title" className="m-auto rounded-xl bg-white p-6 text-stone-900 backdrop:bg-black/70">
      <h2 id="room-dialog-title" className="text-2xl font-bold">Audience link</h2>
      <p className="my-2 text-5xl font-bold tracking-widest">{roomCode}</p>
      <div role="img" aria-label={`QR code for ${link}`} className="mx-auto w-72" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="my-3 break-all text-lg">{link}</p>
      <div className="flex gap-3">
        <button type="button" className="btn" onClick={() => void navigator.clipboard?.writeText(link)}>Copy link</button>
        <form method="dialog">
          <button className="btn btn-primary">Close</button>
        </form>
      </div>
    </dialog>
  );
});
