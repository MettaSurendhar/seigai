import { useState, type FormEvent } from "react";
import { Icon } from "../ui/Icon";
import { ThemeToggle } from "../ui/ThemeToggle";

type Props = { roomCode: string; joining: boolean; error: string; onJoin: (nickname: string, roomDevice: boolean) => void };

export function JoinForm({ roomCode, joining, error, onJoin }: Props) {
  const [nickname, setNickname] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); onJoin(nickname, false); };
  return (
    <div className="relative grid min-h-dvh place-items-center px-4 py-10" style={{ background: "radial-gradient(800px 420px at 50% -80px, var(--p4), transparent 70%), var(--bg)" }}>
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <main id="main" className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center justify-center gap-2.5 text-xl font-extrabold text-heading"><span className="logo-mark"><Icon name="sign" /></span>SignStage</div>
        <form onSubmit={submit} className="card grid gap-5 p-6 sm:p-8">
          <div>
            <h1 className="text-[26px] font-bold">Join the talk</h1>
            <p className="mt-1 text-muted">Room <b className="tracking-[0.14em] text-plum-11">{roomCode}</b></p>
          </div>
          <div>
            <label htmlFor="nickname" className="lbl">Your name (optional)</label>
            <input id="nickname" maxLength={40} autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} className="input" />
            <p className="mt-1.5 text-sm text-muted">Shown to the presenter if you ask a question.</p>
          </div>
          <button type="submit" disabled={joining} className="btn btn-primary btn-lg w-full"><Icon name="vol" />{joining ? "Joining…" : "Join and turn on sound"}</button>
          {error && <p role="alert" className="flex items-center gap-2 font-semibold text-danger"><Icon name="alert" />{error}</p>}
          <p className="flex gap-2 rounded-[10px] bg-plum-2 p-3 text-sm text-muted"><Icon name="info" className="mt-0.5 text-plum-9" />Your voice is only used to caption your question and is never stored. SignStage counts joins anonymously.</p>
        </form>
      </main>
    </div>
  );
}
