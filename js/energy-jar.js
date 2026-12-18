(function (global) {
  'use strict';

  /**
   * 能量罐头旗舰物理引擎 v4.0（60fps Canvas 2D + 4套专属透明玻璃容器贴图）
   * 升级特性：
   * - 多色能量染料扩散（不同任务注入专属颜色，随液波融合）
   * - 反向抽离动效（兑换心愿时液面下陷回弹 + 向上抽离光粒）
   * - 摇一摇气压系统（气压拉满罐体微颤，触发爆裂喷发）
   * - 罐体段位光环（标准 / 鎏金 / 晶钻 / 全息棱镜）
   * - ParticleFX 2.0：3D 翻转多边形彩带 + 无粒子自动休眠省电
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
      this.tier = 0; // 0: 标准, 1: 鎏金, 2: 晶钻, 3: 全息棱镜
      this.canSealNow = false;
      this.isMagnetHover = false;

      // 波浪与倾角物理
      this.wavePhase = 0;
      this.sloshEnergy = 0;
      this.tiltAngle = 0;
      this.targetTilt = 0;
      this.gyroTilt = 0;
      this.shakePressure = 0; // 0..100 摇晃气压

      // 果冻弹性形变弹簧 (Squash & Stretch)
      this.scaleX = 1;
      this.scaleY = 1;
      this.velScaleX = 0;
      this.velScaleY = 0;

      // 弹跳浮起位移（承接能量球落入 / 抽离下沉）
      this.bounceY = 0;
      this.velBounceY = 0;

      // 内部气泡、飞溅水滴、指尖涟漪、外扩冲击波、多色染料云、抽离光丝
      this.bubbles = [];
      this.droplets = [];
      this.ripples = [];
      this.shockwaves = [];
      this.dyeClouds = [];
      this.drainSparks = [];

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
      this.bubbles = Array.from({ length: 20 }, () => this.createBubble(true));
    }

    createBubble(randomY) {
      const box = this.getVesselSpec().box;
      return {
        x: box.x + 12 + Math.random() * (box.w - 24),
        y: randomY ? box.y + 30 + Math.random() * (box.h - 38) : box.y + box.h - 4,
        r: 1.8 + Math.random() * 3.8,
        speed: 0.45 + Math.random() * 1.1,
        drift: (Math.random() - 0.5) * 0.36,
        alpha: 0.34 + Math.random() * 0.5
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
        const ratio = sealStatus.canSealNow ? 0.96 : sealStatus.currentCanProgress / sealStatus.capacity;
        this.targetLevel = Math.max(0.14, Math.min(0.96, ratio));
      } else {
        const normalized = Math.max(0.14, Math.min(0.95, points / 300));
        this.targetLevel = normalized;
      }
    }

    setMagnetHover(active) {
      this.isMagnetHover = Boolean(active);
      if (active) {
        this.sloshEnergy = Math.max(this.sloshEnergy, 6);
      }
    }

    setTilt(rad) {
      this.targetTilt = Math.max(-0.22, Math.min(0.22, rad || 0));
    }

    setGyroTilt(rad) {
      this.gyroTilt = Math.max(-0.14, Math.min(0.14, rad || 0));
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
    addShakeEnergy(amount) {
      this.shakePressure = Math.min(100, this.shakePressure + (amount || 14));
      this.sloshEnergy = Math.min(24, this.sloshEnergy + 5);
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

    /** 反向抽离动效（兑换心愿时液面下陷 + 向上抽离光粒） */
    drain(strength) {
      const s = strength || 12;
      this.sloshEnergy = Math.min(20, this.sloshEnergy + s * 0.8);
      this.velScaleX -= 0.06;
      this.velScaleY += 0.08;
      this.velBounceY += 2.6;

      const box = this.getVesselSpec().box;
      const liquidTopY = box.y + box.h - box.h * this.currentLevel;
      for (let i = 0; i < 14; i++) {
        this.drainSparks.push({
          x: box.x + 18 + Math.random() * (box.w - 36),
          y: liquidTopY + Math.random() * 24,
          vx: (Math.random() - 0.5) * 1.6,
          vy: -(2.8 + Math.random() * 3.6),
          r: 2 + Math.random() * 2.5,
          life: 1
        });
      }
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

      const box = this.getVesselSpec().box;
      const dropCount = Math.min(14, Math.round(s * 0.65));
      const liquidTopY = box.y + box.h - box.h * this.currentLevel;
      const originX = typeof opts.x === 'number' ? opts.x : this.width / 2 + (Math.random() - 0.5) * 32;
      for (let i = 0; i < dropCount; i++) {
        this.droplets.push({
          x: originX + (Math.random() - 0.5) * 36,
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
          alpha: 0.76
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
      this.targetTilt = Math.max(-0.18, Math.min(0.18, sideBias * 0.14));
      this.pulse(10, { x: localX, popLid: true });
    }

    /** 剧烈气泡爆发（双击罐头 / 摇晃满压 / 达成里程碑 / 封罐） */
    fizzBurst(color) {
      this.pulse(19, { popLid: true, shockwave: true, dyeColor: color });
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

      const combinedTilt = this.targetTilt + this.gyroTilt;
      this.tiltAngle += (combinedTilt - this.tiltAngle) * 0.16;
      this.targetTilt *= 0.88;

      this.wavePhase += 0.058 + this.sloshEnergy * 0.0085 + this.shakePressure * 0.0012;
      this.sloshEnergy *= 0.935;
      if (this.shakePressure > 0) {
        this.shakePressure = Math.max(0, this.shakePressure - 0.35);
      }

      const stiffness = 0.22;
      const damping = 0.72;
      this.velScaleX = (this.velScaleX + (1 - this.scaleX) * stiffness) * damping;
      this.velScaleY = (this.velScaleY + (1 - this.scaleY) * stiffness) * damping;
      this.scaleX += this.velScaleX;
      this.scaleY += this.velScaleY;

      this.velBounceY = (this.velBounceY + (0 - this.bounceY) * 0.22) * 0.74;
      this.bounceY += this.velBounceY;
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      this.stepPhysics();

      const colors = this.readColors();
      const spec = this.getVesselSpec();
      const box = spec.box;
      const isPixel = this.theme === 'theme-pixel';
      const isNotion = this.theme === 'theme-notion';
      const isCyber = this.theme === 'theme-cyber';

      // 0. 罐体外扩冲击波光环
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.r += 3.9;
        sw.alpha *= 0.91;
        if (sw.alpha < 0.02 || sw.r > sw.maxR) {
          this.shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.width / 2, this.height / 2 + 4, sw.r, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color || colors.top;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = isCyber ? 3.2 : 2.6;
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
      const jitter = this.shakePressure > 25 ? (this.shakePressure / 100) * 3.2 : 0;
      const jx = jitter ? (Math.random() - 0.5) * jitter : 0;
      const jy = jitter ? (Math.random() - 0.5) * jitter : 0;

      // 应用居中弹性缩放 + 倾斜 + 弹跳变换
      ctx.save();
      ctx.translate(this.width / 2 + jx, this.height / 2 + this.bounceY + jy);
      ctx.rotate(this.tiltAngle);
      ctx.scale(this.scaleX, this.scaleY);
      ctx.translate(-this.width / 2, -this.height / 2);

      // 1. 罐体玻璃内部柔和背底与投影（段位光环）
      ctx.save();
      if (!isPixel) {
        const tierGlow =
          this.tier >= 3
            ? `hsla(${(this.wavePhase * 32) % 360}, 90%, 62%, 0.52)`
            : this.tier === 2
            ? 'rgba(56, 189, 248, 0.48)'
            : this.tier === 1
            ? 'rgba(245, 158, 11, 0.46)'
            : colors.glow;
        ctx.shadowColor = this.isOverdraft ? colors.glow : tierGlow;
        ctx.shadowBlur = isCyber || this.tier > 0 ? 30 : 22;
        ctx.shadowOffsetY = 8;
      }
      this.drawRoundedRectPath(ctx, box.x, box.y, box.w, box.h, box.r);
      ctx.fillStyle = colors.glassBg;
      ctx.fill();
      ctx.restore();

      // 2. 60fps 液体波浪、多色染料、气泡、飞溅水滴与指尖涟漪
      ctx.save();
      this.drawRoundedRectPath(ctx, box.x, box.y, box.w, box.h, box.r);
      ctx.clip();

      const liquidTopY = box.y + box.h - box.h * this.currentLevel;
      const amp = (isNotion ? 2.8 : 5.4) + this.sloshEnergy * 0.56 + this.shakePressure * 0.05;

      const grad = ctx.createLinearGradient(0, liquidTopY - 12, 0, box.y + box.h);
      grad.addColorStop(0, colors.top);
      grad.addColorStop(1, colors.bottom);

      const step = isPixel ? 8 : 4;

      // 后层浅波
      ctx.beginPath();
      ctx.moveTo(box.x - 4, box.y + box.h + 4);
      for (let x = box.x - 4; x <= box.x + box.w + step; x += step) {
        const tiltOffset = (x - (box.x + box.w / 2)) * (-this.tiltAngle * 1.15);
        const y = liquidTopY + tiltOffset + Math.sin(x * 0.052 - this.wavePhase * 0.82) * (amp * 0.72) - 4;
        ctx.lineTo(x, isPixel ? Math.round(y / 5) * 5 : y);
      }
      ctx.lineTo(box.x + box.w + 4, box.y + box.h + 4);
      ctx.closePath();
      ctx.fillStyle = colors.top;
      ctx.globalAlpha = 0.45;
      ctx.fill();

      // 前层主液面
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(box.x - 4, box.y + box.h + 4);
      for (let x = box.x - 4; x <= box.x + box.w + step; x += step) {
        const tiltOffset = (x - (box.x + box.w / 2)) * (-this.tiltAngle * 1.2);
        const y = liquidTopY + tiltOffset + Math.sin(x * 0.048 + this.wavePhase) * amp;
        ctx.lineTo(x, isPixel ? Math.round(y / 5) * 5 : y);
      }
      ctx.lineTo(box.x + box.w + 4, box.y + box.h + 4);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // 2.5 多色能量染料扩散层（仅在液体内部扩散融合）
      if (this.dyeClouds.length > 0) {
        ctx.save();
        ctx.clip();
        for (let i = this.dyeClouds.length - 1; i >= 0; i--) {
          const dc = this.dyeClouds[i];
          dc.r += (dc.maxR - dc.r) * 0.045;
          dc.y += 0.25;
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

      // 液面高光泡沫线
      if (!isPixel) {
        ctx.beginPath();
        for (let x = box.x + 4; x <= box.x + box.w - 4; x += 5) {
          const tiltOffset = (x - (box.x + box.w / 2)) * (-this.tiltAngle * 1.2);
          const y = liquidTopY + tiltOffset + Math.sin(x * 0.048 + this.wavePhase) * amp;
          if (x === box.x + 4) ctx.moveTo(x, y + 1.5);
          else ctx.lineTo(x, y + 1.5);
        }
        ctx.strokeStyle = isCyber ? 'rgba(200, 255, 248, 0.85)' : 'rgba(255, 255, 255, 0.68)';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // 内部上升气泡
      this.bubbles.forEach((b) => {
        b.y -= b.speed + this.sloshEnergy * 0.08 + this.shakePressure * 0.02;
        b.x += b.drift + Math.sin(this.wavePhase + b.y * 0.04) * 0.22;
        if (b.y < liquidTopY + 5 || b.x < box.x + 6 || b.x > box.x + box.w - 6) {
          Object.assign(b, this.createBubble(false));
        }
        if (b.y > liquidTopY + 4) {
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

      // 液面飞溅水滴
      for (let i = this.droplets.length - 1; i >= 0; i--) {
        const d = this.droplets[i];
        d.x += d.vx;
        d.y += d.vy;
        d.vy += 0.24;
        d.life -= 0.025;
        if (d.life <= 0 || d.y > liquidTopY + 14) {
          this.droplets.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, d.life * 1.2);
        ctx.fillStyle = d.color || colors.top;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 兑换心愿反向抽离光粒
      for (let i = this.drainSparks.length - 1; i >= 0; i--) {
        const sp = this.drainSparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy -= 0.08;
        sp.life -= 0.032;
        if (sp.life <= 0) {
          this.drainSparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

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

        if (this.isOverdraft) {
          ctx.save();
          this.drawRoundedRectPath(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, box.r);
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.78)';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.restore();
        } else if (this.canSealNow || this.currentLevel >= 0.92) {
          // 能量满格 MAX / 可封罐星芒微粒呼吸光效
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
   * 全局粒子动效层 2.0：
   * - 无粒子时自动休眠停止 rAF（降低 iPhone 发热与耗电）
   * - 支持 3D 翻转多边形彩带（confetti）+ 爆发微粒（burst）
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
          p.x += p.vx;
          p.y += p.vy;
          p.vy += p.gravity;
          p.vx *= p.drag;
          p.life -= p.decay;
          if (p.life <= 0 || p.y > this.h + 40) {
            this.particles.splice(i, 1);
            continue;
          }

          ctx.save();
          ctx.globalAlpha = Math.min(1, p.life * 1.25);
          ctx.fillStyle = p.color;

          if (p.shape === 'ribbon') {
            p.rot += p.rotSpeed;
            p.tilt += p.tiltSpeed;
            const swayX = Math.sin(p.tilt) * 1.2;
            p.x += swayX;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            const scaleY = Math.cos(p.tilt);
            ctx.scale(1, Math.max(0.18, Math.abs(scaleY)));
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          } else {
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

    /** 里程碑 / 封罐 / 成就达成：全屏 3D 翻转多边形礼花彩带 */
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
