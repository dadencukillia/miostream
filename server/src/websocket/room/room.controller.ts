import type { FastifyRequest } from "fastify";
import type { WebSocket } from "ws";
import "@context";

export const connectRoom = async (
    socket: WebSocket,
    request: FastifyRequest
) => {
    socket.on("message", (_data) => {
        // TODO: handle room WebSocket commands
    });

    socket.on("close", () => {
        // TODO: cleanup room connection
    });

    socket.on("error", (err) => {
        request.log.error(err);
    });
};
