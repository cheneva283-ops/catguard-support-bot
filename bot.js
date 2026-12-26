// 客服机器人：自助 FAQ + 转人工双向转发（独立机器人，不进群管）
async function tg(token, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json().catch(() => ({}));
}
const send = (t, c, text, extra = {}) => tg(t, "sendMessage", { chat_id: c, text, ...extra });
const fs = require("fs"), path = require("path");
const DATA = path.join(__dirname, "data.json");
let store = { support: {} };
try { store = JSON.parse(fs.readFileSync(DATA, "utf8")); } catch {}
if (!store.support) store.support = {};
const save = () => { try { fs.writeFileSync(DATA, JSON.stringify(store)); } catch {} };
const SUPPORT_TTL = 24 * 60 * 60 * 1000; // 转人工会话 24 小时后自动回到自助

function inSupport(userId) {
  const s = store.support[userId];
  if (!s) return false;
  if (Date.now() - (s.time || 0) > SUPPORT_TTL) { delete store.support[userId]; save(); return false; }
  return true;
}
async function toHuman(token, chatId, user, owner, text, sorry) {
  store.support[user.id] = { name: user.first_name, time: Date.now() }; save();
  await send(token, chatId, sorry
    ? "抱歉喵，已转人工，主人看到会回复。想回自助问答发「结束人工」。"
    : "已转人工喵，请稍等，主人看到会回复。想回自助问答发「结束人工」。");
  if (owner) await send(token, owner, `客服转人工：${user.first_name}\n${text}\n回复这条消息即可转告对方。（ID ${user.id}）`);
}

async function handleUpdate(token, update) {
  const msg = update.message;
  if (!msg || !msg.text || !msg.from) return;
  const chatId = msg.chat.id, user = msg.from, text = msg.text.trim();
  const owner = String(process.env.OWNER_ID || "");
  // 只在私聊工作，群里不抢话
  if (msg.chat.type && msg.chat.type !== "private") {
    if (/^\/(start|help)/.test(text)) await send(token, chatId, "客服请私聊我喵，直接发问题就行。");
    return;
  }
  if (text === "/start" || text === "/help") {
    await send(token, chatId, "你好喵，我是客服机器人。\n直接发问题，我会尽量回答；解决不了发「转人工」找真人。");
    return;
  }
  if (text === "结束人工" || text === "返回自助") {
    delete store.support[user.id]; save();
    await send(token, chatId, "好喵，已回自助问答，直接发问题就行。");
    return;
  }
  // 主人回复转人工通知 -> 转告对方（取最后一个 ID，防昵称里塞假 ID）
  if (String(user.id) === owner && msg.reply_to_message) {
    const ids = [...(msg.reply_to_message.text || "").matchAll(/（ID (\d+)）/g)];
    if (ids.length) { await send(token, ids[ids.length - 1][1], `主人回复：${text}`); await send(token, chatId, "已转告喵。"); return; }
  }
  if (text === "转人工") { await toHuman(token, chatId, user, owner, text, false); return; }
  if (inSupport(user.id) && owner && String(user.id) !== owner) {
    await send(token, owner, `客服消息：${user.first_name}\n${text}\n回复这条消息转告对方。（ID ${user.id}）`);
    await send(token, chatId, "已转告主人喵。");
    return;
  }
  // 不爽/投诉优先于 FAQ：哪怕话里带节点、签到等词，也直接转人工
  if (/不爽|生气|投诉|没用|解决不了|人工|真人|客服/.test(text)) {
    await toHuman(token, chatId, user, owner, text, true); return;
  }
  const faq = [
    [/怎么用|使用|添加|拉.*群/, "把 @cat_group_guard_bot 拉进群并设为管理员即可喵，菜单点按钮直接用，命令备用。"],
    [/申诉|解封|禁言/, "首次违规点申诉卡片答题，第二次群主决定，第三次直接踢喵。"],
    [/广告|骂人|拦截/, "机器人自动删广告/骂人消息并扣猫条，阶梯处罚喵。"],
    [/签到|猫条|积分/, "群里发 /sign 签到得猫条，/me 看余额喵。"],
    [/节点|pool|订阅/, "节点池在监测群 https://t.me/pool_filter_watch 喵。"],
  ];
  for (const [re, ans] of faq) if (re.test(text)) { await send(token, chatId, ans); return; }
  await send(token, chatId, "收到喵。常见问题直接问我，解决不了发「转人工」。");
}
module.exports = { handleUpdate };
