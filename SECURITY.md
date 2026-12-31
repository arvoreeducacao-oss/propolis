# Security

Propolis keeps what people ask your teams, private boards included, and holds the keys to your agent and Slack. Please tell us about a problem in private, never in an issue or a pull request.

## Report a vulnerability

Use **Report a vulnerability** in the Security tab of this repository. It opens a private conversation with the maintainers. Say what an attacker can do, the steps to reproduce it and the version or commit you tested. Use invented data only.

We read every report and tell you when the fix is out.

## What we want to know about

- Reading or changing a restricted board without being a member of it.
- Acting as another person, or getting in without a valid sign-in or token.
- Deciding an approval, or confirming a proposed change, without being one of the people who may.
- A forged agent, intake or Slack relay call that Propolis accepts.
- A secret showing up in a log, a response, the board settings or a Slack message.
- Propolis sending a token to an address that the [agent endpoint rules](docs/configuration.md#agent-endpoint) refuse.
- SQL injection, XSS, SSRF or code execution, including through the text of a request.

## Supported version

Only the latest commit of `main` gets fixes.

## If you run Propolis

- Everyone who signs in reads and changes every board. Put private matters on a [restricted board](docs/configuration.md#restricted-boards), which is chosen when the board is created.
- Name the hosts your agent may live on with `AGENT_ALLOWED_HOSTS`.
- Board settings hold the name of a secret, never its value. Keep the values in the environment or in files.
- `pnpm demo` has no sign-in. It listens only on your own machine and refuses to start in production.
