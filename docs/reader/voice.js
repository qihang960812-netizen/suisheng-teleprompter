import {CueText} from './matcher.js?v=4';
// The browser owns recognition. No transcript or audio is saved.
export function listenForWords(language, hooks) {
  const Engine = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Engine) {
    hooks.error('当前浏览器没有语音识别。可换用 Safari 或 Chrome，并检查语音识别权限。也可以切换到声控滚动。');
    return () => {};
  }
  let current, stopped = false, timer, watchdog, failures = 0, lastResult = 0;
  function stop() {
    stopped = true;
    clearTimeout(timer);
    clearTimeout(watchdog);
    const old = current;
    current = null;
    try { old?.abort(); } catch {}
  }
  function fail(message) { stop(); hooks.error(message); }
  function start() {
    if (stopped) return;
    let engine;
    try { engine = new Engine(); }
    catch { fail('系统语音识别不可用，请检查听写或使用声控滚动。'); return; }
    current = engine;
    engine.lang = language;
    engine.continuous = true;
    engine.interimResults = true;
    engine.maxAlternatives = 1;
    const live = () => current === engine && !stopped;
    const since = Date.now();
    let hasWords = false;
    function waiting() {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (live()) hooks.note('没听到声音？请检查麦克风或切换声控');
      }, 10000);
    }
    engine.onstart = () => {
      if (!live()) return;
      hooks.note(lastResult ? '正在听，请继续读' : '正在听，请读出亮起的那行');
      waiting();
    };
    engine.onresult = event => {
      if (!live()) return;
      let text = '';
      // On iOS interim text is revised in place. Rebuild a short tail instead
      // of appending every event and counting the same sentence twice.
      for (let i = event.results.length - 1; i >= 0 && text.length < 130; i--) {
        text = (event.results[i][0]?.transcript || '').slice(-130) + text;
      }
      const clean = CueText.norm(text);
      if (!clean) return;
      lastResult = Date.now();
      hasWords = true;
      failures = 0;
      waiting();
      hooks.words(clean,text.trim().slice(-17));
    };
    engine.onerror = event => {
      if (!live()) return;
      const message = {
        'not-allowed':'请在浏览器的网站设置里允许麦克风和语音识别。使用 iPhone 时请退出镜像，在手机上直接操作。',
        'service-not-allowed':'系统没有开放语音识别。请检查 Siri 或听写是否启用，也可以选择声控滚动。',
        'audio-capture':'没有接通麦克风。关闭占用麦克风的应用后重试。使用 iPhone 时请退出镜像。',
        'language-not-supported':'系统暂不支持该识别语言。请换一种语言，或选择声控滚动。',
        'network':'语音识别暂时连不上。请检查网络后重试，或切换到无需联网识字的声控滚动。'
      }[event.error];
      if (message) fail(message);
      else if (!['no-speech','aborted'].includes(event.error)) fail('语音识别暂时中断。请重试，或切换到声控滚动。');
      else {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => {if (live()) fail('未收到新的声音。请在手机上重试，或选择声控滚动。');}, 3000);
      }
    };
    engine.onend = () => {
      if (!live()) return;
      current = null;
      clearTimeout(watchdog);
      if (!hasWords) failures++;
      if (failures >= 3) {fail('没有识别到语音。请直接在 iPhone 上检查麦克风和听写设置，也可以试试声控滚动。');return;}
      hooks.note('正在重新接通语音…');
      timer = setTimeout(start, Date.now()-since < 1600 ? 1200 : 420);
    };
    try {
      watchdog = setTimeout(() => {if (live()) fail('未能开始识别。请允许麦克风和语音识别后重试。');}, 35000);
      engine.start();
    } catch {
      fail('系统未能开始语音识别。请稍后再试，或切换到声控滚动。');
    }
  }
  start();
  return stop;
}

// A separate, explicitly selected sound-activated mode runs entirely in memory.
export function listenForLevel(hooks) {
  let ctx, stream, timer, stopped = false, source;
  function stop() {
    stopped = true;
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    try { source?.disconnect(); ctx?.close().catch(()=>{}); } catch {}
  }
  async function open() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!navigator.mediaDevices?.getUserMedia || !Audio) throw new Error();
      ctx = new Audio();
      const resume = ctx.resume().catch(()=>{});
      stream = await navigator.mediaDevices.getUserMedia({audio:{noiseSuppression:true,echoCancellation:true,autoGainControl:true},video:false});
      if (stopped) {stop();return;}
      await resume;
      if (stopped) return;
      source = ctx.createMediaStreamSource(stream);
      const analyzer = ctx.createAnalyser();
      analyzer.fftSize = 2048;
      source.connect(analyzer);
      const buffer = new Float32Array(analyzer.fftSize);
      let floor = .0025, last = -Infinity, frames = 0;
      hooks.note('听到声音就滚动，停下来就等你');
      stream.getAudioTracks()[0].onended = () => {
        if (!stopped) {stop(); hooks.error('麦克风已断开，请重新开始。');}
      };
      timer = setInterval(() => {
        analyzer.getFloatTimeDomainData(buffer);
        let sum = 0;
        for (const sample of buffer) sum += sample * sample;
        const rms = Math.sqrt(sum/buffer.length);
        floor += (rms-floor) * (rms < floor ? .14 : .002);
        floor = Math.min(floor,.024);
        if (rms > Math.max(.009,floor*2.15)) {
          if (++frames >= 2) last = performance.now();
        } else frames = 0;
        hooks.level(performance.now() - last < 265);
      }, 45);
    } catch {
      if (!stopped) {stop();hooks.error('无法使用麦克风。请允许麦克风权限，或选择定速滚动。');}
    }
  }
  open();
  return stop;
}
