<p align="center">
<a href="https://www.theideon.com/">
 <picture>
   <source  media="(prefers-color-scheme: dark)" srcset="https://www.theideon.com/ideon-text-logo-black.png" height="90px" />
   <source media="(prefers-color-scheme: light)" srcset="https://www.theideon.com/ideon-text-logo.png" height="90px" />
   <img alt="Ideon Logo" src="https://www.theideon.com/ideon-text-logo-black.png" height="90px" />
 </picture>
</a>
</p>

<p align="center">
  <strong>The self-hosted visual workspace for your projects.</strong><br/>
  Organize repositories, notes, links and more on a shared infinite canvas.
</p>

<p align="center">
  <img
    src="https://www.theideon.com/images/features/real-usage.png"
    alt="Ideon workspace overview"
    width="100%"
  />
  <a href="https://github.com/prettier/prettier">
    <img src="https://img.shields.io/badge/code_style-prettier-001.svg?style=flat-square" alt="Prettier">
  </a>
  <a href="https://github.com/3xpyth0n/ideon/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/3xpyth0n/ideon/ci.yml?branch=main&style=flat-square&color=001&label=CI" alt="CI">
  </a>
  <a href="https://github.com/3xpyth0n/ideon/issues">
    <img src="https://img.shields.io/badge/contributions-welcome-001.svg?style=flat-square" alt="Contributions welcome">
  <a href="https://discord.gg/ABSC5McAVq">
    <img src="https://img.shields.io/discord/1476900574380167254?label=Discord&logo=discord&style=flat-square&color=5865F2" alt="Discord server">
  </a>
  </a>
  <a href="https://github.com/3xpyth0n/ideon/commits/main">
    <img src="https://img.shields.io/github/last-commit/3xpyth0n/ideon?style=flat-square&color=001" alt="Last commit">
  </a>
  <a href="https://github.com/3xpyth0n/ideon/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/License-AGPLv3-001.svg?style=flat-square" alt="License">
  </a>
</p>

## Overview

Ideon replaces abstract folders with spatial organization. Instead of navigating tabs, you see your entire project context: Git repositories, design notes, and tasks, **on a single map**.

<div align="center">
  <strong>
    <a href="https://www.theideon.com">Home Page</a> |
    <a href="https://www.theideon.com/docs/">Documentation</a> |
    <a href="https://github.com/users/3xpyth0n/projects/3">Roadmap</a> |
    <a href="https://discord.gg/ABSC5McAVq">Discord Server</a> |
    <a href="https://www.theideon.com/about/">About</a>
  </strong>
</div>

## Features

- **Spatial Canvas:** Place blocks anywhere. What is close is related.
- **Live Integrations:** Embed repositories and issues directly on the canvas (GitHub, GitLab, Gitea, Forgejo).
- **Rich Media:** Support for Markdown notes, rendered Mermaid diagrams, images, links, and files.
- **Multiplayer:** Real-time collaboration with your team.
- **Time Travel:** View historical snapshots of your workspace to trace decisions.
- **Git Versioning:** Sync a project canvas to a Git repository, with notes and structure as versioned files.
- **Self-Hosted:** You own your data.

## Getting Started

Requires **Docker** and **Docker Compose**.

**1. Clone the repository** (or download [`docker-compose.yml`](docker-compose.yml) directly)

**2. Copy the [environment template](env.example) and fill in the required values**

```bash
cp env.example .env
```

Edit `.env` and set at minimum `SECRET_KEY` (generate with `openssl rand -hex 32`) and any DB credentials you want to change.

**3. Start the stack**

```bash
docker compose up -d
```

Once running, access the dashboard at: `http://localhost:3000`

## Contributing

If you've ever wanted to contribute to open source, and a great cause, now is your chance!

Bug reports, feature ideas, documentation improvements, and code contributions all matter.

Start here:

- read [CONTRIBUTING.md](CONTRIBUTING.md)
- open an issue
- submit a pull request

## Contributors

### Creator

<table>
  <td align="center"><a href="https://portfolio.theideon.com"><img src="https://avatars1.githubusercontent.com/u/113543660?v=4" width="100px;" alt="Saad Idrissi"/><br /><sub><b>Saad Idrissi</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/commits?author=3xpyth0n" title="Code">💻</a></td>
</table>

### Code Contributors

Thanks go to these wonderful people:

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://zorinos.com/ "><img src="https://avatars.githubusercontent.com/u/34811668?v=4&size=100" width="100px" height="100px" alt="albanobattistella"/><br /><sub><b>albanobattistella</b></sub></a><br /><a href="#translation-albanobattistella" title="Translation">🌍</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Solirix"><img src="https://avatars.githubusercontent.com/u/99198915?v=4&size=100" width="100px" height="100px" alt="Solirix"/><br /><sub><b>Solirix</b></sub></a><br /><a href="#security-Solirix" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/flooryyyy"><img src="https://avatars.githubusercontent.com/u/67979730?v=4&size=100" width="100px" height="100px" alt="floory"/><br /><sub><b>floory</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/issues?q=author%3Aflooryyyy" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://www.murlock.org/blog"><img src="https://avatars.githubusercontent.com/u/250625?v=4&size=100" width="100px" height="100px" alt="Michael Bonfils"/><br /><sub><b>Michael Bonfils</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/commits?author=murlock" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://www.tonghuaroot.com"><img src="https://avatars.githubusercontent.com/u/23011166?v=4&size=100" width="100px" height="100px" alt="tonghuaroot (童话)"/><br /><sub><b>tonghuaroot (童话)</b></sub></a><br /><a href="#security-tonghuaroot" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/de3erve"><img src="https://avatars.githubusercontent.com/u/63722109?v=4&size=100" width="100px" height="100px" alt="de3erve"/><br /><sub><b>de3erve</b></sub></a><br /><a href="#security-de3erve" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://www.enricorenna.me/"><img src="https://avatars.githubusercontent.com/u/115326412?v=4&size=100" width="100px" height="100px" alt="Enrico Renna"/><br /><sub><b>Enrico Renna</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/issues?q=author%3A4nner" title="Bug reports">🐛</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/cosark"><img src="https://avatars.githubusercontent.com/u/121065588?v=4&size=100" width="100px" height="100px" alt="cosark"/><br /><sub><b>cosark</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/commits?author=cosark" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/thegruber"><img src="https://avatars.githubusercontent.com/u/64529218?v=4&size=100" width="100px" height="100px" alt="Adrian Gruber"/><br /><sub><b>Adrian Gruber</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/issues?q=author%3Athegruber" title="Bug reports">🐛</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/KoseceMehmet"><img src="https://avatars.githubusercontent.com/u/101359750?v=4&size=100" width="100px" height="100px" alt="Mehmet"/><br /><sub><b>Mehmet</b></sub></a><br /><a href="#security-KoseceMehmet" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/N3st1c"><img src="https://avatars.githubusercontent.com/u/128566394?v=4&size=100" width="100px" height="100px" alt="N3st1c"/><br /><sub><b>N3st1c</b></sub></a><br /><a href="#security-N3st1c" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/lml20000827"><img src="https://avatars.githubusercontent.com/u/50837611?v=4&size=100" width="100px" height="100px" alt="lml20000827"/><br /><sub><b>lml20000827</b></sub></a><br /><a href="#security-lml20000827" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/BlueN0r"><img src="https://avatars.githubusercontent.com/u/69739898?v=4&size=100" width="100px" height="100px" alt="BlueN0r"/><br /><sub><b>BlueN0r</b></sub></a><br /><a href="#security-BlueN0r" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://pw.is"><img src="https://avatars.githubusercontent.com/u/1020226?v=4&size=100" width="100px" height="100px" alt="Peter"/><br /><sub><b>Peter</b></sub></a><br /><a href="#security-p-w" title="Security">🛡️</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ardaispartalioglu"><img src="https://avatars.githubusercontent.com/u/212969196?v=4&size=100" width="100px" height="100px" alt="arda"/><br /><sub><b>arda</b></sub></a><br /><a href="#security-ardaispartalioglu" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/johnax0"><img src="https://avatars.githubusercontent.com/u/56986271?v=4&size=100" width="100px" height="100px" alt="John Lee Sheppard"/><br /><sub><b>John Lee Sheppard</b></sub></a><br /><a href="#security-johnax0" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/fazralbs"><img src="https://avatars.githubusercontent.com/u/364219025?v=4&size=100" width="100px" height="100px" alt="fazralbs"/><br /><sub><b>fazralbs</b></sub></a><br /><a href="#security-fazralbs" title="Security">🛡️</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/alialrikabi313"><img src="https://avatars.githubusercontent.com/u/180556501?v=4&size=100" width="100px" height="100px" alt="Ali Hashim Al-Rikabi"/><br /><sub><b>Ali Hashim Al-Rikabi</b></sub></a><br /><a href="https://github.com/3xpyth0n/ideon/commits?author=alialrikabi313" title="Code">💻</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://allcontributors.org) specification.
Contributions of any kind are welcome!

## License

AGPLv3.

If you deploy Ideon publicly and modify it, you are expected to share the changes.
