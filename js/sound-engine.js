(function (global) {
  'use strict';

  /**
   * 能量罐头 声学与触觉引擎 2.0
   * 纯前端 Web Audio 物理拟真合成（白噪声滤波 + 五声音阶连击 + 多拍触感编排）
   * 无需外部音频文件，离线可用，随 4 套主题自动切换声学材质
   */
  const PENTATONIC_FREQS = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00, // A5
    1046.50, // C6
    1174.66, // D6
    1318.51, // E6
    1567.98 // G6
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.soundEnabled = true;
      this.hapticsEnabled = true;
    }

    configure({ soundEnabled, hapticsEnabled }) {
      if (typeof soundEnabled === 'boolean') this.soundEnabled = soundEnabled;
      if (typeof hapticsEnabled === 'boolean') this.hapticsEnabled = hapticsEnabled;
    }

    ensureContext() {
      if (!this.soundEnabled) return null;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    ensureNoiseBuffer(ctx) {
      if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
        return this.noiseBuffer;
      }
      const length = Math.floor(ctx.sampleRate * 0.6);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    }

    /**
     * 触发 iOS 原生轻触感（利用 iOS 17.4+ Safari switch 控件隐式触觉反馈）
     */
    haptic(ms) {
      if (!this.hapticsEnabled) return;
      try {
        if (navigator.vibrate) {
          navigator.vibrate(ms || 12);
        }
        const label = document.getElementById('ios-haptic-label');
        if (label) {
          label.click();
        }
      } catch (_) {}
    }

    /** 多拍触感节拍编排 */
    hapticPattern(kind) {
      if (!this.hapticsEnabled) return;
      const patterns = {
        tap: [0],
        double: [0, 55],
        heavy: [0, 28],
        celebrate: [0, 70, 140, 240],
        alarm: [0, 90, 180],
        seal: [0, 45, 130]
      };
      const seq = patterns[kind] || [0];
      if (navigator.vibrate) {
        const vib =
          kind === 'celebrate'
            ? [18, 45, 18, 45, 32]
            : kind === 'alarm'
            ? [35, 50, 35]
            : kind === 'heavy'
            ? [24]
            : [12];
        try {
          navigator.vibrate(vib);
        } catch (_) {}
      }
      seq.forEach((delay) => {
        if (delay === 0) this.haptic();
        else setTimeout(() => this.haptic(), delay);
      });
    }

    playTone({ freq, endFreq, duration = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq), now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
      }
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(gain, now + Math.min(0.014, duration * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    }

    /** 滤波白噪声：用于合成汽水嘶嘶声、开瓶气声、钢笔咔哒、纸张撕裂 */
    playNoise({ duration = 0.08, filterFreq = 2600, endFilterFreq, Q = 1.8, filterType = 'bandpass', gain = 0.06, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.ensureNoiseBuffer(ctx);

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      if (endFilterFreq) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFilterFreq), now + duration);
      }
      filter.Q.setValueAtTime(Q, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, now);
      g.gain.linearRampToValueAtTime(gain, now + Math.min(0.01, duration * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    }

    /** 轻触 Tab / 按钮 */
    playTap(theme) {
      this.haptic();
      if (theme === 'theme-pixel') {
        this.playTone({ freq: 520, endFreq: 420, duration: 0.05, type: 'square', gain: 0.045 });
      } else if (theme === 'theme-notion') {
        // 钢笔轻点 / 机械咔哒
        this.playNoise({ duration: 0.028, filterFreq: 3200, Q: 2.2, gain: 0.05 });
        this.playTone({ freq: 820, endFreq: 560, duration: 0.032, type: 'triangle', gain: 0.035 });
      } else if (theme === 'theme-cyber') {
        this.playTone({ freq: 340, endFreq: 680, duration: 0.05, type: 'triangle', gain: 0.055 });
      } else {
        // 玻璃轻叩声
        this.playTone({ freq: 580, endFreq: 760, duration: 0.055, type: 'sine', gain: 0.045 });
      }
    }

    /** 机械滚轮数字微棘轮声 */
    playOdometerTick() {
      if (!this.soundEnabled) return;
      this.playNoise({ duration: 0.016, filterFreq: 4200, Q: 3.0, gain: 0.018 });
    }

    /** 打卡充能成功（五声音阶连击递升 + 4套主题拟真材质） */
    playEarn(theme, isStreakBonus, comboLevel) {
      this.hapticPattern(isStreakBonus ? 'double' : 'tap');
      const idx = Math.min(PENTATONIC_FREQS.length - 1, Math.max(0, (comboLevel || 1) - 1));
      const root = PENTATONIC_FREQS[idx];
      const fifth = PENTATONIC_FREQS[Math.min(PENTATONIC_FREQS.length - 1, idx + 2)];
      const octave = root * 1.5;

      if (theme === 'theme-pixel') {
        this.playTone({ freq: root, duration: 0.065, type: 'square', gain: 0.06, delay: 0 });
        this.playTone({ freq: fifth, duration: 0.11, type: 'square', gain: 0.06, delay: 0.055 });
        if (isStreakBonus) {
          this.playTone({ freq: octave, duration: 0.14, type: 'square', gain: 0.06, delay: 0.115 });
        }
        return;
      }

      if (theme === 'theme-notion') {
        // 手账笔尖轻勾 + 温润木琴音
        this.playNoise({ duration: 0.035, filterFreq: 2800, Q: 2.0, gain: 0.045 });
        this.playTone({ freq: root, endFreq: root * 1.01, duration: 0.11, type: 'triangle', gain: 0.085, delay: 0.01 });
        if (isStreakBonus) {
          this.playTone({ freq: fifth, duration: 0.14, type: 'sine', gain: 0.075, delay: 0.075 });
        }
        return;
      }

      if (theme === 'theme-cyber') {
        // Sub-bass 脉冲 + 科幻晶体和弦
        this.playTone({ freq: 110, endFreq: 220, duration: 0.11, type: 'sine', gain: 0.09, delay: 0 });
        this.playTone({ freq: root, endFreq: fifth, duration: 0.13, type: 'triangle', gain: 0.075, delay: 0.025 });
        this.playNoise({ duration: 0.055, filterFreq: 5200, endFilterFreq: 1800, Q: 2.4, gain: 0.035, delay: 0.02 });
        if (isStreakBonus) {
          this.playTone({ freq: octave, duration: 0.16, type: 'sine', gain: 0.07, delay: 0.1 });
        }
        return;
      }

      // 液态玻璃：开瓶“啵”水滴 + 五声音阶玻璃共鸣 + 细腻汽水嘶嘶
      this.playTone({ freq: root * 0.72, endFreq: root * 1.12, duration: 0.085, type: 'sine', gain: 0.1, delay: 0 });
      this.playTone({ freq: fifth, duration: 0.13, type: 'sine', gain: 0.075, delay: 0.06 });
      this.playNoise({ duration: 0.09, filterFreq: 4800, endFilterFreq: 7200, Q: 1.5, filterType: 'highpass', gain: 0.028, delay: 0.04 });
      if (isStreakBonus) {
        this.playTone({ freq: octave, duration: 0.18, type: 'triangle', gain: 0.07, delay: 0.12 });
      }
    }

    /** 长按蓄力连续升调反馈 */
    playChargeTick(theme, progress) {
      const p = Math.max(0, Math.min(1, progress || 0));
      const freq = 260 + p * 620;
      const type = theme === 'theme-pixel' ? 'square' : theme === 'theme-cyber' ? 'sawtooth' : 'sine';
      this.playTone({ freq, endFreq: freq * 1.15, duration: 0.055, type, gain: 0.045 });
    }

    /** 长按蓄满暴击重击音 */
    playCritImpact(theme) {
      this.hapticPattern('heavy');
      this.playTone({ freq: 150, endFreq: 55, duration: 0.16, type: 'sine', gain: 0.14 });
      this.playNoise({ duration: 0.12, filterFreq: 3600, endFilterFreq: 900, Q: 1.2, gain: 0.065 });
      const notes = [523.25, 659.25, 1046.5];
      notes.forEach((f, i) => {
        this.playTone({
          freq: f,
          duration: 0.18,
          type: theme === 'theme-pixel' ? 'square' : 'triangle',
          gain: 0.075,
          delay: 0.02 + i * 0.035
        });
      });
    }

    /** 兑换心愿消耗（高压液压挤压蓄压 + 破口喷射水柱声 + 三连重击触感） */
    playSqueezeEject(theme, isOverdraft) {
      this.haptic();
      // Stage 1 (0~130ms): 液压挤压蓄压低频声
      this.playTone({ freq: 110, endFreq: 210, duration: 0.13, type: 'sine', gain: 0.11, delay: 0 });
      this.playNoise({ duration: 0.11, filterFreq: 900, endFilterFreq: 2200, Q: 2.2, gain: 0.045, delay: 0.01 });

      // Stage 2 (135ms): 高压破口喷射！
      setTimeout(() => {
        this.hapticPattern(isOverdraft ? 'alarm' : 'heavy');
      }, 135);

      if (isOverdraft) {
        this.playTone({ freq: 240, endFreq: 75, duration: 0.26, type: 'sawtooth', gain: 0.11, delay: 0.135 });
        this.playNoise({ duration: 0.24, filterFreq: 4200, endFilterFreq: 680, Q: 1.0, gain: 0.11, delay: 0.135 });
        return;
      }

      if (theme === 'theme-pixel') {
        this.playTone({ freq: 780, endFreq: 220, duration: 0.18, type: 'square', gain: 0.075, delay: 0.135 });
        this.playNoise({ duration: 0.16, filterFreq: 3200, endFilterFreq: 900, Q: 1.2, gain: 0.07, delay: 0.14 });
        return;
      }

      // 高压液柱“噗呲—咻！”喷射 + 低频冲击 + 水花飞溅
      this.playTone({ freq: 180, endFreq: 52, duration: 0.18, type: 'sine', gain: 0.15, delay: 0.135 });
      this.playNoise({
        duration: 0.24,
        filterFreq: 5600,
        endFilterFreq: 1100,
        Q: 0.9,
        filterType: 'bandpass',
        gain: 0.11,
        delay: 0.135
      });
      this.playNoise({
        duration: 0.16,
        filterFreq: 6400,
        endFilterFreq: 2400,
        Q: 1.4,
        filterType: 'highpass',
        gain: 0.048,
        delay: 0.22
      });
    }

    /** 兑换心愿消耗（反向能量抽离下滑音） */
    playSpend(theme, isOverdraft) {
      this.playSqueezeEject(theme, isOverdraft);
    }

    /** 拉闸透支滑块拖动时的阻尼警报声 */
    playSliderTick(progress) {
      const p = Math.max(0, Math.min(1, progress || 0));
      this.haptic();
      this.playTone({ freq: 140 + p * 180, endFreq: 130 + p * 170, duration: 0.045, type: 'sawtooth', gain: 0.03 + p * 0.035 });
    }

    /** 透支拉闸断电红警音 */
    playOverdraftTrip() {
      this.hapticPattern('alarm');
      this.playTone({ freq: 240, endFreq: 95, duration: 0.22, type: 'sawtooth', gain: 0.095, delay: 0 });
      this.playTone({ freq: 185, endFreq: 80, duration: 0.26, type: 'sawtooth', gain: 0.09, delay: 0.16 });
      this.playNoise({ duration: 0.16, filterFreq: 900, endFilterFreq: 220, Q: 2.0, gain: 0.06, delay: 0.02 });
    }

    /** 撕开兑换券的真实纸张撕裂声 */
    playTearTicket() {
      this.hapticPattern('double');
      this.playNoise({ duration: 0.18, filterFreq: 3200, endFilterFreq: 6800, Q: 0.9, filterType: 'bandpass', gain: 0.09, delay: 0 });
      this.playNoise({ duration: 0.11, filterFreq: 5400, endFilterFreq: 2200, Q: 1.4, filterType: 'bandpass', gain: 0.06, delay: 0.11 });
    }

    /** 盖章“已犒劳”闷响 */
    playStamp() {
      this.hapticPattern('heavy');
      this.playTone({ freq: 180, endFreq: 68, duration: 0.11, type: 'sine', gain: 0.14 });
      this.playNoise({ duration: 0.045, filterFreq: 1200, Q: 1.5, gain: 0.07 });
    }

    /** 晃动能量罐头时的真实汽水碳酸气泡声 */
    playFizz(theme) {
      if (!this.soundEnabled) return;
      if (theme === 'theme-pixel') {
        this.playTone({ freq: 920 + Math.random() * 260, endFreq: 1380, duration: 0.04, type: 'square', gain: 0.024 });
        return;
      }
      this.playNoise({
        duration: 0.095,
        filterFreq: 4200 + Math.random() * 1800,
        endFilterFreq: 7600,
        Q: 1.4,
        filterType: 'highpass',
        gain: 0.036
      });
    }

    /** 满罐封存“咔哒”锁盖 + 升级礼赞 */
    playSealCan(theme) {
      this.hapticPattern('seal');
      // 机械压盖咔哒
      this.playNoise({ duration: 0.04, filterFreq: 2200, Q: 2.4, gain: 0.08, delay: 0 });
      this.playTone({ freq: 260, endFreq: 140, duration: 0.07, type: 'triangle', gain: 0.1, delay: 0.01 });
      // 随后奏响大三和弦升华
      const wave = theme === 'theme-pixel' ? 'square' : 'triangle';
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
        this.playTone({
          freq,
          duration: idx === 4 ? 0.36 : 0.13,
          type: wave,
          gain: theme === 'theme-pixel' ? 0.055 : 0.085,
          delay: 0.09 + idx * 0.065
        });
      });
    }

    /** 解锁成就徽章 / 里程碑 / 债务清零庆祝和弦 */
    playFanfare(theme) {
      this.hapticPattern('celebrate');
      const wave = theme === 'theme-pixel' ? 'square' : theme === 'theme-cyber' ? 'sine' : 'triangle';
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        this.playTone({
          freq,
          duration: idx === notes.length - 1 ? 0.32 : 0.12,
          type: wave,
          gain: theme === 'theme-pixel' ? 0.055 : 0.09,
          delay: idx * 0.075
        });
      });
    }
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.soundEngine = new SoundEngine();
})(window);
