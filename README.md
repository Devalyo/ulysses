A discord music bot that I built for me and my friends using the discord.js API wrapper. Uses slash commands.

<img src="https://github.com/user-attachments/assets/e4cecf4e-8722-4ebb-a795-8da087696f06" alt="screenshot" height=400px>

### Running it

Needs Node.js 22.22.2+, 24.15+ or 26+.

1. `npm install`
2. Copy `config.example.json` to `config.json` and fill in `token` and `clientId`.
3. For `/say`, copy `.env.example` to `.env` and set `GEMINI`.
4. `npm run deploy` to register the slash commands. With an empty `guildId` they are registered in every server; with one id or a list, only in those.
5. `npm start`

If commands show up twice after switching from `guildId` to every server, run `npm run deploy -- --clear` with the old `guildId` still set, then empty it and deploy again.

`npm test` runs the tests.

### TODO
- ~~Deal with forced disconnects~~
- ~~Segment connections~~
- ~~Implement autocomplete query in play~~
- ~~Fix blocking in some functions~~
- ~~Add support for multiple server connections~~
