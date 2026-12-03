🎨 NovelAI V5 Full
默认参考：Character & Style＋Prefer Same Outfit 开＋Strength 1。

【生成参数】
步数 steps：默认 28，范围 1–50。
画幅 size：默认 Square 方图 1024×1024（1:1），也支持 Portrait 竖图、Landscape 横图。
Prompt Guidance（scale）：默认 7，范围 0–10。
Prompt Guidance Rescale（cfg_rescale）：默认 0，范围 0–1。
保存设置：novelaiv5 config steps 28 size Portrait scale 7 cfg_rescale 0.2
单次调整：novelaiv5 draw --steps 28 --size Portrait --scale 7 --cfg-rescale 0.2 提示词

【直接画】
novelaiv5 draw 提示词 [图片]
也可直接发：novelaiv5 提示词
回复一条带图片的消息，再发绘图指令，也能引用图片。

【保存参考，反复画】
novelaiv5 ref [图片]
也可先发 novelaiv5 ref，再在 120 秒内发图片。
保存后：novelaiv5 draw 在花园里读书
参考图仅供本人在当前群聊/私聊使用，重启后仍保留。

【切换参考方式】
novelaiv5 ref character [图片]
novelaiv5 ref style 2 [图片]
novelaiv5 ref outfit [图片]
novelaiv5 ref add outfit [图片] 追加另一种参考
novelaiv5 config mode both same_outfit on strength 1

novelaiv5 ref show 查看参考
novelaiv5 ref clear 清空参考
novelaiv5 draw --no-ref 提示词 仅文字绘图
novelaiv5 cancel 取消等待传图

四种模式：both=角色与画风 / character=角色 / style=画风 / outfit=服装。
每张参考图每次生成附加 5 Anlas，另计生图费用；一次生成一张。
novelaiv5 quota 查看今日剩余额度
更多：novelaiv5 help draw / ref / config / quota

每日计入消耗需小于 300 Anlas，Asia/Shanghai 每日 00:00 重置。
免限额用户由配置文件指定。跨群与私聊共用额度，使用 novelaiv5 quota 查询。
费用未返回时按当前订阅、Opus 使用额度和官方前端公式预估计入；扣费不明的请求保留预留额度