import { useEffect, useRef } from "react";

type Props = { title: string; body: string; confirm: string; onConfirm: () => void; onCancel: () => void };

/** Modal confirm. Focus starts on Cancel; Esc cancels. */
export function ConfirmDialog({ title, body, confirm, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} onClose={onCancel} aria-labelledby="confirm-title" className="card m-auto w-[min(420px,calc(100vw-32px))] p-6 text-ink backdrop:bg-black/50">
      <h2 id="confirm-title" className="text-xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{body}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn" autoFocus onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>{confirm}</button>
      </div>
    </dialog>
  );
}
