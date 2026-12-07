# 🌸 Miostream
Anime watching platform for a cozy company of friends made by
watchers for the real watching experience.

## Features 😀
Miostream is an open source pragmatic platform that points to solve popular user experience
problems and give them profile customization opportunities. However, Miostream still be developed
and these features are going to be provided in the first release version of Miostream:

- Watch anime together using public/private rooms
- Customize your profile to make it special for every visitors
- Watch animes and fill your own lists

## Tech stack ⚙️
See, we build Miostream using modern and productive technologies:

![PostgreSQL Badge](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=fff&style=for-the-badge)
![Docker Badge](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=fff&style=for-the-badge)
![TypeScript Badge](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=fff&style=for-the-badge)
![Bun Badge](https://img.shields.io/badge/Bun-000?logo=bun&logoColor=fff&style=for-the-badge)
![Fastify Badge](https://img.shields.io/badge/Fastify-000?logo=fastify&logoColor=fff&style=for-the-badge)
![SQLc Badge](https://img.shields.io/badge/SQLc-6875f5?logo=codecrafters&logoColor=fff&style=for-the-badge)
![Astro Badge](https://img.shields.io/badge/Astro-BC52EE?logo=astro&logoColor=fff&style=for-the-badge)
![shadcn/ui Badge](https://img.shields.io/badge/shadcn%2Fui-000?logo=shadcnui&logoColor=fff&style=for-the-badge)

## Screenshots 🖼️

<div style="display:flex;gap:10px" align="center">
    <img style="width:30%" alt="mobile profile page" src="https://github.com/devl0g/miostream-docs/blob/main/screenshots/1.png?raw=true">
    <img style="width:30%" alt="mobile top of anime page" src="https://github.com/devl0g/miostream-docs/blob/main/screenshots/2.png?raw=true">
    <img style="width:30%" alt="mobile bottom of anime page" src="https://github.com/devl0g/miostream-docs/blob/main/screenshots/3.png?raw=true">
</div>

## Getting Started 🚀

### Requirements

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose
- GNU make (`make`)
- [Bun](https://bun.sh/) (only for development)

> A `flake.nix` is also provided, so with Nix you can get the dev toolchain automatically.

### Running in production

1. Clone the repository:
    ```bash
    git clone https://github.com/dadencukillia/miostream.git
    cd miostream
    ```
2. Create your config from the sample and fill in the values:
    ```bash
    cp .env.sample .env  # if you are going to use it in production
    touch .env.dev       # if you are going to develop or run demo
    ```
3. Fill .env and .env.dev files with your variables. In testing purposes you can leave these files unfiled — `.env.test` will be used then.
    If you want just see Miostream demo in the development mode — `OAUTH_CLIENT_ID` and `OAUTH_CLIENT_SECRET` are only mandatory, use
    [Google Cloud Console](https://console.cloud.google.com/auth/clients) credentials and set redirect url to `https://localhost/api/auth/callback`.
    All variables from zero setup is recommended for production.
4. Build the images and start everything:
    ```bash
    make build_images
    make production
    ```

To stop all services:
```bash
make down
```

### Development

Run each command in a separate terminal:

| Command             | What it does                                                        |
|---------------------|---------------------------------------------------------------------|
| `make install`      | Installs all packages required for local Miostream runtime          |
| `make dev_env`      | Starts PostgreSQL (5432), Redis (6379), RustFS (9000, dashboard 9001) and MeiliSearch (7700) |
| `make dev_backend`  | Runs the backend on port 8080 (restart it to see changes)           |
| `make dev_frontend` | Runs the frontend on port 4321 (hot reload)                         |
| `make dev_shell`    | Opens a shell with the dev environment and `sqlc` in `PATH`         |

Open https://localhost once the environment, backend and frontend are running.

### Testing

```bash
make test        # full run in Docker containers (frontend + backend)

make local_test  # WARNING: don't run it if you have important data in your PostgreSQL runned on 5432 port.
                 # runs with bun locally; requires `make dev_env` to be running
```
