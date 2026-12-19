// MORI · 접어 둔 온기. 바깥 틀이 음악 한 곡을 맡고, 안쪽 화면은 같은 재생기를 쓴다.
// app.html을 직접 연 경우에도 아래 재생기를 그대로 사용한다.
(() => {
  let up;
  try { up = parent !== window && parent.moriBgm; } catch { /* 외부 사이트의 프레임 */ }
  const Context = window.AudioContext || window.webkitAudioContext;
  const mute = document.getElementById('mute');
  if (!Context && mute) mute.hidden = true;
  if (up) { window.moriBgm = up; return; }

  // mp3 인코딩 지연이 조금 달라도 이 구간 안에서 같은 음으로 자연스럽게 이어진다.
  const track = 'touch/sound/mori-warmth.mp3';
  const offset = 0.24, period = 55.2;
  let quiet = false, loading = false, playing = false;
  try { quiet = sessionStorage.getItem('mori-muted') === '1'; } catch { /* 지금 화면만 기억 */ }

  window.moriBgm = {
    ac: null, g: null, k: 1, muted: quiet,
    start() {
      if (!Context) return;
      if (!this.ac) {
        try {
          this.ac = new Context();
          this.g = this.ac.createGain();
          this.g.gain.value = 0;
          this.g.connect(this.ac.destination);
        } catch { return; }
      }
      const ac = this.ac;
      if (ac.state !== 'running') ac.resume().catch(() => {});
      if (loading || playing || this.muted) return;
      loading = true;
      fetch(track).then((r) => {
        if (!r.ok) throw new Error('MORI music ' + r.status);
        return r.arrayBuffer();
      }).then((a) => ac.decodeAudioData(a)).then((buffer) => {
        if (buffer.duration < offset + period) throw new Error('Incomplete MORI music');
        const s = ac.createBufferSource();
        s.buffer = buffer;
        s.loop = true;
        s.loopStart = offset;
        s.loopEnd = offset + period;
        s.connect(this.g);
        s.start(0, offset);
        playing = true;
        // 로딩 중 병에 들어갔거나 소리를 껐다면 그 상태로 시작한다.
        this.level(this.k, 1.2);
      }).catch(() => { /* 일시적인 네트워크 오류가 나면 다음 입력 때 재시도한다. */ })
        .finally(() => { loading = false; });
    },
    level(k, tc = 0.8) {
      this.k = k;
      if (playing) this.g.gain.setTargetAtTime(this.muted ? 0 : 0.3 * k, this.ac.currentTime, tc);
    },
    mute(m) {
      this.muted = !!m;
      if (!this.muted) this.start();
      this.level(this.k, 0.05);
      try {
        if (this.muted) sessionStorage.setItem('mori-muted','1');
        else sessionStorage.removeItem('mori-muted');
      } catch { /* 저장하지 않아도 음소거는 그대로 */ }
    },
  };
})();
