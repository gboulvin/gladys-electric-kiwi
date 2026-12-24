# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-19

### Added

- First version of the Electric Kiwi integration, created from the Gladys JavaScript template.
- Electric Kiwi account device: balance, consumption today, Hour of Power slot and next billing date, read through the cloud API (OAuth refresh token, New Zealand only).
- Scene triggers `hop_slot_changed` and `balance_low`, scene actions `refresh_account` and `set_hop_slot`, and the `electric_kiwi_status` dashboard widget.
- `test_connection` configuration action, and English, French, German and Spanish texts everywhere.

### Changed

- The SDK `@gladysassistant/integration-sdk` is at its latest version (0.16.1).

### Removed

- The template demo devices, the Open-Meteo example driver and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-electric-kiwi/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-electric-kiwi/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-electric-kiwi/releases/tag/v1.1.0
