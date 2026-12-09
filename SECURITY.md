# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration only reads: it sends nothing to the dongles and nothing leaves
the local network. It asks the Gladys core to listen to UDP port 16121 (the
`network_discovery` request accepted at installation) and parses the JSON
frames received there; any host of the network can broadcast on that port, so
frames are bounded in size and number of meters, and the **Meter IP address**
setting keeps only the frames of one address. `/data/earn-e-state.json` holds
the meters heard (serial number, IP address, model, firmware, feature keys) and
the indexes of the start of the day: no secret.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and the EARN-E dongle and its firmware.
