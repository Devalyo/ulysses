/// one line per event, with the time first
module.exports.log = (...parts) => {
    const time = new Date().toLocaleString('sv-SE'); // 2026-12-28 21:30:00
    console.log(`[${time}]`, ...parts);
};
