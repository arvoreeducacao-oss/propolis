# How Propolis works

Every request enters in one place, moves between team boards and gets closed. Slack works in both directions: a message in a channel or a direct message becomes a request, and what people write on the board goes back to the Slack thread under their own name.

## Pieces

- **Board:** one per team, with its own prefix (`REQ-12`), request types, custom fields, rotation and rules.
- **Restricted board:** a board can name its members. Only they see every request on it; anyone else opens a request and sees only their own. See [Restricted boards](configuration.md#restricted-boards).
- **Stages:** every board has the same five stages: new, investigating, doing, waiting for the requester, done. A board can give them its own names and order. See [Stages of a board](configuration.md#stages-of-a-board).
- **Fields:** each board defines its own fields. A select field can group the board into swimlanes. A field can belong to some request types only, and a list field takes several people or items in one request. See [A form for one request type](configuration.md#a-form-for-one-request-type).
- **Initiatives:** a period of planned work, split into weeks. Each initiative has streams, tasks with an owner and a week, milestones, and links from tasks to requests on any board. See [Initiatives](initiatives.md).
- **Rules:** a morning nudge for stalled requests, a notice to the owner when the requester replies, auto-close when the requester goes quiet (as resolved when the fix was sent for validation, as unanswered otherwise, and opened again when the requester replies if the board asks for it), and a "still needed?" question for old requests without an owner. See [Work hours, nudge buttons and operators](configuration.md#work-hours-nudge-buttons-and-operators).

## Agents

Propolis does not run agents. Any agent can join a board through two standard pieces:

- **Webhooks out:** Propolis posts each request event to the agent's endpoint.
- **MCP in:** the agent reads and changes requests through the Propolis MCP server, with its own token.

An agent can also ask a person to approve an action before it takes it. The calls, the answers and the approvals are in [Architecture](architecture.md#agent-protocol).
