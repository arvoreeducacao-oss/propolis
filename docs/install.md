# Install

Propolis is one Node.js process and one database. The [README](../README.md#run-it) shows a demo on your machine; this page starts the real one and connects what it needs to work for a team. Every variable is in [Configuration](configuration.md).

After `pnpm install && pnpm build`, with a Google client from the [next section](#sign-in):

```bash
export GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... GOOGLE_ALLOWED_DOMAINS=example.com
BOOTSTRAP_FILE=examples/boards.json pnpm start
```

The demo is only for a look around. It lets anyone in without signing in, so it answers only on your machine, uses a temporary database of its own, and refuses to start with `NODE_ENV=production`, `DATABASE_URL` or `DATA_DIR`.

## Sign-in

People enter with Google, with Slack or with both. Without a client of at least one of them, nobody can sign in.

**Google.** In the Google Cloud console, create an OAuth client of the type Web application, with the redirect address `<BASE_URL>/auth/google/callback` (`http://localhost:3000/auth/google/callback` on your machine). Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_ALLOWED_DOMAINS`. Only accounts of a Google Workspace on that list of domains can enter, so a personal Gmail account cannot.

**Slack.** In the [Slack app](#slack) below, add the redirect address `<BASE_URL>/auth/slack/callback` and the user scopes `chat:write`, `users:read`, `users:read.email` and `users.profile:read`. Set `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` and, to keep other workspaces out, `SLACK_TEAM_ID`. Slack asks for an `https` address, so use Google to try it on your machine.

Before you put it on a server, set `BASE_URL` to its public address and `SESSION_SECRET` to a long random value.

## Slack

Create a Slack app in your workspace and set it up like this:

1. Turn on Socket Mode, and create an app-level token with the scope `connections:write`. It is `SLACK_APP_TOKEN`.
2. Add the bot scopes below, install the app, and copy its bot token to `SLACK_BOT_TOKEN`.
3. Subscribe the bot to the events `message.channels`, `message.groups` and `message.im`, and to `reaction_added` for the boards that [close with a reaction](configuration.md#close-with-a-reaction).
4. Turn on Interactivity, for the buttons and the form.
5. Invite the bot to the channel of each board, and choose that channel in the board settings.

| Bot scope | For |
|---|---|
| `chat:write` | Posting in the threads and in direct messages |
| `chat:write.customize` | Showing the name and the picture of the person or the agent who wrote |
| `channels:history`, `groups:history`, `im:history` | Reading the messages that become requests, and their threads |
| `im:write` | Opening a direct message with the owner or the requester |
| `channels:read`, `groups:read` | Listing the channels in the board settings |
| `users:read`, `users:read.email` | Names, photos and matching a Google account to the Slack person |
| `files:read`, `files:write` | Files in both directions |
| `reactions:write` | Reactions made on the board |
| `reactions:read` | Closing a request [with a reaction](configuration.md#close-with-a-reaction) |
| `commands` | The [shortcuts and the slash command](configuration.md#new-request-from-slack) |

To show the agent at work in the thread, with a stop button, see [A board with its own Slack app](configuration.md#a-board-with-its-own-slack-app).

## Boards

`BOOTSTRAP_FILE` creates the first boards. Start from [`examples/boards.json`](../examples/boards.json); after that, each board has its own settings page. See [Boards from the bootstrap file](configuration.md#boards-from-the-bootstrap-file).

## An agent

In the board settings, turn the agent on and give its address, its model and the names of the variables that hold its token and its secret. The names start with a fixed prefix; see [Secrets named in board settings](configuration.md#secrets-named-in-board-settings). To let it act, create a token for the board and point the agent to the MCP server at `<BASE_URL>/mcp`. The calls in both directions are in [Architecture](architecture.md#agent-protocol).

## Database

Data lives in a SQLite file in `DATA_DIR` by default. Set `DATABASE_URL` to a `postgres://` address to use PostgreSQL instead; `pnpm run db:copy-to-postgres` moves an existing SQLite file into it. See [Storage](configuration.md#storage).

## Docker

The `Dockerfile` builds the server and the screens into one image. It listens on port 3000 and keeps the SQLite file in `/data`, so mount a volume there or set `DATABASE_URL`.

## Import

Import a JSON export (schemaVersion 1) into an existing board. The command is idempotent and prints counts it verifies against the file:

```bash
pnpm run import -- --file export.json --board tech --prefix REQ-
```

Initiatives come from another JSON file (schemaVersion 1, described in [Initiatives](initiatives.md#import-file)). The command skips initiatives that already exist and verifies the counts:

```bash
pnpm run import:initiatives -- --file initiatives.json
```

## Tests

```bash
pnpm test
TEST_DATABASE_URL=postgres://user:password@localhost:5432/propolis_test pnpm test
```

The second run uses PostgreSQL: each test file gets its own schema in that database and drops it at the end.
