<script def>
{ "navigationBarTitleText": "展厅助手" }
</script>
<script setup>
const endpoint = 'ws://127.0.0.1:8787/ws';
const cards = [
  { title: '张先生 · 第二次到店', detail: 'Model Y 后驱版 / 对比 YU7', hint: '上次担心后排空间，先邀请试坐' },
  { title: '购车政策 · 模拟报价', detail: '示例车价 26 万 / 优惠 5 千', hint: '优惠后 25.5 万，未含税费保险' },
  { title: '竞品沟通 · YU7', detail: '客户说「配置更丰富」', hint: '您最常用的是哪项配置？' }
];

export default {
  data: { voice: '滑动说话 · 单击换卡', index: 0, card: cards[0], status: '离线', number: 1 },
  showCard(index) {
    this.setData({ index, number: index + 1, card: cards[index] });
  },
  next() {
    this.showCard((this.data.index + 1) % cards.length);
  },
  onKeyUp(event) {
    if (event.code === 'ArrowDown' || event.code === 'ArrowUp') {
      event.preventDefault();
      this.listen();
      return;
    }
    if (event.code !== 'Enter') return;
    event.preventDefault();
    this.next();
  },
  onVoiceWakeup() { this.listen(); },
  listen() {
    if (this.recognition) {
      this.cancelSpeech();
      this.setData({ voice: '已取消' });
      return;
    }
    if (typeof SpeechRecognition !== 'function') {
      this.setData({ voice: '当前环境未提供语音识别' });
      return;
    }
    const started = Date.now();
    let interim = false;
    try {
      const asr = new SpeechRecognition();
      this.recognition = asr;
      asr.lang = 'zh-CN';
      asr.continuous = false;
      asr.interimResults = true;
      const finish = voice => {
        if (this.recognition !== asr) return;
        this.recognition = null;
        clearTimeout(this.speechTimer);
        this.setData({ voice });
      };
      asr.onresult = event => {
        if (this.recognition !== asr) return;
        const result = event.results[event.resultIndex || 0];
        if (!result || !result[0]) return;
        const text = result[0].transcript.trim();
        if (!result.isFinal) {
          interim = true;
          this.setData({ voice: '听取中 · ' + text.slice(0, 15) });
          return;
        }
        const command = text.toLowerCase().replace(/[\s，。？！、]/g, '');
        let index = -1;
        if (/竞品|小米|yu7|yu七|对比/.test(command)) index = 2;
        else if (/优惠|政策|报价|价格|多少钱/.test(command)) index = 1;
        else if (/客户|张先生|到店|之前看/.test(command)) index = 0;
        if (index >= 0) this.showCard(index);
        finish((index < 0 ? '未匹配 · ' : '识别 · ') + text.slice(0, 15));
        console.log('ASR start to final (ms)', Date.now() - started, 'card', index);
      };
      asr.onerror = event => finish('识别失败 · ' + (event.error || '请重试'));
      asr.onend = () => finish(interim ? '未收到最终结果' : '未听清，请重试');
      this.setData({ voice: '请说：客户、优惠或小米' });
      this.speechTimer = setTimeout(() => {
        if (this.recognition !== asr) return;
        finish('识别超时，请重试');
        asr.abort();
      }, 15000);
      asr.start();
    } catch {
      this.cancelSpeech();
      this.setData({ voice: '启动失败，请检查麦克风权限' });
    }
  },
  cancelSpeech() {
    const asr = this.recognition;
    this.recognition = null;
    if (this.speechTimer != null) clearTimeout(this.speechTimer);
    if (asr) { try { asr.abort(); } catch {} }
  },
  onShow() {
    this.visible = true;
    this.setData({ voice: '滑动说话 · 单击换卡' });
    if (!this.socket) this.connect();
  },
  connect() {
    if (!this.visible || this.socket) return;
    if (this.retry != null) clearTimeout(this.retry);
    this.setData({ status: '连接中' });
    let socket;
    const offline = () => {
      if (this.socket !== socket && socket) return;
      this.socket = null;
      if (!this.visible) return;
      this.setData({ status: '离线' });
      this.delay = Math.min((this.delay || 1000) * 2, 30000);
      this.retry = setTimeout(() => this.connect(), this.delay);
    };
    try {
      socket = new WebSocket(endpoint);
      this.socket = socket;
      socket.addEventListener('message', event => {
        if (this.socket !== socket) return;
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (!msg) return;
        if (msg.type === 'pair' && /^[a-f0-9]{8}$/.test(msg.code)) {
          this.delay = 0;
          this.setData({ status: '配对码 ' + msg.code });
          return;
        }
        if (msg.type !== 'card' || !/^[a-f0-9]{24}$/.test(msg.id)) return;
        if (msg.index !== 0 && msg.index !== 1 && msg.index !== 2) return;
        this.showCard(msg.index);
        socket.send(JSON.stringify({type:'ack', id:msg.id}));
      });
      socket.addEventListener('close', offline);
      socket.addEventListener('error', offline);
    } catch { offline(); }
  },
  onHide() {
    this.visible = false;
    if (this.retry != null) clearTimeout(this.retry);
    this.cancelSpeech();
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
    <text class="title" bindtap="next">{{card.title}}</text>
    <text class="line">{{card.detail}}</text>
    <text class="line">{{card.hint}}</text>
    <text class="voice" bindtap="listen">{{voice}}</text>
  </view>
</page>
<style>
.panel { display: flex; flex-direction: column; padding: 20rpx; }
.meta { font-size: 28rpx; }
.title { font-size: 42rpx; margin-top: 12rpx; }
.line { font-size: 36rpx; margin-top: 8rpx; }
.voice { margin-top: 10rpx; font-size: 30rpx; }
</style>
