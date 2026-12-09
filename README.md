# EARN-E P1 for Gladys Assistant

[Gladys Assistant](https://gladysassistant.com) external integration for the
[EARN-E](https://earn-e.com) P1 energy monitor, read on the local network: the
power drawn from and sent to the grid, the indexes of each tariff, the
voltage and current of each phase, and the gas meter when there is one. No
cloud, no account.

> **Developed without the hardware: feedback welcome.** It follows the frames
> documented by the open source EARN-E libraries and was tested with simulated
> frames, never with a real dongle.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) ·
[Deutsch](docs/de.md) · [Español](docs/es.md).

## Features

- One Gladys device per dongle: power imported and exported (W), energy
  imported and exported, index per tariff (kWh), voltage and current per phase,
  gas (m³) and Wi-Fi signal. The features follow the meter (one or three
  phases, gas or not).
- Transport badge "unreachable" when the dongle goes silent.
- Dashboard widget **Live power**: grid exchange gauge, live power, energy of
  the day, phases, meter status (each block can be hidden).
- Scene triggers: meter silent / heard again, solar surplus starts / ends
  (held 2 minutes above or below a threshold).
- Scene action **Read today's energy** (energy since midnight, gas, power now).
- English, French, German and Spanish.

## Requirements

- Gladys **5.2.0** or later (mediated network discovery), running on the host
  network as the official installation does.
- An EARN-E dongle on the same network (same subnet, no VLAN in between).

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-earn-e`, and accept the network request
(listening to UDP port 16121). The meter shows up in the Discovery tab within a
minute.

## How it works

The EARN-E has no API: it **broadcasts** JSON frames on UDP port 16121, a
realtime frame every second (power, voltages, currents) and a telegram every
minute (indexes, gas, Wi-Fi, firmware). A broadcast never reaches the bridge
network of an integration container, so the integration declares a
`network_discovery` capture (`udp-broadcast`, port 16121) and the Gladys core,
on the host network, listens for it: one capture after the other, each as long
as the power refresh interval (5 to 30 s), the frames of each capture handled
as a batch.

```
EARN-E dongle --UDP broadcast 16121--> Gladys core (host network)
                                          | POST /network_discovery/scan
                                          v
                    src/hub.js  (capture loop, records, states, scene events)
                      ├─ src/earne/protocol.js  frames -> values (pure)
                      ├─ src/devices.js         devices and features (pure)
                      ├─ src/triggers.js        solar surplus ladder (pure)
                      ├─ src/widgets.js, src/scenes.js
                      └─ src/store.js           /data/earn-e-state.json
```

How it differs from its neighbours: the **HomeWizard** (guim31), **P1
Monitor** (LM1LC3N7) and **DSMR Reader** (gboulvin) integrations read other P1
readers through an HTTP API they query; the EARN-E is push only, and only by
broadcast. One meter, one of them.

## Checked, and what was not

Checked:

- the frames of a three-phase meter with gas and a single-phase one without,
  rebuilt from the documented keys (no real capture exists in the open source
  projects), against the rules of the Gladys core (feature couples, bounds,
  units, polling) in the four languages;
- the whole integration against the fake Gladys of the SDK: discovery once
  the telegram is in, states, slow features, offline and back, solar surplus
  hold, energy of the day across a restart and a new day, address filter,
  refused capture;
- the Docker image in the Gladys sandbox constraints (read-only root
  filesystem, no capabilities, 256 MB), with real UDP broadcasts from
  `tools/fake-earn-e.mjs` in another container on a Docker bridge network,
  captured by a real socket as the core does (`tools/sandbox-check.mjs`).

Not checked, for want of hardware or of a Gladys instance:

- a real dongle: real frame contents (numbers as numbers or strings, units,
  timing), several dongles on one network;
- the capture by a real Gladys core on a real LAN;
- the rendering of the widget and of the scene cards in the Gladys interface.

## Limitations

- What the dongle broadcasts only: no current tariff, no power failure log,
  no water meter.
- A frame falling between two captures is lost (the next comes a second
  later); the energy of the day starts from the first index heard after
  midnight.
- Gladys on a Docker bridge network (not the official installation) cannot
  hear the broadcasts.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

`tools/fake-earn-e.mjs` broadcasts simulated EARN-E frames;
`tools/sandbox-check.mjs` runs the integration in its image against them (see
[CLAUDE.md](CLAUDE.md)).

## Credits

- [earn-e-p1](https://github.com/Miggets7/earn-e-p1) (MIT, © Miggets7): the
  frame format, the packet types and their keys.
- The Home Assistant [EARN-E P1 integration](https://www.home-assistant.io/integrations/earn_e_p1)
  (Apache License 2.0): the sensors and units, and the values used in the test
  frames.
- Cover: the EARN-E logo from [earn-e.com](https://earn-e.com).
- Built from the official
  [Gladys integration template](https://github.com/GladysAssistant/integration-template-js).

## Disclaimer

This project is not affiliated with, endorsed by or connected to EARN-E.
EARN-E is a trademark of its owner.

## License

[Apache License 2.0](LICENSE).
