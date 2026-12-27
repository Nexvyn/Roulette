<p align="center">
  <a href="https://roulette.nexvyn.dev">
    <img src="assets/icon-256.png" alt="Roulette" width="104" />
  </a>
</p>

<h1 align="center">Roulette</h1>

<p align="center"><strong>Every localhost, in one place.</strong></p>
<p align="center">Find, manage, and share your local development servers right from your menu bar.</p>
<p align="center">
    <a href="https://roulette.nexvyn.dev"><img src="https://img.shields.io/badge/Website-roulette.nexvyn.dev-18181b?style=flat-square" alt="Website" /></a>
    <a href="https://github.com/Nexvyn/Roulette/releases/latest"><img src="https://img.shields.io/github/v/release/Nexvyn/Roulette?style=flat-square&amp;color=18181b" alt="Latest release" /></a>
    <a href="https://github.com/Nexvyn/Roulette/releases"><img src="https://img.shields.io/github/downloads/Nexvyn/Roulette/total?style=flat-square&amp;color=18181b" alt="Downloads" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-18181b?style=flat-square" alt="MIT License" /></a>
  </p>

Roulette automatically discovers the development servers running on your machine. See the project, Git branch, port, uptime and memory behind each server, without switching between terminal windows.

Free and open source for macOS, Windows, and Linux.

## Download

Get the latest release from [the website](https://roulette.nexvyn.dev) or [GitHub Releases](https://github.com/Nexvyn/Roulette/releases/latest).

| Platform | Installer |
| --- | --- |
| macOS (Apple Silicon and Intel) | `.dmg` |
| Windows (x64) | `.exe` or `.msi` |
| Linux (x64) | `.AppImage`, `.deb`, or `.rpm` |

## Features

- **Discover servers automatically.** See every local server, its project, framework, Git branch, port, uptime, and memory usage.
- **Manage servers in one place.** Open, restart, stop, rename, pin, or copy a server's address. Stop ends its process tree instead of just the listening port.
- **Keep resource usage in check.** View per-server CPU and memory history, receive memory warnings, and clean up idle or forgotten servers with safeguards for databases.
- **Share a localhost URL.** Create temporary public links with Cloudflare Quick Tunnels using your own `cloudflared`, without an account. Set links to expire or stop sharing at any time.
- **Work with your existing tools.** Discover Docker containers, open project folders in VS Code, and connect servers to Claude Code, Codex, Conductor, Pane, or GitHub pull requests where available.
- **Stay in your workflow.** Use the menu bar or system tray, keyboard navigation, light and dark themes, and a global shortcut. Roulette can update itself when a new version is released.

## Command line

Install the CLI from Settings to list running servers in your terminal or scripts:

```bash
roulette list
roulette list --json
```

## Development

The maintained desktop app lives in `apps/tauri`. Install [pnpm](https://pnpm.io/installation) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform.

```bash
git clone https://github.com/Nexvyn/Roulette.git
cd Roulette/apps/tauri
pnpm install
pnpm tauri dev
```

Build the desktop app locally:

```bash
pnpm tauri build
```

Installers are written to `apps/tauri/src-tauri/target/release/bundle/`. macOS installers must be built on a Mac.

The original Electron implementation remains in `apps/electron` for reference; the Tauri app is the maintained release.

<details>
  <summary>Maintainer notes</summary>

The [release workflow](.github/workflows/release.yml) builds installers for macOS, Windows, and Linux when a version tag is pushed or when run manually. It creates a draft GitHub release for review before publication.

Before tagging a release, update the version in `apps/tauri/package.json`, `apps/tauri/src-tauri/tauri.conf.json`, and `apps/tauri/src-tauri/Cargo.toml`.

Signed automatic updates use `latest.json` and the existing Tauri signing key. Configure `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` as GitHub Actions secrets, and keep the private key backed up securely. Preserve the matching public key in `tauri.conf.json`; do not replace the signing key for existing installations.

Updates become available when a release is published. Linux AppImage installations support automatic updates; Debian and RPM installations link to the new download.

</details>

## Contributing

Contributions and feedback are welcome. See the [contributing guide](CONTRIBUTING.md), [changelog](CHANGELOG.md), or [open an issue](https://github.com/Nexvyn/Roulette/issues).

## License

[MIT](LICENSE).

<p align="center">
  <a href="https://nexvyn.dev">Nexvyn</a> · <a href="https://x.com/nexvyn">X</a>
</p>
