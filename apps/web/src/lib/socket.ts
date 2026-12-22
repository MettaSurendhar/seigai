import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@signstage/shared";
import { visitorId } from "./visitor";

export type SignStageSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Connects to our server (same origin; Vite proxies /socket.io in development). */
export const createSocket = (): SignStageSocket =>
  io({ transports: ["websocket", "polling"], auth: { visitorId: visitorId() } });
