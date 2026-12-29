# Rokid Sales Copilot · 展厅助手

用三张虚构接待卡测试两条路径。镜腿滑动或语音唤醒会请求中文单句识别，在眼镜页面选择卡片。电脑控制台通过 WebSocket 给指定页面推送卡片编号，收到页面回执后显示往返时间。

## 在 Mac 上部署到已有的 Nginx 主机

需要 Node.js 24+、npm、OpenSSL 和本机已有的 SSH 包装脚本。脚本需接受一个远程命令参数，支持二进制标准输入，允许非交互 sudo。先核对交接文档和目标主机。公网证书须匹配目标 IPv4。Nginx 已将 HTTPS 请求转到 127.0.0.1:8787，保留 /ws 路径与 Upgrade 头，并转发控制接口的 Authorization 和 X-Device 头。

在仓库根目录执行，替换以下两个变量。

```bash
SSH_HELPER="/absolute/path/to/demo-ssh"
IP="your-server-ip"
bash scripts/deploy.sh "$SSH_HELPER" "$IP"
```

脚本先检查 SSH 标准输入和 Compose，安装锁定依赖、运行测试，然后只上传服务所需文件。在 /srv/rokid/sales-copilot/releases 下保留版本，使用独立的 rokid-sales-copilot Compose 项目。容器只映射到宿主机回环地址。首次部署在服务器生成权限为 600 的 .env，后续复用。不会修改 Nginx、证书、续签或防火墙。

容器健康检查失败时尝试恢复上一版本。公网检查失败会保留已启动的本地服务供排查，不自动修改代理。检查通过时会打印三条 ACK 和 Studio 文件夹路径，并在 Mac 打开文件夹和控制台。公网检查使用一个临时测试连接，不会给正在演示的设备发送消息。

## 运行演示

1. 在 [AIUI Studio](https://aiui.rokid.com/) 选择「新建智能体 → 本地导入」，选脚本生成的 rokid-aiui-* 文件夹本身。确认根目录有 app.json 和 pages。仓库原始 apps/aiui 指向本机，导入旧草稿不会自动更新。
2. 在「模拟调试」点击下载图标旁的圆形播放按钮「直接运行智能体」。页面首行显示临时配对码。单击镜腿，验证客户、政策、竞品循环切换。
3. 在 Mac 执行下面的命令，将令牌粘贴到自己服务器的 HTTPS 控制台。清空剪贴板，输入当前配对码。不要将令牌发给别人或粘贴到 Studio。
4. 依次点击 03、02、01。应看到竞品沟通、模拟报价和张先生。回执衡量服务器发出指令到收到页面确认的时间，不包含绘制时间。掉线后页面自动重连，配对码随之变化。连接每 30 分钟更新一次。
5. 在镜腿操作区向前或向后滑动，或用语音唤醒。允许麦克风后分别测试「现在有什么优惠」「小米 YU7 怎么样」「张先生之前看过什么车」。每句重新触发一次，识别中再次滑动会取消。观察末行识别文本和卡片编号。无匹配时保留原卡，15 秒超时后可重试。

```bash
bash scripts/copy-token.sh "$SSH_HELPER"
# 粘贴到控制台后清空剪贴板
pbcopy </dev/null
```

## 排查与验证

| 现象 | 检查 |
|---|---|
| 离线 | 确认已导入生成的公网工程，再检查证书、/health、/ws 是否保留路径并返回 101 |
| 401 / 409 | 分别检查控制令牌、当前配对码 |
| 429 / 504 | 降低频率或检查页面是否仍在前台，超时并不证明页面没收到指令 |
| 识别失败 network | 核对运行环境的识别服务与网络。原生识别与本项目的推送服务相互独立 |
| 未提供语音识别 | 当前运行时没有提供 SpeechRecognition，换用支持该能力的 Studio 或设备 |

仅重跑公网验证，不重建容器。不要用跳过证书校验的方式传递令牌。

```bash
"$SSH_HELPER" 'sudo -n cat /srv/rokid/sales-copilot/.env' | sed -n 's/^CONTROL_TOKEN=//p' | node scripts/smoke.mjs "https://$IP"
```

## 本地开发

```bash
npm ci
npm test
export CONTROL_TOKEN="$(openssl rand -hex 32)"
printf %s "$CONTROL_TOKEN" | pbcopy  # macOS
npm start
```

本地控制台 http://127.0.0.1:8787 。在同一电脑导入 apps/aiui 或 GitHub 子目录 https://github.com/dizzyhot/rokid-sales-copilot/tree/main/apps/aiui 。浏览器或宿主可能限制本地连接。可选运行 Rokid CLI 检查和预览。

```bash
npx --yes --package=@yodaos-pkg/aix-cli@1.0.0 aix check apps/aiui
npx --yes --package=@yodaos-pkg/aix-cli@1.0.0 aix preview apps/aiui --launch
```

自动化测试包含页面逻辑、模拟识别事件、隔离推送、异常回执及真实回环 TLS 握手。它们不验证真实语音准确率、外网证书或佩戴体验。ASR 日志记录启动至最终结果的时长，包含说话时间。

## 数据边界

仅限模拟数据。任何访问者都能打开控制台、申请自己的空白设备会话，无法仅凭配对码控制推送。仅持有控制令牌且指定目标码的操作者可发送预置卡片编号。单实例最多同时连接 32 个客户端，连接与已授权命令分别限制每 10 秒 40 次。测试服务不适合真实客户数据或长期公开运营。应用不向自建服务上传音频或转写，语音数据处理取决于宿主识别服务。请勿提交真实客户资料、生成的公网工程、令牌或 SSH 配置。

[语音 API](https://open.rokid.com/aiui/api/ai/speech-recognition?lang=zh-CN&version=0.21.0) · [页面事件](https://open.rokid.com/aiui/framework/open-agent-format/page/events?lang=zh-CN&version=0.21.0)
