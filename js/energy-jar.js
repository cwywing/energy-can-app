(function (global) {
  'use strict';

  /**
   * 能量罐头旗舰物理流体引擎 v4.5
   * 核心升级：
   * 1. 重力钟摆罐体物理（随手机重力/加速度自然左右摇摆，带真实角动量与弹簧回弹）
   * 2. 28 柱 1D 浅水波耦合流体方程（惯性滞后、波浪传播、玻璃内壁反射激起水花、严格防溢出）
   * 3. 消费「高压液压挤压 + 破口喷射」三段式物理演出（剧烈 Squash & Stretch 挤扁 -> 高压喷射 -> 果冻回弹）
   * 4. ParticleFX 2.5：带速度拉丝尾迹与镜面高光的流体高压液柱喷射（liquidJet）+ 3D 彩带 + 休眠省电
   */
  const VESSEL_CONFIG = {
    'theme-clay': {
      src: './assets/jar-clay.png',
      box: { x: 70, y: 48, w: 116, h: 192, r: 22 }
    },
    'theme-pixel': {
      src: './assets/jar-pixel.png',
      box: { x: 84, y: 44, w: 88, h: 192, r: 4 }
    },
    'theme-notion': {
      src: './assets/jar-notion.png',
      box: { x: 74, y: 76, w: 108, h: 158, r: 16 }
    },
    'theme-cyber': {
      src: './assets/jar-cyber.png',
      box: { x: 78, y: 62, w: 100, h: 144, r: 10 }
    }
  };

  const WAVE_COLS = 28;

  class EnergyJarView {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 256;
      this.height = 270;
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.targetLevel = 0.28;
      this.currentLevel = 0.28;
      this.isOverdraft = false;
      this.theme = 'theme-clay';
      this.tier = 0;
      this.canSealNow = false;
      this.isMagnetHover = false;

      // 1. 罐体钟摆物理（受重力倾角 + 摇晃水平加速度驱动）
      this.vesselAngle = 0;
      this.vesselAngularVel = 0;
      this.targetGravityAngle = 0; // 来自陀螺仪/鼠标的目标倾角 (-0.28..0.28 rad)
      this.dragTilt = 0;           // 手指拖拽产生的额外倾角

      // 2. 液体独立惯性倾角（比罐体慢半拍，产生真实晃荡感）
      this.liquidAngle = 0;
      this.liquidAngularVel = 0;

      // 3. 28 柱 1D 浅水波弹簧流体数组
      this.waveCols = Array.from({ length: WAVE_COLS }, () => ({ h: 0, v: 0 }));
      this.wavePhase = 0;
      this.sloshEnergy = 0;
      this.shakePressure = 0;

      // 4. 果冻弹性形变弹簧 (Squash & Stretch) + 液压挤压状态
      this.scaleX = 1;
      this.scaleY = 1;
      this.velScaleX = 0;
      this.velScaleY = 0;
      this.squeezePhase = 0;      // >0 表示正在执行高压挤压演出
      this.squeezeGlow = 0;       // 挤压时内壁高压闪光强度

      // 弹跳浮起位移
      this.bounceY = 0;
      this.velBounceY = 0;

      // 内部粒子体系
      this.bubbles = [];
      this.droplets = [];
      this.ripples = [];
      this.shockwaves = [];
      this.dyeClouds = [];
      this.ejectSparks = [];

      this.vesselImages = {};
      this.preloadVesselImages();

      this.setupCanvas();
      this.seedBubbles();
      this.startLoop();
    }

    preloadVesselImages() {
      Object.keys(VESSEL_CONFIG).forEach((themeKey) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = VESSEL_CONFIG[themeKey].src;
        this.vesselImages[themeKey] = img;
      });
    }

    getVesselSpec() {
      return VESSEL_CONFIG[this.theme] || VESSEL_CONFIG['theme-clay'];
    }

    setupCanvas() {
      this.canvas.width = this.width * this.dpr;
      this.canvas.height = this.height * this.dpr;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    seedBubbles() {
      this.bubbles = Array.from({ length: 22 }, () => this.createBubble(true));
    }

    createBubble(randomY) {
      const box = this.getVesselSpec().box;
      return {
        x: box.x + 12 + Math.random() * (box.w - 24),
        y: randomY ? box.y + 30 + Math.random() * (box.h - 38) : box.y + box.h - 4,
        r: 1.6 + Math.random() * 3.6,
        speed: 0.45 + Math.random() * 1.15,
        drift: (Math.random() - 0.5) * 0.36,
        alpha: 0.34 + Math.random() * 0.52
      };
    }

    setState({ points, isOverdraft, theme, sealStatus }) {
      this.isOverdraft = Boolean(isOverdraft);
      if (theme) this.theme = theme;

      if (sealStatus) {
        this.tier = sealStatus.tier || 0;
        this.canSealNow = Boolean(sealStatus.canSealNow);
      }

      if (this.isOverdraft) {
        const debtDepth = Math.min(0.48, 0.2 + Math.abs(points) / 600);
        this.targetLevel = debtDepth;
      } else if (sealStatus) {
        const ratio = sealStatus.canSealNow ? 0.94 : sealStatus.currentCanProgress / sealStatus.capacity;
        this.targetLevel = Math.max(0.14, Math.min(0.94, ratio));
      } else {
        const normalized = Math.max(0.14, Math.min(0.94, points / 300));
        this.targetLevel = normalized;
      }
    }

    setMagnetHover(active) {
      this.isMagnetHover = Boolean(active);
      if (active) {
        this.sloshEnergy = Math.max(this.sloshEnergy, 6);
        this.disturbWave(Math.floor(WAVE_COLS / 2), 4.5);
      }
    }

    /** 拖拽倾角 */
    setTilt(rad) {
      const prev = this.dragTilt;
      this.dragTilt = Math.max(-0.26, Math.min(0.26, rad || 0));
      const delta = this.dragTilt - prev;
      if (Math.abs(delta) > 0.004) {
        this.applyLateralImpulse(delta * 26);
      }
    }

    /** 陀螺仪重力倾角（左右摇摆） */
    setGyroTilt(rad) {
      const next = Math.max(-0.28, Math.min(0.28, rad || 0));
      const delta = next - this.targetGravityAngle;
      this.targetGravityAngle = next;
      if (Math.abs(delta) > 0.008) {
        this.applyLateralImpulse(delta * 18);
      }
    }

    /** 水平加速度冲击（摇晃手机 / 桌面快速摆动） */
    applyLateralImpulse(impulse) {
      const clamped = Math.max(-9, Math.min(9, impulse));
      this.vesselAngularVel += clamped * 0.0065;
      this.liquidAngularVel -= clamped * 0.015; // 惯性反方向涌动！
      this.sloshEnergy = Math.min(24, this.sloshEnergy + Math.abs(clamped) * 0.9);

      // 给左右两侧水柱注入不对称波浪动量
      const edgeIdx = clamped > 0 ? 2 : WAVE_COLS - 3;
      this.disturbWave(edgeIdx, Math.min(11, Math.abs(clamped) * 1.4));
    }

    /** 在指定水柱位置激起浅水波 */
    disturbWave(index, velocity) {
      const idx = Math.max(0, Math.min(WAVE_COLS - 1, Math.round(index)));
      for (let offset = -2; offset <= 2; offset++) {
        const i = idx + offset;
        if (i >= 0 && i < WAVE_COLS) {
          const weight = 1 - Math.abs(offset) * 0.32;
          this.waveCols[i].v += velocity * weight;
        }
      }
    }

    /** 注入一团任务专属能量染料，随波浪扩散融合 */
    injectDye(color) {
      if (!color || this.isOverdraft) return;
      const box = this.getVesselSpec().box;
      const liquidTopY = box.y + box.h - box.h * this.currentLevel;
      this.dyeClouds.push({
        x: box.x + box.w * (0.28 + Math.random() * 0.44),
        y: Math.min(box.y + box.h - 24, liquidTopY + 18 + Math.random() * 24),
        r: 14,
        maxR: box.w * 0.95,
        color,
        alpha: 0.78
      });
      if (this.dyeClouds.length > 5) {
        this.dyeClouds.shift();
      }
    }

    /** 摇晃手机累计碳酸气压，满压返回 true 触发爆裂 */
    addShakeEnergy(amount, accelX) {
      this.shakePressure = Math.min(100, this.shakePressure + (amount || 14));
      this.sloshEnergy = Math.min(26, this.sloshEnergy + 5.5);
      if (typeof accelX === 'number' && Math.abs(accelX) > 1.5) {
        this.applyLateralImpulse(accelX * 0.45);
      } else {
        this.applyLateralImpulse((Math.random() > 0.5 ? 1 : -1) * 4.2);
      }
      for (let i = 0; i < 4; i++) {
        this.bubbles.push(this.createBubble(false));
      }
      if (this.bubbles.length > 48) {
        this.bubbles.splice(0, this.bubbles.length - 48);
      }
      if (this.shakePressure >= 100) {
        this.shakePressure = 0;
        this.fizzBurst();
        return true;
      }
      return false;
    }

    /**
     * 消费核心大招：高压液压挤压 + 破口喷射物理演出
     * Stage 1: 罐体两侧向内猛烈压扁 (scaleX -> 0.78, scaleY -> 1.22)，高压聚能闪光
     * Stage 2: 140ms 后爆发喷射！中心液柱冲天/喷出、双层冲击波、剧烈凹陷与回弹震荡
     */
    squeezeEject({ isOverdraft = false, onBurst } = {}) {
      // Stage 1: 瞬间高压挤扁
      this.squeezePhase = 1;
      this.squeezeGlow = 1;
      this.velScaleX = -0.15;
      this.velScaleY = 0.17;
      this.velBounceY = 3.2;
      this.sloshEnergy = 24;

      // 两侧液体向中间挤压隆起
      for (let i = 0; i < WAVE_COLS; i++) {
        const norm = (i / (WAVE_COLS - 1)) * 2 - 1; // -1..1
        this.waveCols[i].v += (1 - Math.abs(norm)) * -7.5;
      }

      // Stage 2: 135ms 后高压破口喷发！
      setTimeout(() => {
        this.squeezePhase = 0;
        this.velScaleX = 0.21;   // 猛烈外弹
        this.velScaleY = -0.18;
        this.velBounceY = -5.6;  // 罐体反冲上跳

        // 液面中心猛烈下陷凹坑（模拟液体被高压挤出）
        const mid = Math.floor(WAVE_COLS / 2);
        this.disturbWave(mid, 16);
        this.disturbWave(mid - 4, -8);
        this.disturbWave(mid + 4, -8);

        // 双层高压冲击波光环
        const waveColor = isOverdraft ? '#FF3B5C' : this.readColors().top;
        this.shockwaves.push({ r: 42, maxR: 134, color: waveColor, alpha: 0.92, width: 4.0 });
        setTimeout(() => {
          this.shockwaves.push({ r: 34, maxR: 120, color: '#FFFFFF', alpha: 0.75, width: 2.4 });
        }, 70);

        // 罐口喷涌而出的内部高速水柱微粒
        const box = this.getVesselSpec().box;
        const liquidTopY = box.y + box.h - box.h * this.currentLevel;
        for (let i = 0; i < 26; i++) {
          const spread = (Math.random() - 0.5) * 5.2;
          this.ejectSparks.push({
            x: this.width / 2 + (Math.random() - 0.5) * 26,
            y: Math.max(box.y + 6, liquidTopY),
            vx: spread,
            vy: -(6.5 + Math.random() * 6.8),
            r: 2.2 + Math.random() * 3.8,
            color: i % 3 === 0 ? '#FFFFFF' : waveColor,
            life: 1
          });
        }

        // 内部大量气泡翻涌
        for (let i = 0; i < 16; i++) {
          this.bubbles.push(this.createBubble(false));
        }
        if (this.bubbles.length > 52) {
          this.bubbles.splice(0, this.bubbles.length - 52);
        }

        if (typeof onBurst === 'function') onBurst();
      }, 135);
    }

    /** 兼容旧调用 */
    drain(strength) {
      this.squeezeEject({ isOverdraft: this.isOverdraft });
    }

    /** 触发罐体物理反馈：果冻弹性形变 + 轻跳 + 飞溅水滴 + 冲击波 */
    pulse(strength, options) {
      const s = strength || 10;
      const opts = options || {};
      this.sloshEnergy = Math.min(24, this.sloshEnergy + s);

      const squash = Math.min(0.16, s * 0.0085);
      this.velScaleX += squash * 0.58;
      this.velScaleY -= squash * 0.68;

      if (opts.popLid !== false && s >= 8) {
        this.velBounceY -= Math.min(4.8, 1.8 + s * 0.14);
      }

      // 在落点激起真实浅水波凹坑与回弹
      const box = this.getVesselSpec().box;
      const originX = typeof opts.x === 'number' ? opts.x : this.width / 2 + (Math.random() - 0.5) * 28;
      const colIdx = Math.round(((originX - box.x) / box.w) * (WAVE_COLS - 1));
      this.disturbWave(colIdx, Math.min(12, s * 0.72));

      if (opts.dyeColor) {
        this.injectDye(opts.dyeColor);
      }

      const extraBubbles = Math.min(12, Math.round(s * 0.6));
      for (let i = 0; i < extraBubbles; i++) {
        this.bubbles.push(this.createBubble(false));
      }
      if (this.bubbles.length > 42) {
        this.bubbles.splice(0, this.bubbles.length - 42);
      }

      const dropCount = Math.min(14, Math.round(s * 0.65));
      const liquidTopY = box.y + box.h - box.h * this.currentLevel;
      for (let i = 0; i < dropCount; i++) {
        this.droplets.push({
          x: originX + (Math.random() - 0.5) * 34,
          y: Math.max(box.y + 8, liquidTopY - 2),
          vx: (Math.random() - 0.5) * 3.8,
          vy: -(2.5 + Math.random() * 4.0),
          r: 2 + Math.random() * 2.8,
          color: opts.dyeColor || null,
          life: 1
        });
      }

      if (opts.shockwave || s >= 12) {
        this.shockwaves.push({
          r: 48,
          maxR: 126,
          color: opts.dyeColor || null,
          alpha: 0.76,
          width: 2.8
        });
      }
    }

    /** 在指尖戳中的坐标产生玻璃内涟漪与局部波浪 */
    poke(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const localX = ((clientX - rect.left) / rect.width) * this.width;
      const localY = ((clientY - rect.top) / rect.height) * this.height;
      const box = this.getVesselSpec().box;
      this.ripples.push({
        x: Math.max(box.x + 8, Math.min(box.x + box.w - 8, localX)),
        y: Math.max(box.y + 10, Math.min(box.y + box.h - 10, localY)),
        r: 4,
        maxR: 54,
        alpha: 0.78
      });
      const sideBias = (localX - this.width / 2) / (this.width / 2);
      this.applyLateralImpulse(sideBias * 4.2);
      this.pulse(10, { x: localX, popLid: true });
    }

    /** 剧烈气泡爆发 */
    fizzBurst(color) {
      this.pulse(19, { popLid: true, shockwave: true, dyeColor: color });
      this.disturbWave(Math.floor(WAVE_COLS / 2), -14);
      this.ripples.push({
        x: this.width / 2,
        y: this.height / 2 + 8,
        r: 10,
        maxR: 92,
        alpha: 0.88
      });
    }

    readColors() {
      const style = getComputedStyle(document.documentElement);
      const isPixel = this.theme === 'theme-pixel';
      const isNotion = this.theme === 'theme-notion';
      const isCyber = this.theme === 'theme-cyber';
      if (this.isOverdraft) {
        return {
          top: '#FF6B78',
          bottom: '#DC2626',
          glow: 'rgba(239, 68, 68, 0.44)',
          glassBg: isCyber ? 'rgba(26, 12, 18, 0.72)' : 'rgba(255, 235, 235, 0.55)'
        };
      }
      if (isCyber) {
        return {
          top: '#00F5D4',
          bottom: '#7B2CBF',
          glow: 'rgba(0, 245, 212, 0.48)',
          glassBg: 'rgba(13, 19, 34, 0.78)'
        };
      }
      if (isPixel) {
        return {
          top: '#FF6B8B',
          bottom: '#FF3D68',
          glow: 'rgba(255, 77, 109, 0.30)',
          glassBg: 'rgba(255, 255, 255, 0.52)'
        };
      }
      if (isNotion) {
        return {
          top: '#E07A5F',
          bottom: '#B8432A',
          glow: 'rgba(200, 75, 49, 0.24)',
          glassBg: 'rgba(255, 253, 248, 0.48)'
        };
      }
      return {
        top: style.getPropertyValue('--jar-liquid-top').trim() || '#FF9A62',
        bottom: style.getPropertyValue('--jar-liquid-bottom').trim() || '#FF5722',
        glow: 'rgba(255, 107, 53, 0.34)',
        glassBg: 'rgba(255, 255, 255, 0.42)'
      };
    }

    drawRoundedRectPath(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    stepPhysics() {
      this.currentLevel += (this.targetLevel - this.currentLevel) * 0.085;

      // 1. 罐体钟摆阻尼弹簧（受重力目标角 + 拖拽角驱动）
      const desiredVesselAngle = this.targetGravityAngle * 0.72 + this.dragTilt;
      const vesselStiff = 0.095;
      const vesselDamp = 0.84;
      this.vesselAngularVel = (this.vesselAngularVel + (desiredVesselAngle - this.vesselAngle) * vesselStiff) * vesselDamp;
      this.vesselAngle = Math.max(-0.32, Math.min(0.32, this.vesselAngle + this.vesselAngularVel));
      this.dragTilt *= 0.9;

      // 2. 液体相对罐体的倾斜角（追求保持与真实重力水平，带惯性晃荡）
      // 当罐体倾斜 vesselAngle，而重力方向在 targetGravityAngle 时，液体相对罐体反向偏转
      const targetLiquidAngle = -this.vesselAngle * 1.18 - this.targetGravityAngle * 0.55;
      const liqStiff = 0.068;
      const liqDamp = 0.89;
      this.liquidAngularVel = (this.liquidAngularVel + (targetLiquidAngle - this.liquidAngle) * liqStiff) * liqDamp;
      this.liquidAngle = Math.max(-0.46, Math.min(0.46, this.liquidAngle + this.liquidAngularVel));

      // 3. 28 柱 1D 浅水波耦合弹簧方程
      const tension = 0.034;
      const waveDamp = 0.935;
      const spread = 0.24;

      // 轻微持续环境微呼吸波，让静止液面也鲜活灵动
      this.wavePhase += 0.055 + this.sloshEnergy * 0.008;
      this.sloshEnergy *= 0.94;
      if (this.shakePressure > 0) {
        this.shakePressure = Math.max(0, this.shakePressure - 0.32);
      }
      if (this.squeezeGlow > 0) {
        this.squeezeGlow = Math.max(0, this.squeezeGlow - 0.045);
      }

      for (let i = 0; i < WAVE_COLS; i++) {
        const col = this.waveCols[i];
        col.v += -tension * col.h;
        col.v *= waveDamp;
        col.h += col.v;
      }

      // 波浪向左右邻居传递（执行 2 轮保证传播流畅）
      const leftDeltas = new Array(WAVE_COLS).fill(0);
      const rightDeltas = new Array(WAVE_COLS).fill(0);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < WAVE_COLS; i++) {
          if (i > 0) {
            leftDeltas[i] = spread * (this.waveCols[i].h - this.waveCols[i - 1].h);
            this.waveCols[i - 1].v += leftDeltas[i];
          }
          if (i < WAVE_COLS - 1) {
            rightDeltas[i] = spread * (this.waveCols[i].h - this.waveCols[i + 1].h);
            this.waveCols[i + 1].v += rightDeltas[i];
          }
        }
        for (let i = 0; i < WAVE_COLS; i++) {
          if (i > 0) this.waveCols[i - 1].h += leftDeltas[i];
          if (i < WAVE_COLS - 1) this.waveCols[i + 1].h += rightDeltas[i];
        }
      }

      // 限制单柱最大波幅，防止失控并保持物理柔和
      for (let i = 0; i < WAVE_COLS; i++) {
        if (this.waveCols[i].h > 22) {
          this.waveCols[i].h = 22;
          this.waveCols[i].v *= -0.4;
        } else if (this.waveCols[i].h < -22) {
          this.waveCols[i].h = -22;
          this.waveCols[i].v *= -0.4;
        }
      }

      // 4. 果冻形变与挤压回弹弹簧
      const targetSX = this.squeezePhase > 0 ? 0.78 : 1;
      const targetSY = this.squeezePhase > 0 ? 1.2 : 1;
      const stiffness = this.squeezePhase > 0 ? 0.3 : 0.2;
      const damping = 0.72;
      this.velScaleX = (this.velScaleX + (targetSX - this.scaleX) * stiffness) * damping;
      this.velScaleY = (this.velScaleY + (targetSY - this.scaleY) * stiffness) * damping;
      this.scaleX += this.velScaleX;
      this.scaleY += this.velScaleY;

      this.velBounceY = (this.velBounceY + (0 - this.bounceY) * 0.22) * 0.74;
      this.bounceY += this.velBounceY;
    }

    /** 计算第 i 柱在罐内坐标系下的防溢出液面 Y 坐标 */
    getSurfaceY(i, box, baseLiquidY, isBackWave) {
      const t = i / (WAVE_COLS - 1);
      const xRel = (t - 0.5) * box.w;
      const slopeY = xRel * Math.tan(this.liquidAngle);
      const ambientAmp = this.theme === 'theme-notion' ? 1.6 : 2.8;
      const ambient = isBackWave
        ? Math.sin(t * 5.2 - this.wavePhase * 0.85) * (ambientAmp * 0.85) - 3.5
        : Math.sin(t * 4.8 + this.wavePhase) * ambientAmp;
      const colH = isBackWave
        ? this.waveCols[Math.max(0, Math.min(WAVE_COLS - 1, WAVE_COLS - 1 - i))].h * 0.55
        : this.waveCols[i].h;
      const rawY = baseLiquidY + slopeY + ambient + colH;
      // 严格防溢出钳位：绝不超过玻璃顶盖下沿 6px，也绝不低于罐底
      const minY = box.y + 6;
      const maxY = box.y + box.h - 4;
      return Math.max(minY, Math.min(maxY, rawY));
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      this.stepPhysics();

      const colors = this.readColors();
      const spec = this.getVesselSpec();
      const box = spec.box;
      const isPixel = this.theme === 'theme-pixel';
      const isCyber = this.theme === 'theme-cyber';

      // 0. 罐体外扩冲击波光环
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += 4.4;
        sw.alpha *= 0.905;
        if (sw.alpha < 0.02 || sw.r > sw.maxR) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.width / 2, this.height / 2 + 4, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color || colors.top;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = sw.width || (isCyber ? 3.2 : 2.6);
        ctx.stroke();
        ctx.restore();
      }

      // 0.5 拖拽投喂磁吸高亮环
      if (this.isMagnetHover) {
        ctx.save();
        const pulseR = 96 + Math.sin(this.wavePhase * 2) * 5;
        ctx.beginPath();
        ctx.arc(this.width / 2, this.height / 2 + 4, pulseR, 0, Math.PI * 2);
        ctx.strokeStyle = colors.top;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.restore();
      }

      // 气压微颤偏移
      const jitter = this.shakePressure > 25 ? (this.shakePressure / 100) * 3.2 : this.squeezePhase > 0 ? 2.4 : 0;
      const jx = jitter ? (Math.random() - 0.5) * jitter : 0;
      const jy = jitter ? (Math.random() - 0.5) * jitter : 0;

      // 应用居中重力钟摆旋转 + 弹性缩放 + 弹跳变换
      ctx.save();
      ctx.translate(this.width / 2 + jx, this.height / 2 + this.bounceY + jy);
      ctx.rotate(this.vesselAngle);
      ctx.scale(this.scaleX, this.scaleY);
      ctx.translate(-this.width / 2, -this.height / 2);

      // 1. 罐体玻璃内部柔和背底与投影（段位光环 + 挤压高压光晕）
      ctx.save();
      if (!isPixel) {
        const tierGlow =
          this.squeezeGlow > 0.1
            ? `rgba(255, 77, 109, ${(0.55 * this.squeezeGlow).toFixed(2)})`
            : this.tier >= 3
            ? `hsla(${(this.wavePhase * 32) % 360}, 90%, 62%, 0.52)`
            : this.tier === 2
            ? 'rgba(56, 189, 248, 0.48)'
            : this.tier === 1
            ? 'rgba(245, 158, 11, 0.46)'
            : colors.glow;
        ctx.shadowColor = this.isOverdraft ? colors.glow : tierGlow;
        ctx.shadowBlur = isCyber || this.tier > 0 || this.squeezeGlow > 0.1 ? 32 : 22;
        ctx.shadowOffsetY = 8;
      }
      this.drawRoundedRectPath(ctx, box.x, box.y, box.w, box.h, box.r);
      ctx.fillStyle = colors.glassBg;
      ctx.fill();
      ctx.restore();

      // 2. 60fps 1D 浅水波液体（严格裁切在玻璃内腔，永不溢出）
      ctx.save();
      this.drawRoundedRectPath(ctx, box.x, box.y, box.w, box.h, box.r);
      ctx.clip();

      const baseLiquidY = box.y + box.h - box.h * this.currentLevel;
      const grad = ctx.createLinearGradient(0, Math.max(box.y, baseLiquidY - 18), 0, box.y + box.h);
      grad.addColorStop(0, colors.top);
      grad.addColorStop(1, colors.bottom);

      // 后层景深波
      ctx.beginPath();
      ctx.moveTo(box.x - 2, box.y + box.h + 4);
      for (let i = 0; i < WAVE_COLS; i++) {
        const x = box.x + (i / (WAVE_COLS - 1)) * box.w;
        const y = this.getSurfaceY(i, box, baseLiquidY, true);
        ctx.lineTo(x, isPixel ? Math.round(y / 5) * 5 : y);
      }
      ctx.lineTo(box.x + box.w + 2, box.y + box.h + 4);
      ctx.closePath();
      ctx.fillStyle = colors.top;
      ctx.globalAlpha = 0.42;
      ctx.fill();

      // 前层主液面（平滑二次曲线插值）
      ctx.globalAlpha = 1;
      const pts = [];
      for (let i = 0; i < WAVE_COLS; i++) {
        const x = box.x + (i / (WAVE_COLS - 1)) * box.w;
        const y = this.getSurfaceY(i, box, baseLiquidY, false);
        pts.push({ x, y: isPixel ? Math.round(y / 5) * 5 : y });
      }

      ctx.beginPath();
      ctx.moveTo(box.x - 2, box.y + box.h + 4);
      ctx.lineTo(pts[0].x, pts[0].y);
      if (isPixel) {
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) * 0.5;
          const yc = (pts[i].y + pts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      }
      ctx.lineTo(box.x + box.w + 2, box.y + box.h + 4);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 2.5 多色能量染料扩散层 + 随重力移动的折射光斑
      if (this.dyeClouds.length > 0) {
        ctx.save();
        ctx.clip();
        for (let i = this.dyeClouds.length - 1; i >= 0; i--) {
          const dc = this.dyeClouds[i];
          dc.r += (dc.maxR - dc.r) * 0.045;
          dc.y += 0.25;
          dc.x += this.liquidAngle * 1.4;
          dc.alpha *= 0.978;
          if (dc.alpha < 0.025) {
            this.dyeClouds.splice(i, 1);
            continue;
          }
          const dGrad = ctx.createRadialGradient(dc.x, dc.y, 2, dc.x, dc.y, dc.r);
          dGrad.addColorStop(0, dc.color);
          dGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = dc.alpha;
          ctx.fillStyle = dGrad;
          ctx.beginPath();
          ctx.arc(dc.x, dc.y, dc.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 液面高光弯月面泡沫线
      if (!isPixel) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x + 2, pts[0].y + 1.5);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) * 0.5;
          const yc = (pts[i].y + pts[i + 1].y) * 0.5 + 1.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y + 1.5, xc, yc);
        }
        ctx.strokeStyle = isCyber ? 'rgba(200, 255, 248, 0.9)' : 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 内部上升气泡（受重力横向漂移）
      this.bubbles.forEach((b) => {
        b.y -= b.speed + this.sloshEnergy * 0.08 + this.shakePressure * 0.02;
        b.x += b.drift - this.vesselAngle * 1.1 + Math.sin(this.wavePhase + b.y * 0.04) * 0.22;
        const colIdx = Math.max(0, Math.min(WAVE_COLS - 1, Math.round(((b.x - box.x) / box.w) * (WAVE_COLS - 1))));
        const localTop = pts[colIdx].y;
        if (b.y < localTop + 4 || b.x < box.x + 6 || b.x > box.x + box.w - 6) {
          Object.assign(b, this.createBubble(false));
        }
        if (b.y > localTop + 4) {
          ctx.fillStyle = isCyber
            ? `rgba(180, 255, 248, ${Math.min(0.95, b.alpha + 0.15)})`
            : `rgba(255, 255, 255, ${b.alpha})`;
          if (isPixel) {
            const s = Math.max(4, Math.round(b.r * 1.4));
            ctx.fillRect(Math.round(b.x), Math.round(b.y), s, s);
          } else {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // 液面飞溅水滴（撞壁不溢出，受重力回落）
      for (let i = this.droplets.length - 1; i >= 0; i--) {
        const d = this.droplets[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.24;
        if (d.x < box.x + 5 || d.x > box.x + box.w - 5) d.vx *= -0.6;
        if (d.y < box.y + 6) {
          d.y = box.y + 6;
          d.vy = Math.abs(d.vy) * 0.4;
        }
        d.life -= 0.025;
        if (d.life <= 0 || d.y > baseLiquidY + 18) {
          this.droplets.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, d.life * 1.2);
        ctx.fillStyle = d.color || colors.top;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 指尖戳中产生的玻璃水波纹
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rp = this.ripples[i];
        rp.r += 2.5;
        rp.alpha *= 0.91;
        if (rp.alpha < 0.03 || rp.r > rp.maxR) {
          this.ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${rp.alpha})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 3. 叠加定制透明玻璃容器贴图
      const vesselImg = this.vesselImages[this.theme] || this.vesselImages['theme-clay'];
      if (vesselImg && vesselImg.complete && vesselImg.naturalWidth > 0) {
        ctx.save();
        ctx.imageSmoothingEnabled = !isPixel;
        ctx.drawImage(vesselImg, 0, 0, this.width, this.height);
        ctx.restore();

        if (this.isOverdraft || this.squeezeGlow > 0.15) {
          ctx.save();
          this.drawRoundedRectPath(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, box.r);
          ctx.strokeStyle = this.isOverdraft
            ? 'rgba(239, 68, 68, 0.8)'
            : `rgba(255, 255, 255, ${(0.85 * this.squeezeGlow).toFixed(2)})`;
          ctx.lineWidth = 2.8;
          ctx.stroke();
          ctx.restore();
        } else if (this.canSealNow || this.currentLevel >= 0.9) {
          const t = this.wavePhase * 0.95;
          const sparkColor = this.tier >= 3 ? `hsl(${(t * 60) % 360}, 95%, 65%)` : isCyber ? '#00F5D4' : '#FBBF24';
          ctx.save();
          ctx.fillStyle = sparkColor;
          for (let i = 0; i < 8; i++) {
            const sx = box.x + 10 + ((i * 21 + Math.sin(t + i) * 9) % (box.w - 20));
            const sy = box.y + 8 + ((i * 17 + Math.cos(t * 1.1 + i * 2) * 14 + 20) % 54);
            const sr = 1.8 + Math.abs(Math.sin(t * 1.6 + i * 1.3)) * 2.6;
            ctx.globalAlpha = 0.4 + Math.abs(Math.sin(t * 1.4 + i)) * 0.6;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      } else {
        ctx.save();
        this.drawRoundedRectPath(ctx, box.x, box.y, box.w, box.h, box.r);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = this.isOverdraft ? '#EF4444' : 'rgba(255, 255, 255, 0.9)';
        ctx.stroke();
        ctx.restore();
      }

      // 4. 高压挤出时从罐口冲出的高速水柱微粒（在容器上层渲染，视觉冲击炸裂！）
      for (let i = this.ejectSparks.length - 1; i >= 0; i--) {
        const sp = this.ejectSparks[i];
        const prevX = sp.x;
        const prevY = sp.y;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.28;
        sp.life -= 0.032;
        if (sp.life <= 0) {
          this.ejectSparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, sp.life * 1.25);
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = sp.r * 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    startLoop() {
      const tick = () => {
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }
  }

  /**
   * 全局粒子动效层 2.5：
   * - 无粒子时自动休眠省电
   * - 支持 3D 翻转多边形彩带（confetti）、爆发微粒（burst）
   * - 新增 liquidJet：消费高压挤出时的物理流体液柱喷射（高速拉丝尾迹 + 镜面水滴高光 + 重力抛物线）
   */
  class ParticleFX {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.particles = [];
      this.running = false;
      this.resize();
      global.addEventListener('resize', () => this.resize());
    }

    resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      this.w = global.innerWidth;
      this.h = global.innerHeight;
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    wake() {
      if (this.running) return;
      this.running = true;
      const tick = () => {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.w, this.h);
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          const prevX = p.x;
          const prevY = p.y;
          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.gravity;
          p.vx *= p.drag;
          p.life -= p.decay;
          if (p.life <= 0 || p.y > this.h + 60) {
            this.particles.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.min(1, p.life * 1.25);

          if (p.shape === 'jet') {
            // 高压流体液滴：速度拉丝尾迹 + 水珠本体 + 白色镜面高光
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1.5, p.size * p.life * 1.35);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prevX - p.vx * 1.4, prevY - p.vy * 1.4);
            ctx.lineTo(p.x, p.y);
            ctx.stroke();

            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1.2, p.size * p.life), 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.beginPath();
            ctx.arc(p.x - p.size * 0.25, p.y - p.size * 0.25, Math.max(0.6, p.size * p.life * 0.36), 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'ribbon') {
            p.rot += p.rotSpeed;
            p.tilt += p.tiltSpeed;
            p.x += Math.sin(p.tilt) * 1.2;
            ctx.fillStyle = p.color;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, Math.max(0.18, Math.abs(Math.cos(p.tilt))));
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.8, p.size * p.life), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (this.particles.length > 0) {
          requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, this.w, this.h);
          this.running = false;
        }
      };
      requestAnimationFrame(tick);
    }

    /** 消费高压挤出液体喷射特效（物理抛物线 + 速度拉丝 + 飞溅水花） */
    liquidJet(originX, originY, targetX, targetY, colors, isOverdraft) {
      const palette = isOverdraft
        ? ['#FF3B5C', '#FF6B78', '#F97316', '#FFE4E6']
        : colors || ['#FF6B35', '#FF9A62', '#F59E0B', '#FFFFFF'];

      const dx = (targetX ?? originX) - originX;
      const dy = (targetY ?? originY + 180) - originY;
      const baseAngle = Math.atan2(dy, dx);

      // 1. 42 颗高压定向喷射液柱粒子（沿物理弧线向目标狂涌）
      for (let i = 0; i < 42; i++) {
        const spread = (Math.random() - 0.5) * 0.68;
        const speed = 7.5 + Math.random() * 9.5;
        const angle = baseAngle + spread;
        this.particles.push({
          shape: 'jet',
          x: originX + (Math.random() - 0.5) * 16,
          y: originY + (Math.random() - 0.5) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (3.5 + Math.random() * 3.5),
          gravity: 0.34,
          drag: 0.985,
          size: 3.4 + Math.random() * 5.2,
          color: palette[i % palette.length],
          life: 1,
          decay: 0.017 + Math.random() * 0.012
        });
      }

      // 2. 18 颗罐口冲天爆裂水花（反冲喷泉感）
      for (let i = 0; i < 18; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.15;
        const speed = 5.8 + Math.random() * 7.8;
        this.particles.push({
          shape: 'jet',
          x: originX + (Math.random() - 0.5) * 24,
          y: originY - 12,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 0.32,
          drag: 0.982,
          size: 2.8 + Math.random() * 4.2,
          color: i % 4 === 0 ? '#FFFFFF' : palette[i % palette.length],
          life: 1,
          decay: 0.02 + Math.random() * 0.012
        });
      }

      this.wake();
    }

    burst(x, y, colors, count) {
      const palette = colors || ['#FF6B35', '#00B8C9', '#F59E0B', '#10B981'];
      const n = count || 18;
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
        const speed = 2.4 + Math.random() * 5.6;
        this.particles.push({
          shape: i % 4 === 0 ? 'ribbon' : 'circle',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.4,
          gravity: 0.16,
          drag: 0.985,
          size: 3.4 + Math.random() * 3.6,
          w: 6 + Math.random() * 4,
          h: 3.5 + Math.random() * 2.5,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.24,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.12 + Math.random() * 0.15,
          color: palette[i % palette.length],
          life: 1,
          decay: 0.02 + Math.random() * 0.014
        });
      }
      this.wake();
    }

    confetti(count) {
      const palette = ['#FF6B35', '#F59E0B', '#10B981', '#00B8C9', '#8B5CF6', '#EC4899', '#FDE047'];
      const total = count || 72;
      for (let i = 0; i < total; i++) {
        const fromLeft = i % 2 === 0;
        this.particles.push({
          shape: 'ribbon',
          x: fromLeft ? this.w * (0.05 + Math.random() * 0.35) : this.w * (0.6 + Math.random() * 0.35),
          y: 40 + Math.random() * 60,
          vx: (fromLeft ? 1 : -1) * (1.2 + Math.random() * 4.5) + (Math.random() - 0.5) * 2.5,
          vy: -(3.2 + Math.random() * 5.2),
          gravity: 0.11,
          drag: 0.99,
          w: 7 + Math.random() * 6,
          h: 4 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.2,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.09 + Math.random() * 0.14,
          color: palette[i % palette.length],
          life: 1,
          decay: 0.0075 + Math.random() * 0.005
        });
      }
      this.wake();
    }
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.EnergyJarView = EnergyJarView;
  global.EnergyCan.ParticleFX = ParticleFX;
})(window);
