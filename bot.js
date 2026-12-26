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
if (!store.verified) store.verified = {};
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
  // 人机验证：首次私聊答对算术题才继续（主人免验，验证结果按用户ID存）
  if (String(user.id) !== owner && !store.verified[user.id]) {
    const pend = store.verified["pend:" + user.id];
    if (pend && text === String(pend.a)) {
      store.verified[user.id] = 1; delete store.verified["pend:" + user.id]; save();
      await send(token, chatId, "验证通过喵 ✅，直接发问题就行，解决不了发「转人工」。"); return;
    }
    const a = 1 + Math.floor(Math.random() * 9), b = 1 + Math.floor(Math.random() * 9);
    store.verified["pend:" + user.id] = { a: a + b, time: Date.now() }; save();
    await send(token, chatId, `先验证一下喵 🧮：${a} + ${b} = ? 直接发答案数字。`); return;
  }
  if (text === "/start" || text === "/help") {
    await send(token, chatId, "你好喵 🐱 我是客服机器人。\n直接发问题，我会尽量回答；解决不了发「转人工」找真人。");
    return;
  }
  if (text === "结束人工" || text === "返回自助") {
    delete store.support[user.id]; save();
    await send(token, chatId, "好喵 ↩️，已回自助问答，直接发问题就行。");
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
    [/怎么用|使用|添加|拉.*群|指令|命令/, "把 @cat_group_guard_bot 拉进群并设为管理员即可喵，菜单点按钮直接用，命令备用。发 /miao 打开菜单。"],
    [/申诉|解封|禁言|封禁|踢/, "首次违规点申诉卡片答题，第二次群主决定，第三次直接踢喵。管理员可用 /unban 用户ID 解封，/resetwarns 用户ID 清警告。"],
    [/广告|骂人|拦截|词库|刷屏/, "机器人自动删广告/骂人消息并扣猫条，阶梯处罚喵：首次警告扣分，负分禁言10分钟，二次禁言1小时，三次踢出封禁。"],
    [/签到|猫条|积分|排行榜|抽奖/, "群里发 /sign 签到得猫条（连签有奖励），/me 看余额，/rank 排行榜，/draw 抽奖（管理员）喵。"],
    [/节点|pool|订阅|美国/, "节点池在监测群 https://t.me/pool_filter_watch 喵，/pool 概况 /us 美国节点 /fresh 新鲜度。住宅是估计，不保证真实家宽。"],
    [/验证|验证码|入群|欢迎|问卷|讨论群/, "新人入群自动欢迎+算术验证喵。讨论群需私聊群管机器人发 /join 答问卷，通过才进；没通过等14天再申请。"],
    [/关键词|自动回复|笔记/, "管理员 /filter 关键词 回复 设置自动回复，/filters 列表，/note 名字 内容 存笔记，发 #名字 查看喵。"],
    [/设置|开关|面板/, "管理员发 /settings 打开按钮面板开关功能喵，私聊 /panel 管理自己的群。"],
    [/收费|免费|价格|多少钱/, "catguard 免费开源喵，仓库 https://github.com/cheneva283-ops/catguard-bot ，MIT 许可。"],
    [/部署|自己搭|源码|仓库|github/i, "源码在 https://github.com/cheneva283-ops/catguard-bot 喵，支持 FadeHost/Netlify 等多平台，README 有步骤。"],
    [/匿名|群主|隐藏/, "匿名管理员也能识别喵，签到不会记到群身份上。"],
    [/警告|处罚|扣/, "发 /mywarns 看自己的警告和处罚记录喵，私聊发能看所有群的。"],
    [/你好|hi|hello/i, "你好喵 👋，直接发问题就行，解决不了发「转人工」。"],
    [/谢谢|感谢/, "不客气喵 😊"],
  ];
  for (const [re, ans] of faq) if (re.test(text)) { await send(token, chatId, ans); return; }
  await send(token, chatId, "收到喵 📩。常见问题直接问我，解决不了发「转人工」。");
}
module.exports = { handleUpdate };
