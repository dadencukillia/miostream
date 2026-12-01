import { ErrorsSet } from "@lib/errorsCollection";

export const AuthErrors = new ErrorsSet("auth", {
    "oauth-missing-code": [400, "oauth request is missing an authorization code"],
    "oauth-invalid-state": [400, "invalid oauth state"],
    "oauth-unsupported-provider": [400, "unsupported oauth provider"],
    "auth-invalid-session-token": [400, "invalid session token"],
    "auth-invalid-access-token": [401, "invalid access token"],
    "auth-invalid-credentials": [401, "invalid email/nickname or password"],
    "auth-db-failed": [500, "couldn't reach database"],
    "auth-db-not-found": [404, "entry not found in database"],
    "not-implemented": [501, "endpoint is not implemented yet"],
    "auth-no-session-access": [403, "no access to the authorization session"],
    "auth-couldnt-revoke-access-tokens": [500, "couldn't revoke session's access tokens, try again"],
    "auth-internal-token-validation": [500, "unexpected error during token validation"],
    "auth-access-token-revoked": [401, "token was revoked"]
});
