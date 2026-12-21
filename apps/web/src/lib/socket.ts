import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@signstage/shared";

export type SignStageSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Connects to our server (same origin; Vite proxies /socket.io in development). */
export const createSocket = (): SignStageSocket => io({ transports: ["websocket", "polling"] });
