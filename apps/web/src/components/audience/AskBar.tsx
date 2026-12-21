import type { RefObject } from "react";
import type { RoomState } from "@signstage/shared";
import type { SignStageSocket } from "../../lib/socket";

/** Raise hand and ask (milestone M5). */
export function AskBar(_props: { socket: RefObject<SignStageSocket | null>; state: RoomState }) {
  return null;
}
