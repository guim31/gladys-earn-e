# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-09

### Added

- EARN-E P1 dongles heard on the local network through the Gladys core
  (Gladys 5.2 or later): one device per dongle with the power imported and
  exported, the energy imported and exported, the index of each tariff, the
  voltage and current of each phase, the gas and the Wi-Fi signal.
- A transport badge that turns "unreachable" when a dongle goes silent.
- The **Live power** dashboard widget: grid exchange gauge, live power, energy
  of the day, phases and meter status.
- Scene triggers: meter silent, meter heard again, solar surplus starts, solar
  surplus ends.
- The **Read today's energy** scene action.
- The **Listen for EARN-E meters** button in the configuration.
- English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-earn-e/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-earn-e/releases/tag/v1.0.0
