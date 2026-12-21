import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { registerAudience } from "./audience";
import type { SignStageServer, SocketContext } from "./context";
import { registerPresenter } from "./presenter";

export type { SignStageServer } from "./context";

/** Socket.IO for rooms: presenter controls, audience playback and questions. */
export function attachSockets(httpServer: HttpServer, ctx: Omit<SocketContext, "io">): SignStageServer {
  const io: SignStageServer = new Server(httpServer, { maxHttpBufferSize: 100_000 });
  const context: SocketContext = { ...ctx, io };
  io.on("connection", (socket) => {
    registerPresenter(context, socket);
    registerAudience(context, socket);
  });
  return io;
}
