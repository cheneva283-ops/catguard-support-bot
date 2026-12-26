# catguard-support-bot 客服机器人

独立于群管机器人的客服机器人（@catguard_support_bot），只在私聊工作：
先自助回答常见问题；用户不爽、解决不了或发「转人工」时转给主人，
主人回复通知消息，机器人转告对方。发「结束人工」回自助问答，
转人工会话 24 小时后也会自动回到自助。

## 部署
设置环境变量 `BOT_TOKEN`、`OWNER_ID`，运行 `npm start`（poll.js 轮询）。

## 许可
MIT
