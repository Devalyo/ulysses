const fs = require('node:fs');
const path = require('node:path');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) process.loadEnvFile(envPath);

const configPath = path.join(__dirname, 'config.json');
const file = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath, 'utf8')) : {};

/// accepts "id", "id1,id2" or ["id1", "id2"]
function toList(value) {
    return (Array.isArray(value) ? value : String(value ?? '').split(','))
        .map((id) => String(id).trim())
        .filter(Boolean);
}

// environment variables win over config.json, so hosting services don't need the file
module.exports = {
    token: process.env.DISCORD_TOKEN || file.token,
    clientId: process.env.DISCORD_CLIENT_ID || file.clientId,
    guildIds: toList(process.env.DISCORD_GUILD_ID || file.guildId),
    pookies: toList([file.pookie ?? '', file.pookieAlt ?? '']),
    youtubeCookie: process.env.YOUTUBE_COOKIE || undefined,
    gemini: {
        apiKey: process.env.GEMINI,
        model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        prompt: (process.env.JAILBREAK ?? '') + (process.env.EMIRIPROMPT ?? ''),
    },
};
