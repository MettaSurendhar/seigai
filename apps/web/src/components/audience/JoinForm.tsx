import { useState, type FormEvent } from "react";

type Props = { roomCode: string; joining: boolean; error: string; onJoin: (nickname: string, roomDevice: boolean) => void };

export function JoinForm({ roomCode, joining, error, onJoin }: Props) {
  const [nickname, setNickname] = useState("");
  const [roomDevice, setRoomDevice] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    onJoin(nickname, roomDevice);
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-md space-y-5">
      <h1 className="text-3xl font-bold">Join the talk</h1>
      <p className="text-2xl">
        Room <strong className="font-mono tracking-widest">{roomCode}</strong>
      </p>
      <div>
        <label htmlFor="nickname" className="mb-1 block font-semibold">Your name (optional)</label>
        <input id="nickname" maxLength={40} value={nickname} onChange={(e) => setNickname(e.target.value)} autoComplete="nickname" className="min-h-12 w-full rounded-lg border-2 border-stone-500 bg-white px-4 dark:bg-stone-900" />
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" checked={roomDevice} onChange={(e) => setRoomDevice(e.target.checked)} className="size-6" />
        Use this device as the room speaker
      </label>
      <button type="submit" disabled={joining} className="btn btn-primary min-h-16 w-full text-xl">
        {joining ? "Joining…" : "Join and turn on sound"}
      </button>
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
      <p className="text-base">Your voice is only used to caption your question. Nothing is recorded or stored.</p>
    </form>
  );
}
