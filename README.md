<p align="center"><img src="docs/media/logo.svg" alt="The Propolis logo: a check mark that turns into a circle, with a brown dot in the gap" width="96"></p>

<h1 align="center">Propolis</h1>

<p align="center"><b>A request board that teams and AI agents share, with Slack in both directions.</b></p>

https://github.com/user-attachments/assets/6e2a088a-3eaa-40c2-ae6b-be88556d35ac

- **Ask in Slack.** A message in a channel or a direct message becomes a request, and what the team writes on the board goes back to the thread under their own name.
- **Bring your own agent.** Propolis tells it about every request, and it reads, answers and moves requests through MCP. Propolis runs no agent itself.
- **Nothing goes quiet.** A morning nudge for stalled requests, a notice when the requester replies, and a close when they go quiet.
- **A board for each team.** Its own types, fields, stage names and rotation, and a restricted board for private matters.
- **Planned work next to it.** Initiatives split into weeks, with streams, tasks, milestones and the requests they answer.

The screens are in English and Brazilian Portuguese.

## Run it

With Node.js 22.13 or newer and pnpm 10:

```bash
git clone https://github.com/arvoreeducacao-oss/propolis
cd propolis && pnpm install && pnpm build
pnpm demo
```

Open http://localhost:3000. The demo is an invented company and needs no Google, Slack or agent: you are already in, the agent has ready-made answers, and everything starts over each time.

To run it for your team, follow [the install guide](docs/install.md). People sign in with Google or Slack, and data lives in a SQLite file until you point it to PostgreSQL.

More: [how it works](docs/concepts.md), [configuration](docs/configuration.md), [initiatives](docs/initiatives.md), [architecture](docs/architecture.md).

## License

[MIT](LICENSE)
