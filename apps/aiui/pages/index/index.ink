<script setup>
const endpoint = 'ws://127.0.0.1:8787/events';
const cards = [
  { title: '张先生 · 第二次到店', detail: 'Model Y 后驱版 / 对比 YU7', hint: '上次担心后排空间，先邀请试坐' },
  { title: '购车政策 · 模拟报价', detail: '示例车价 26 万 / 优惠 5 千', hint: '优惠后 25.5 万，未含税费保险' },
  { title: '竞品沟通 · YU7', detail: '客户说「配置更丰富」', hint: '您最常用的是哪项配置？' }
];

export default {
  data: { index: 0, card: cards[0], status: '离线', number: 1 },
  showCard(index) {
    this.setData({ index, number: index + 1, card: cards[index] });
  },
  next() {
    this.showCard((this.data.index + 1) % cards.length);
  },
  onKeyUp(event) {
    console.log('Sales Copilot key:', event.code);
    if (event.code !== 'Enter') return;
    event.preventDefault();
    this.next();
  },
  onShow() {
    if (this.socket) return;
    this.setData({ status: '连接中' });
    try {
      const socket = new WebSocket(endpoint);
      this.socket = socket;
      socket.addEventListener('open', () => {
        if (this.socket === socket) this.setData({ status: '已连接' });
      });
      socket.addEventListener('message', event => {
        if (this.socket !== socket) return;
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (!message || message.type !== 'card') return;
        const i = message.index;
        if (i === 0 || i === 1 || i === 2) this.showCard(i);
      });
      const offline = () => {
        if (this.socket !== socket) return;
        this.socket = null;
        this.setData({ status: '离线' });
      };
      socket.addEventListener('close', offline);
      socket.addEventListener('error', offline);
    } catch {
      this.setData({ status: '离线' });
    }
  },
  onHide() {
    const socket = this.socket;
    this.socket = null;
    if (socket) socket.close();
  },
  onUnload() { this.onHide(); }
};
</script>
<page>
  <view class="panel">
    <text class="meta">演示  {{number}} / 3     {{status}}</text>
    <text class="title">{{card.title}}</text>
    <text class="line">{{card.detail}}</text>
    <text class="line">{{card.hint}}</text>
    <button bindtap="next">下一张</button>
  </view>
</page>
<style>
.panel { display: flex; flex-direction: column; padding: 20rpx; }
.meta { font-size: 28rpx; }
.title { font-size: 46rpx; margin-top: 12rpx; }
.line { font-size: 36rpx; margin-top: 8rpx; }
button { margin-top: 16rpx; font-size: 32rpx; }
</style>
