# Hosting on Dokploy

zuhause runs as three containers, described in [`compose.production.yaml`](../compose.production.yaml).
Dokploy builds the images itself from this repository; no registry is needed.

| Service       | What                                                   | Reachable from            |
| ------------- | ------------------------------------------------------ | ------------------------- |
| `zuhause-web` | Web app; forwards `/api/**` to the API                 | the internet, via Traefik |
| `zuhause-api` | HTTP API; applies database migrations before it starts | `zuhause-web` only        |
| `zuhause-db`  | Postgres 17                                            | `zuhause-api` only        |

| Volume    | Holds                                                      |
| --------- | ---------------------------------------------------------- |
| `db-data` | Accounts, projects, catalog                                |
| `images`  | Uploaded floor plans, unless they are kept in an S3 bucket |

## What you need

- A server with [Dokploy](https://docs.dokploy.com/docs/core/installation) (its minimum is 2 GB RAM
  and 30 GB disk; images are built on the same server, so 4 GB is more comfortable).
- A domain whose DNS record points to the server. **https is required:** without it people cannot
  install the app, use it offline, or stay signed in.

## Environment variables

Set these in Dokploy in the service's **Environment** tab. Dokploy writes them to `.env` next to the
compose file, which passes them on to the containers.

### Required

A deployment stops with a message naming the variable if one of them is missing.

| Variable            | Value                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `WEB_URL`           | The address people open, with https: `https://zuhause.example`. Signing in only works from there.                                                                                                                  |
| `AUTH_SECRET`       | Signs session cookies, at least 32 characters: `openssl rand -base64 32`. Changing it signs everyone out.                                                                                                          |
| `POSTGRES_PASSWORD` | Database password, only letters and digits since it becomes part of a URL: `openssl rand -hex 24`. Read when the database is first created; see [Changing the database password](#changing-the-database-password). |

### Optional: floor plans in an S3 bucket

Without these, uploaded floor plans go to the `images` volume, which is fine for one server. Choose
before people upload: images are not moved from one to the other.

| Variable               | Value                                                                   |
| ---------------------- | ----------------------------------------------------------------------- |
| `S3_BUCKET`            | Name of a private bucket. Setting it switches from the volume to S3.    |
| `S3_ENDPOINT`          | For anything but AWS, e.g. `https://<account>.r2.cloudflarestorage.com` |
| `S3_REGION`            | e.g. `eu-central-1`, or `auto` for Cloudflare R2                        |
| `S3_ACCESS_KEY_ID`     | Key that may read, write, list and delete in the bucket                 |
| `S3_SECRET_ACCESS_KEY` | Its secret                                                              |

### Set for you

Nothing to do for these; they matter only when running the images without the compose file.

| Variable       | Where                   | Value                                                                          |
| -------------- | ----------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL` | API                     | Built from `POSTGRES_PASSWORD`: `postgres://zuhause:…@zuhause-db:5432/zuhause` |
| `IMAGE_DIR`    | API                     | `/data/images`, where the `images` volume is mounted                           |
| `NODE_ENV`     | API, web                | `production`: requires `AUTH_SECRET` and limits sign-in attempts               |
| `PORT`         | API, web                | `3000` in both containers                                                      |
| `API_URL`      | Web, **build** argument | `http://zuhause-api:3000`. Fixed in the build; a restart does not change it.   |

To copy, with your own values:

```sh
WEB_URL=https://zuhause.example
AUTH_SECRET=
POSTGRES_PASSWORD=
```

## Setting it up

1. **Connect GitHub** in Dokploy under **Git** and give it access to this repository.
2. Create a project, then in it a service of type **Compose** (Docker Compose, not Stack: Stack
   cannot build images).
3. As source choose GitHub, this repository and the branch `main`. Set **Compose Path** to
   `./compose.production.yaml`.
4. Enter the variables above under **Environment** and save.
5. Under **Domains** add your domain: service `zuhause-web`, container port `3000`, path `/`, HTTPS
   on with a Let's Encrypt certificate.
6. **Deploy.** The first build takes a few minutes. Domain changes also need a new deployment.
7. **Become the admin.** Open the logs of `zuhause-api`. While there is no admin, they show a link like
   `https://zuhause.example/invite/…`. Open it and create your account. It works once; every restart
   prints a new one until there is an admin.

`zuhause-api` and `zuhause-db` get no domain and no published port. They should stay that way.

## Inviting people

Nobody can register without an invitation. As admin, open your account page (your name at the top
right), then **Personen einladen**: write down whom the link is for, and send it. Each link makes one
account and is valid for seven days. Open invitations can be withdrawn.

If the admin account is lost, run this in the terminal of `zuhause-api` for a new admin link:

```sh
bun src/invite.ts --admin
```

## Updates

With **Autodeploy** on, Dokploy deploys every push to `main`. It builds the new images, the API
applies new migrations, and the app is away for a few seconds while containers are replaced. If a
migration fails, the API does not start; the reason is in the logs of `zuhause-api`.

Commits marked `[skip ci]` do not run GitHub Actions. Dokploy's documentation does not say whether
it skips them as well, so if a merge does not show up, press **Deploy**.

People who installed the app are offered the new version in the app and switch to it themselves.
Because an older version can stay in use for a while, the API has to keep working with it.

## Backups

Set up an S3 destination in Dokploy first, on another provider or at least another server.

- **Database:** in the service's **Backups** tab, type PostgreSQL, service `zuhause-db`, user
  `zuhause`, database `zuhause`, schedule for example `0 3 * * *`.
- **Floor plans:** under **Volume backups**, service `zuhause-api`, volume `images`. Not needed with
  an S3 bucket.
- **Secrets:** keep the environment variables somewhere safe, such as a password manager.

To restore, use **Restore** in the same places, then deploy again. A database restore overwrites
what is there. A volume is only restored if it does not exist yet: stop the service, delete the
volume, then restore it under its full name `<app name>_images`. Try a restore once before you
need it.

## Good to know

- **Sign-in limits** count per visitor address, which Traefik passes on. With another proxy in front,
  such as Cloudflare's, all its visitors can count as one. Configure Traefik's trusted IPs then.
- **Forgotten passwords** cannot be reset, as no e-mail is sent yet.
- **Shop import** makes the API fetch pages from the internet. It refuses private addresses; a
  firewall that keeps the containers out of your internal network is a good second barrier.

### Changing the database password

`POSTGRES_PASSWORD` only sets the password when the database is created. To change it later, run this
in the terminal of `zuhause-db`, then change the variable and deploy:

```sh
psql -U zuhause -c "ALTER USER zuhause PASSWORD 'new-password'"
```

### Problems

| What you see                                       | Likely reason                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| "required variable … is missing a value"           | The variable is not set under **Environment**.                                                        |
| 404 from Traefik                                   | Domain not deployed yet, wrong service or port, or a container is not healthy yet.                    |
| Signing in fails, API answers 403 "Invalid origin" | `WEB_URL` is not exactly the address in the browser (https, `www.`).                                  |
| `zuhause-api` keeps restarting                     | See its logs: a variable is invalid, a migration failed, or the password differs from the database's. |
| Build stops without an error                       | Usually out of memory. Add swap or RAM.                                                               |

## Trying it on your own computer

```sh
WEB_URL=http://localhost:3000 AUTH_SECRET=$(openssl rand -base64 32) POSTGRES_PASSWORD=test \
  docker compose -p zuhause-test -f compose.production.yaml build
```

This checks that the images build. The compose file publishes no port, because Dokploy's proxy
reaches the web app directly.
