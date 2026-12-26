const { handleUpdate } = require("./bot.js");
const token = process.env.BOT_TOKEN;
async function main() {
  console.log("support-bot polling...");
  try {
    await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ commands: [
        { command: "start", description: "开始客服" },
        { command: "help", description: "使用说明" },
      ] }),
    });
  } catch (e) { console.error(e.message); }
  let offset = 0;
  while (true) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates?timeout=30&offset=${offset}`);
      const d = await r.json();
      for (const u of d.result || []) { offset = u.update_id + 1; await handleUpdate(token, u).catch(e => console.error(e.message)); }
    } catch (e) { console.error(e.message); await new Promise(r => setTimeout(r, 3000)); }
  }
}
main();
