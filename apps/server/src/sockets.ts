import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@signstage/shared";

export type SignStageServer = Server<ClientToServerEvents, ServerToClientEvents>;

/** Room logic is added in milestone M3. */
export function attachSockets(httpServer: HttpServer): SignStageServer {
  return new Server(httpServer);
}
