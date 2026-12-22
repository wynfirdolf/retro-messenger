<div align="center">

<img src="build/icon.png" width="128" alt="Retro Messenger icon">

# Retro Messenger

**Chat with Claude Code and ChatGPT like it's 2004.**

Contact list, display pictures, emoticons, nudges and "… says:" messages.<br>
Every conversation is a real Claude Code or ChatGPT (Codex) session running on your machine.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey)
![Languages](https://img.shields.io/badge/UI-English%20%7C%20T%C3%BCrk%C3%A7e-orange)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)

[**⬇️ Download for macOS or Windows**](../../releases/latest) · [Features](#features) · [Install](#install) · [Run from source](#run-from-source) · [🇹🇷 Türkçe](README.tr.md)

<br>

<img src="docs/hero.png" alt="Retro Messenger: contact list, conversation window and notification toast" width="100%">

</div>

---

## What is it?

Retro Messenger is a desktop app for using [Claude Code](https://code.claude.com) through an interface that brings back the instant messengers of the early 2000s.

It runs the `claude` command already installed on your computer, so your subscription, settings, plugins and MCP servers all work as usual. Claude reads and edits your files and runs commands. You just write to it the way you used to write to your friends.

> 💡 This project was inspired by **[CMSN](https://cmsn.app)**, the Mac app that first put Claude Code in a Messenger-style chat window. See [Credits](#credits).

## Features

<table>
<tr>
<td width="50%" valign="top">

### 👥 Contact list
Each chat is a "contact" that works in one project folder. The icon color shows its state:

- 🟢 idle
- 🟡 Claude is working ("Typing…")
- 🟠 unread reply

Pin and rename your chats, and sort them into groups of your own. Set a personal message and a status (Online, Busy, Away).

</td>
<td width="50%"><img src="docs/list.png" alt="Contact list"></td>
</tr>
<tr>
<td width="50%"><img src="docs/emoticons.png" alt="Emoticon picker"></td>
<td width="50%" valign="top">

### 💬 Conversation window
- "… says:" messages, with replies that stream in live.
- Claude's actions (reading, editing, running commands) appear as grey lines.
- Code blocks have syntax colors and a **Copy** button.
- Big display pictures on the side and a "… is typing a message" status bar.
- Classic shortcuts like `:)` `(Y)` `<3` `(H)` turn into emoji, and there's an emoticon grid too.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📳 Nudge
The Nudge button shakes the window, plays a sound and tells Claude you want its attention. Claude answers with a short note on where things stand, which makes it the most fun way to check on a long task. If Claude is in the middle of something, the nudge waits and gets its answer as soon as that step is done.

### 🔔 Notifications
When a reply arrives while the window is in the background:

- a sound plays,
- a toast pops up in the corner,
- the Dock icon bounces and shows a badge (on Windows, the taskbar button flashes and gets a red dot).

Each contact shows what it's doing: 🟡 working, 🔴 waiting for your permission, 🟣 waiting for your answer (a question card is open, or the reply ended with a question), 🟠 a new reply you haven't read.

**When you come back:** if a reply finishes while you're away, a one-line summary appears in the chat and under the contact, e.g. `✅ Fixed ContactForm.tsx · ⛔ login test needs TEST_API_URL · 🙋 Add a default?`. A small model (Claude Haiku) writes it in a separate call, so the conversation itself isn't affected; turn it off in **Settings → Messages**.

Set your status to "Busy" to silence all of it.

</td>
<td width="50%" align="center"><img src="docs/toast.png" alt="Notification toast" width="300"><br><br><img src="docs/signin.png" alt="Sign-in screen" width="260"></td>
</tr>
<tr>
<td width="50%"><img src="docs/import.png" alt="Open a past conversation"></td>
<td width="50%" valign="top">

### 🕘 Continue terminal conversations
Started something in the terminal with `claude`? Click **Open a past conversation** at the bottom of the contact list. You'll see every Claude Code conversation on your machine, with its title, folder and how long ago it was used. Pick one and it joins your contact list with its full history. Claude remembers everything, so you just keep talking.

</td>
</tr>
</table>

### 🤖 Claude and ChatGPT
Click **Start a new chat** and choose one of four:

- **Claude chat:** a regular Claude conversation, like the Claude app, with no project folder. It uses the Claude already signed in on your computer; Claude can search the web and read files you send.
- **ChatGPT chat:** the same for ChatGPT, using the ChatGPT account already signed in on your computer, with web search.
- **Claude Code** in a project folder, for coding.
- **ChatGPT (Codex)** in a project folder.

<img src="docs/newchat.png" alt="Start a new chat menu" width="300">

 ChatGPT chats use the Codex CLI that comes with the ChatGPT app (or one on your PATH) and the ChatGPT account already signed in on your computer, so there's no login in Retro Messenger. You pick the model from your account's list (GPT-6.2-Sol, Astra…), the reasoning effort, and how much it may touch: read only, edit the project folder, or full access. ChatGPT chats get a green badge in your contact list.

<img src="docs/chatgpt.png" alt="A ChatGPT chat" width="70%">

### 💾 Export a conversation
Click **💾 Export** in a conversation (or right-click it in the contact list and choose **Export…**) and save it as **Markdown** or a self-contained **HTML** page. The file has the whole conversation with times, your font colors, attachment names and a short header; the HTML adapts to light and dark mode.

### ⌨️ Slash commands
Type **/** in the message box to see the commands you can use. Claude chats list the same commands Claude Code has in the terminal — **/compact**, **/context**, **/usage**, **/code-review**, your skills and plugin commands — each with a short description. Use **↑ ↓** to choose, **Tab** to fill it in, **Enter** to run it. A few work in every chat, ChatGPT ones too: **/clear** (start a new session), **/export** and **/nudge**. Tables in replies (like the one **/context** prints) are shown as real tables.

<img src="docs/slash.png" alt="Slash command menu" width="70%">

### ⏰ Send a message later
Write your message, click **⏰ Later** and choose when it goes out:

- **When the usage limit resets**, so Claude picks the work up again on its own (Claude chats only),
- in an hour, tomorrow morning, or at any time you pick.

Waiting messages are listed above the message box, where you can send them right away or cancel them. If Claude is still busy at that moment, the message goes out as soon as the reply ends. Retro Messenger has to be running and the computer awake. A message that was missed by more than an hour (12 hours for "when the limit resets") isn't sent by surprise: it's marked as missed and waits for you.

<img src="docs/later.png" alt="Send a message later" width="70%">

### 🖥️ Menu bar and tray icon
An icon in the Mac menu bar, or next to the clock on Windows, shows how things are going without opening a window: 🔴 waiting for your permission, 🟣 waiting for your answer, 🟡 working, 🟠 a new reply, 🟢 idle. On a Mac there's a count next to it, and the percentage once 80% of your 5-hour limit is used.

Click it for your limits, what each chat is doing and what's scheduled; click a chat to open it. Right-click it to change your status, open Settings or quit.

**On Windows**, closing the windows no longer quits the app: it stays next to the clock, so scheduled messages and notifications still come through. To quit, right-click the icon. You can change both in **Settings → Appearance**.

<img src="docs/tray.png" alt="Menu bar icon with its window open" width="60%">

### 🔎 Search and groups
- **Search:** the box at the top of the contact list also looks inside the messages of every chat. Click a result and the conversation opens at that message, with the words highlighted. The last 500 messages of each chat are searchable.
- **Groups:** right-click a chat and choose **Move to group → New group…**, or just drag it onto a group. Right-click a group's name to rename, move or delete it; deleting a group keeps its chats.

<img src="docs/search.png" alt="Searching in messages" width="300">

### 📎 Send files and images
Click **📎 Send files**, drag files onto the conversation, or paste with ⌘V / Ctrl+V (screenshots too). They wait in a tray above the message box until you hit Send. Claude sees images right away, without opening them. For other files and folders it gets the path and opens them itself; if they're outside the project folder, you'll get a permission card first. In the history, images show as thumbnails and files as chips; click one to open it.

<img src="docs/files.png" alt="Sending files and images" width="70%">

### 🔐 Permission prompts
When Claude wants to run a command, edit a file or start on a plan, a yellow card pops up in the conversation showing exactly what it wants to do: the command, the diff, or the plan. Choose **Allow**, **Always allow this session** or **Deny**. If the window is in the background you get a sound, a toast and a bouncing Dock icon (a flashing taskbar button on Windows), and the contact turns red in your list. Pick how much Claude may do on its own for each chat:

| Permissions | Claude asks before… |
| --- | --- |
| Ask before every change | any edit or command |
| Allow edits, ask for commands *(default)* | running commands |
| Plan mode | starting work; it plans first, you approve |
| Full access | nothing |

<img src="docs/permission.png" alt="Permission card" width="70%">

### 🙋 Question cards
When Claude needs you to decide something, the choices appear as a card in the conversation. Click an option, pick several when the question allows it, or write your own answer. You can also skip it, and Claude carries on without one. The contact turns purple in your list until you answer. (Claude chats only.)

<img src="docs/question.png" alt="Question card" width="70%">

### ⭐ Copy, quote, send again, star
Right-click any message to copy it, quote it in your next message, send your own message again, or star it. The **⭐ Starred** button at the top of a conversation lists its starred messages and takes you to them. Starred messages are kept when old ones are cleared from a long chat.

### 🖼️ Conversation backgrounds
Click **🖼️** under the conversation and pick a background: hills, sunset, night sky, dots, gingham, notebook, hearts, or a picture of your own. Each chat can have its own, or use one in every chat. Backgrounds are softened so the text stays readable, in light and dark mode.

<img src="docs/background.png" alt="Choosing a conversation background" width="70%">

### 🪟 Window colors
Blue, silver or olive green, just like the old desktop themes. Choose one in **Settings → Appearance**; each also has a dark version.

<img src="docs/skins.png" alt="Blue, silver and olive green windows" width="100%">

### 🎨 Your own font and color
Just like the old days: click **A Font** under the conversation and pick a font, **B** / *I* / U / S, and a color. Your messages, and even the box you type in, show up in that style. Choose from classics like Tahoma and Georgia or 14 Google Fonts, from Comic Neue to Press Start 2P, or upload your own **.ttf / .otf / .woff / .woff2** file in **Settings → Fonts** and it shows up right there too. The bundled fonts ship with the app, so they work offline. On the dark theme, dark colors are lifted automatically so they stay readable.

<img src="docs/fonts.png" alt="Font and color picker" width="70%">

### 🌙 Dark mode
For late-night coding. Choose **Automatic** (follows your system), **Light** or **Dark** from the 🌓 menu at the bottom of the contact list.

<img src="docs/dark.png" alt="Retro Messenger in dark mode" width="100%">

### 🔊 Your own sounds
Every sound (app opens, app quits, sign in, sign out, new message, nudge) can be replaced: drop an `mp3`, `wav` or `ogg` named after the event (`nudge.mp3`, `login.wav`, …) into the `sounds` folder. **Settings → Sounds** has switches to turn all sounds off, or just the start and quit sounds, and shows what is custom and opens the folder. A file that is missing or broken just falls back to the built-in sound. The folder holds a `README.txt`, and [docs/SOUNDS.md](docs/SOUNDS.md) is the guide: file names, maximum length per sound (0.5 to 5 s), formats (MP3 128 kbps CBR / 44.1 kHz, WAV 16-bit 44.1 kHz) and size (2 MB).

### ⚙️ And also
- **Model, version and effort** for each chat. Pick a family (Fable, Opus, Sonnet, Haiku), then a version (for example Opus 5.5, 5 or 4.8) or "Latest". Effort runs from Low to Max; levels a model doesn't support are hidden.
- A **usage bar** that shows Claude's 5-hour usage limit, and a **warning when 80% of it is used** (once per window; switch it off in **Settings → Messages**).
- **Light and dark themes**, automatic by default.
- **English and Turkish** UI. It follows your system language, and you can switch it from the contact list.
- Chats and Claude sessions pick up where they left off after you restart the app.
- All sounds are generated in the app; there are no external audio files.

## Install

### Prebuilt app (macOS, Apple Silicon)

1. Download the `.dmg` from the [Releases](../../releases/latest) page.
2. Open it and drag **Retro Messenger** into **Applications**.
3. The app isn't notarized by Apple, so macOS warns you on first launch. Go to **System Settings → Privacy & Security** and click **Open Anyway**. Or run this in the terminal:
   ```bash
   xattr -dr com.apple.quarantine "/Applications/Retro Messenger.app"
   ```

### Prebuilt app (Windows, 64-bit)

1. Download `Retro-Messenger-Setup-X.Y.Z-x64.exe` from the [Releases](../../releases/latest) page.
2. Run it. It installs for your user only (no admin rights needed) and opens the app.
3. The installer isn't code-signed, so Windows SmartScreen may say "Windows protected your PC". Click **More info → Run anyway**.
4. **Updates are automatic.** The app checks GitHub for a newer release and downloads it in the background. On Windows it installs when you quit from the icon next to the clock (or right away with **Settings → About → Restart and install**); on macOS, since the app isn't signed with an Apple Developer ID, click **Restart and install** to swap it in and reopen. You can turn checking off in the same place.

**Requirement:** at least one of these, installed and signed in:
- [Claude Code](https://code.claude.com): run `claude` in the terminal once.
- The [ChatGPT app](https://chatgpt.com/download) (it includes Codex) or the [Codex CLI](https://github.com/openai/codex): sign in once.

### Run from source

```bash
git clone https://github.com/wynfirdolf/retro-messenger.git
cd retro-messenger
npm install
npm start
```

npm 11 may skip install scripts by default. If `npm start` says "Electron failed to install correctly", run `node node_modules/electron/install.js` once.

### Packaging

| Command | What it does |
| --- | --- |
| `npm run install:mac` | Builds the app, signs it locally and installs it to `/Applications` |
| `npm run dist:mac` | Produces a `.dmg` in `dist/` |
| `npm run dist:win` | Produces a Windows installer (`.exe`) in `dist/`; run it on Windows |

## How it works

```
┌──────────────┐   IPC   ┌───────────────┐   stdin/stdout (stream-json)   ┌──────────────┐
│  UI          │ ◄─────► │  Electron     │ ◄────────────────────────────► │  claude -p   │
│  (renderer/) │         │  main process │                                │  (one per    │
└──────────────┘         └───────────────┘                                │   chat)      │
                                                                          └──────────────┘
```

Each chat runs a `claude -p --input-format stream-json --output-format stream-json` process in the background. Replies stream in as they're written. The session ID is saved, so after a restart the conversation continues with `--resume`.

| File | Role |
| --- | --- |
| `main.js` | Windows, IPC, notifications, Dock badge / taskbar dot, nudge |
| `src/claude-session.js` | Runs the `claude` process and simplifies its event stream |
| `src/codex-session.js` | Runs `codex exec --json` for ChatGPT chats and maps its events to the same shape |
| `src/store.js` | Profile and chat history (`data.json` in the user data folder) |
| `src/export.js` | Turns a conversation into Markdown or HTML |
| `src/tray.js` | Menu bar / tray icon and where its window opens |
| `src/wallpapers.js` | Conversation backgrounds, including your own pictures |
| `src/search.js` | Searches the messages of all chats |
| `renderer/highlight.js` | Syntax colors for code blocks |
| `src/history.js` | Reads Claude Code's saved conversations (`~/.claude/projects`) so they can be imported |
| `renderer/i18n.js` | English and Turkish strings |
| `renderer/fonts/` | Message fonts from Google Fonts with their licenses (regenerate with `npm run fonts`) |
| `renderer/models.js` | Model families, versions and the effort levels each one supports |
| `renderer/` | UI: `list` contact list, `chat` conversation window, `toast` notification, `common` shared styles and helpers |

### Adding a language
Copy the `en` block in `renderer/i18n.js`, give it a new language code and translate the strings. The new language shows up in the language menu automatically.

## Known limitations

- ChatGPT (Codex) chats run in a sandbox instead of asking for permission, and replies arrive whole rather than streaming.
- Google Antigravity isn't supported: it has no command-line tool that works outside the Antigravity app.
- On macOS the update install itself isn't code-signed (no Apple Developer ID), so each install is a plain file copy rather than a verified package; it's still a one-click **Settings → About → Restart and install**, just without Apple's signature check.
- Prebuilt releases are for Apple Silicon Macs and 64-bit Windows. Intel Macs can run it from source.

### 👍 Help us sync with claude.ai and chatgpt.com
Chats in Retro Messenger don't show up in the Claude or ChatGPT apps or websites, and your existing chats there can't be opened here. That's because the official command-line tools have no way to do it yet. We've asked for one:

- **Claude:** [anthropics/claude-code#13843](https://github.com/anthropics/claude-code/issues/13843)
- **ChatGPT:** [openai/codex#62754](https://github.com/openai/codex/issues/62754)

If you'd like this too, open the issues and add a 👍. The more people ask, the more likely it gets built.

## Roadmap

- [x] ~~*Windows build*~~
- [x] ~~*In-app permission prompts*~~
- [ ] Upload your own photo as a display picture
- [x] ~~*Font and color choice*~~
- [x] ~~*Export chat history*~~
- [x] ~~*Auto-update*~~

Contributions are welcome. Open an issue or send a pull request.

## Credits

The idea comes from **[CMSN](https://cmsn.app)**, a Mac app that runs Claude Code inside an early-2000s Messenger-style window. If you'd like a polished, native version of this idea, check out CMSN and support its creator. 💙

Retro Messenger is a separate, open-source project written from scratch. It shares no code, artwork or sounds with CMSN.

## Fonts

The message fonts come from [Google Fonts](https://fonts.google.com) and are bundled under their own licenses (SIL Open Font License 1.1, and Apache 2.0 for Permanent Marker). Each license is in `renderer/fonts/licenses/`.

## Legal

Retro Messenger is an independent fan project. It is not affiliated with or endorsed by Microsoft or Anthropic. "MSN" and "Windows Live Messenger" are trademarks of Microsoft; "Claude" is a trademark of Anthropic. The logo, icons and sounds in this app were made from scratch for this project. Display pictures and emoticons use your system's emoji font.

## License

[MIT](LICENSE) © 2026 Wynfirdolf
