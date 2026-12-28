# rokid-sales-copilot

Rokid Glasses 展厅助手 · AIUI 0.21.0 沉浸式演示。使用虚构数据，三张卡片均预置在页面内。无需眼镜、模型密钥或公司网络。

## 先看卡片

在 [AIUI Studio](https://aiui.rokid.com/) 点击「新建智能体 → GitHub 导入」，粘贴完整子目录地址。

```text
https://github.com/dizzyhot/rokid-sales-copilot/tree/main/apps/aiui
```

在「代码」页确认根目录有 app.json 和 pages。若提示「请先创建Agent的项目文件」，请检查是否打开了空草稿。若无法读取私有仓库，可克隆后在本地浏览器导入 apps/aiui 文件夹，无需公开仓库。

在 Studio 1.4.0 打开「模拟调试」，点击「选择页面」右侧、下载图标旁的圆形播放按钮「直接运行智能体」。看到张先生后，用右侧「镜腿操作 → 单击」依次切换到模拟优惠、竞品沟通并回到客户卡。未启动后台时显示「离线」属预期行为。GitHub 导入是快照，已有草稿不会自动跟进仓库更改。

## 再测电脑推送

使用 Node.js 24 或更高版本。在 Mac 终端执行（已克隆可跳过第一行）。

```sh
git clone https://github.com/dizzyhot/rokid-sales-copilot.git
cd rokid-sales-copilot
npm ci
npm test
npm start
```

1. 在同一电脑打开 http://127.0.0.1:8787 ，保持终端运行。
2. 重新打开 Studio 预览，确认卡片显示「已连接」。
3. 在控制台按 03、02、01 的顺序点击。预览应依次显示 YU7、模拟报价和张先生。发送计数只表示连接数，请核对实际画面。
4. 按 Ctrl+C 停止后台。重新启动后需重新打开预览。

也可在另一个终端触发到店事件。

```sh
curl -X POST -H 'X-Demo: 1' http://127.0.0.1:8787/arrival
```

## 验证范围

- apps/server 使用 Node HTTP 和 ws，将 /arrival、/policy、/competitor 映射到 0、1、2。只向当前连接发送卡片编号，不保存历史。
- npm test 加载实际 .ink 脚本，模拟 setData，验证离线切换、HTTP 触发、WebSocket 收取和页面隐藏断开。它不编译 INK，也不验证 Studio 或眼镜。
- 默认连接 ws://127.0.0.1:8787/events，仅适用于允许访问本机的预览环境。若始终离线，检查 Studio 控制台的网络权限、混合内容或运行环境隔离提示。不要关闭浏览器安全保护。
- 真机的回环地址无法指向电脑。联调前需将 apps/aiui/pages/index/index.ink 的 endpoint 改为设备可访问的受控 WSS 地址。当前服务仅限本机演示，无身份验证，勿直接暴露到公网。
- 暂无录音、语音识别、真实 CRM、实时政策查询或大模型调用。请勿提交客户资料、内部政策和密钥。

[官方导入指南](https://open.rokid.com/aiui/guide/quickstart/quickstart?lang=zh-CN&version=0.21.0) · [WebSocket 示例](https://open.rokid.com/aiui/tutorials/data/connect-a-websocket?lang=zh-CN&version=0.21.0)
