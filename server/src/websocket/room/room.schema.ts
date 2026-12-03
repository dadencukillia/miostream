import { ErrorResponse } from "@lib/errorsCollection";

// Tags
export const TAG_ROOM = "Room";

// Fastify Route Schemas
export const ConnectRoomSchema = {
    tags: [TAG_ROOM],
    summary: "Connect to room WebSocket",
    description: "Upgrades HTTP connection to a WebSocket session for room interactions.",
    response: {
        401: ErrorResponse,
        403: ErrorResponse,
        500: ErrorResponse,
    },
} as const;
