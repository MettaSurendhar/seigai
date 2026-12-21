import type { Room } from "../rooms/room";
import type { SignStageSocket, SocketContext } from "./context";

/** Raise hand and live question text. Filled in by milestone M5. */
export function registerAsker(_ctx: SocketContext, _socket: SignStageSocket, _joinedRoom: () => Room | undefined): void {}
