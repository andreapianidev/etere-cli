<p align="center"><a href="https://etereai.com/mcp/"><img src="https://raw.githubusercontent.com/etere-ai/etere-cli/main/docs/banner.png" alt="A shortwave radio in your terminal, and in your AI assistant"></a></p>

<h1 align="center">etere-cli</h1>

<p align="center"><b>Give your AI assistant, or your terminal, a shortwave radio.</b><br>
The open source command line and MCP server of <a href="https://etereai.com">Etere.AI</a>.</p>

<p align="center">
<a href="https://www.npmjs.com/package/etere-cli"><img src="https://img.shields.io/npm/v/etere-cli" alt="npm version"></a>
<a href="https://github.com/etere-ai/etere-cli/actions/workflows/test.yml"><img src="https://github.com/etere-ai/etere-cli/actions/workflows/test.yml/badge.svg" alt="tests"></a>
<a href="LICENSE"><img src="https://img.shields.io/npm/l/etere-cli" alt="MIT license"></a>
<a href="https://glama.ai/mcp/servers/etere-ai/etere-cli"><img src="https://glama.ai/mcp/servers/etere-ai/etere-cli/badges/score.svg" alt="etere-cli on Glama"></a>
<a href="https://etereai.com/mcp/"><img src="https://img.shields.io/badge/website-etereai.com-e8963a" alt="etereai.com"></a>
</p>

<p align="center">
<a href="#install-in-your-assistant">Install</a> ·
<a href="#the-command-line">Command line</a> ·
<a href="#what-an-assistant-can-do">Tools</a> ·
<a href="#safety-and-privacy">Safety</a> ·
<a href="#contributing">Contributing</a>
</p>

![Etere.AI on the Mac: amber display on 14.210 MHz, S-meter, tuning dial, spectrum and waterfall](https://raw.githubusercontent.com/etere-ai/etere-cli/main/docs/mac.webp)

[Etere.AI](https://etereai.com) is a radio receiver for the Mac that looks and works like a transceiver on a desk. It
listens through public web receivers all over the world (KiwiSDR, OpenWebRX, UberSDR, SpyServer): no antenna and no radio
needed. This package lets something other than your hand turn its knobs: the `etere` command from a shell, or an
[MCP](https://modelcontextprotocol.io) server for Claude Code, Claude Desktop, Codex, Gemini CLI, DeepSeek Harness, Cursor,
VS Code, Cline, opencode and any other MCP client.

> "Tune to the 40 m FT8 frequency, start the decoder and tell me who is calling CQ."
>
> "Which Italian shortwave broadcasts are on air right now? Play the one with the strongest signal."

It is **receive only** from here: there is no push-to-talk, ever.

## How it works

```
assistant ── MCP over stdio ──┐
                              ├── etere-cli ── Unix socket ── Etere.AI ── web receivers
terminal ──── etere command ──┘
```

The package has no dependencies and opens no network port. The app announces its own tools, so a newer Etere.AI can offer
more than this README lists.

## Requirements

- A Mac with [Etere.AI](https://etereai.com) open
- **Etere.AI 3.0 or later.** If the App Store still offers you an earlier version, 3.0 is on its way: until then almost
  every command answers `app_too_old`
- In the app: **Settings > Terminal** switched on (Impostazioni > Terminale)
- Node.js 18 or later

## Install in your assistant

**Claude Code**, as a plugin with the radio tools and a skill that knows how to use them:

```
/plugin install etere --marketplace etere-ai/etere-cli
```

**Codex**, as a plugin:

```sh
codex plugin marketplace add etere-ai/etere-cli
codex plugin add etere@etereai
```

**Gemini CLI**, as an extension:

```sh
gemini extensions install https://github.com/etere-ai/etere-cli
```

**DeepSeek Harness**, as a plugin (use the name of your profile):

```sh
dsh plugin --profile web add etere-cli
```

**Any of these**, without a plugin:

```sh
npx -y etere-cli mcp install claude-code
npx -y etere-cli mcp install claude-desktop
npx -y etere-cli mcp install codex
npx -y etere-cli mcp install gemini
npx -y etere-cli mcp install cursor
npx -y etere-cli mcp install vscode
npx -y etere-cli mcp install cline
npx -y etere-cli mcp install opencode
```

Then restart the assistant. The installer saves a copy of the file it changes, touches only its own `etere` entry and
does nothing if it is already there. To see the snippet without writing anything, add `--print`.

For any other MCP client, run `npx -y etere-cli mcp` over stdio:

```json
{ "mcpServers": { "etere": { "command": "npx", "args": ["-y", "etere-cli", "mcp"] } } }
```

## Where to find it

[npm](https://www.npmjs.com/package/etere-cli), the
[MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=com.etereai/etere) as
`com.etereai/etere`, and [Glama](https://glama.ai/mcp/servers/etere-ai/etere-cli), where you can read
what every tool does before you install anything.

## The command line

```sh
npm install -g etere-cli
```

```sh
etere doctor                      # is everything connected?
etere now                         # find something on the air and stay on it
etere now cb it                   # people talking on 27 MHz, heard from Italy
etere on
etere tune 7074 usb
etere state
etere decode ft8 && sleep 60 && etere decodes 20
etere receivers 9635 50.1,8.7
etere schedule "49 m" --language Italian
etere scan start
etere search canary
etere heard
etere spots 20 voice               # who was just reported on 20 metres
etere satellites 5                # the next five passes
etere ask "find me hams talking on 20 metres"
```

The workshop, with or without the radio open:

```sh
etere new embed "My knob"          # a sketch that already tunes the radio, in ~/Etere Studio
etere new uno "My Uno"             # the same for an Arduino Uno or, with d1mini, an ESP8266
etere build "My knob"              # compiled for the board, with nothing to install
etere sim run "My knob"            # on the simulated board, if you have Etere Hardware Simulator
etere sim turn 3                  # its knob; etere sim --help lists the rest
etere check module.json           # is a module ready for the rack of Etere.AI?
etere hardware embed              # the parts of a board and the GPIO of each pin
etere shop display                # what to buy for it, with prices and links (affiliate links: you pay the same)
etere community                   # projects people have shared; community get <id> makes a copy
etere share "My knob" --about "Tunes in steps of 5 kHz" --by EA8XYZ --mit
```

`etere build` sends the source to the compiler of [Etere Studio](https://studio.etereai.com), which does not keep it. It takes any
folder with an Arduino sketch: `etere build ./sketch dial`.

`--json` works everywhere. `etere help` lists every command; the Italian names of the app (`stato`, `sintonizza`,
`ricevitori`, ...) work too.

**Tab completion** of commands, modes and decoders, for zsh, bash and fish. Add the line for your shell to its
startup file and open a new terminal.

For zsh, in `~/.zshrc`, **after** `compinit`. If your file does not run `compinit` yet (frameworks such as Oh My Zsh
do it for you), add the first line too:

```sh
autoload -Uz compinit && compinit
eval "$(etere completions zsh)"
```

For bash, in `~/.bash_profile` or `~/.bashrc`:

```sh
eval "$(etere completions bash)"
```

For fish, in `~/.config/fish/config.fish`:

```sh
etere completions fish | source
```

| Exit code | Meaning |
|---|---|
| 0 | done |
| 1 | the radio refused |
| 2 | wrong usage |
| 3 | the app does not answer |
| 4 | waiting for your SÌ on the app's screen |
| 5 | a paid unit of the app |

## What an assistant can do

`listen_now`, `get_state`, `power`, `tune`, `set_mode`, `set_volume`, `set_squelch`, `set_filter`, `search_stations`, `go_to`,
`nearby_receivers`, `select_receiver`, `start_scan`, `stop_scan`, `next`, `set_decoder`, `read_decodes`,
`get_schedule`, `listen_schedule`, `sweep_bands`, `heard`, `propagation`, `spots`, `hear_spot`, `satellites`, `hear_satellite`, `aircraft`, `mount_module`, `save_memory`, `list_memories`,
`lookup_callsign`, `send_dtmf`, and for who builds things `list_projects`, `new_project`, `compile_firmware`, `check_module`, plus whatever a newer version of the app announces.

Every answer is structured: `{"ok": true, "freq_khz": 7074, "s_meter_db": -81, ...}` or
`{"ok": false, "error": "..."}`.

## Safety and privacy

- **Receive only.** Nothing here keys a transmitter.
- Joining a voice network (AllStarLink, M17, EchoLink, Mumble, Zello) or sending DTMF always waits for you to press
  **SÌ** on the app's screen. An assistant cannot answer for you.
- Paid units stay paid: asked for one you have not bought, the app opens its sheet and answers `module_not_purchased`.
- Text received over the air (decodes, station names, RDS) is marked as untrusted data for the assistant.
- The package talks to the app through a Unix socket inside the app's sandbox. No network port is opened. It has no
  dependencies and sends nothing anywhere by itself. If it crashes it prints a link to a GitHub issue already written:
  you read it, and post it if you want.
- `etere ask` goes through Etere's own operator AI and uses one Etere credit per question. Nothing else does: your
  assistant uses its own model.

## Troubleshooting

`etere doctor` says what is missing. If macOS asks whether your terminal or assistant may "access data from other
apps", allow it: the socket lives in Etere.AI's folder.

## What is open source here

Everything in this repository: the command, the MCP server, the installer for the assistants and the
[list of tools](etere-tools.json), under the MIT license. The Etere.AI app itself is a separate commercial app and its
source is not here.

The code is developed next to the app and copied here at each release.

## Contributing

We are looking for people to build this with. There are no dependencies to install, and the tests need neither the app nor a
radio:

```sh
git clone https://github.com/etere-ai/etere-cli
cd etere-cli
node --test
```

- **New here?** Take a [good first issue](https://github.com/etere-ai/etere-cli/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22):
  each one says which file to open.
- **Want something bigger?** Look at [help wanted](https://github.com/etere-ai/etere-cli/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22).
- **You own a receiver or a radio?** [Tell us how it behaves](https://github.com/etere-ai/hardware).

| Where | What |
|---|---|
| `src/commands.js` | every command of the terminal, and `etere help` |
| `src/mcp.js` | the MCP server |
| `src/bench.js` | the socket that reaches the app |
| `src/install.js` | writes the server into each assistant's settings |
| `src/print.js` | how answers look to a person |
| `src/doctor.js` | `etere doctor` |

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it is short, and it says what will not be merged.

## Etere.AI on other devices

| iPhone Duo | Apple Watch | Android |
|---|---|---|
| <img src="https://raw.githubusercontent.com/etere-ai/etere-cli/main/docs/iphone-duo.webp" height="260" alt="Etere.AI on the inner display of iPhone Duo"> | <img src="https://raw.githubusercontent.com/etere-ai/etere-cli/main/docs/apple-watch.webp" height="260" alt="Etere.AI on Apple Watch"> | <img src="https://raw.githubusercontent.com/etere-ai/etere-cli/main/docs/android.webp" height="260" alt="Etere.AI on an Android phone"> |
| [With the iPhone app](https://etereai.com/iphone-duo/) | [With the iPhone app](https://etereai.com/apple-watch/) | [On Google Play](https://play.google.com/store/apps/details?id=com.andreapiani.etere) |

This package drives the Mac app only.

## License

[MIT](LICENSE), for this package only. Made by [Etere.AI](https://etereai.com).
