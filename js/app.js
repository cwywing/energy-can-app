(function (global) {
  'use strict';

  const {
    store,
    soundEngine,
    IconKit,
    CloudSync,
    TimeFormatter,
    DynamicPricing,
    Achievements,
    EnergyJarView,
    ParticleFX
  } = global.EnergyCan;

  const THEME_META = {
    'theme-clay': { icon: 'theme-clay', color: '#F5F4F8', label: '液态玻璃', jarImg: './assets/jar-clay.png' },
    'theme-pixel': { icon: 'theme-pixel', color: '#F2F0E6', label: '复古掌机', jarImg: './assets/jar-pixel.png' },
    'theme-notion': { icon: 'theme-notion', color: '#FAF8F4', label: '瑞士手账', jarImg: './assets/jar-notion.png' },
    'theme-cyber': { icon: 'theme-cyber', color: '#090B12', label: '暗夜舱', jarImg: './assets/jar-cyber.png' }
  };

  /** 不同任务图标对应的专属能量染料色（落入罐头时呈多色融合） */
  const ICON_ENERGY_COLORS = {
    bike: '#0EA5E9',
    dumbbell: '#FF6B35',
    stairs: '#F59E0B',
    target: '#8B5CF6',
    droplet: '#00C2D1',
    run: '#EC4899',
    book: '#10B981',
    bolt: '#FF7A2F',
    flame: '#EF4444',
    sprout: '#22C55E',
    sun: '#FBBF24',
    brain: '#6366F1',
    heart: '#F43F5E',
    meditate: '#A855F7',
    code: '#38BDF8',
    music: '#EC4899',
    trophy: '#F59E0B'
  };

  const TIER_LABELS = ['标准玻璃罐', '鎏金能量罐', '晶钻能量罐', '全息棱镜罐'];

  const TAB_ORDER = ['home', 'tasks', 'rewards', 'flow'];
  const tabScrollTop = { home: 0, tasks: 0, rewards: 0, flow: 0 };
  const FLOW_PAGE_SIZE = 40;

  let currentTab = 'home';
  let flowFilter = 'all';
  let flowVisibleCount = FLOW_PAGE_SIZE;
  let displayedPoints = null;
  let jarView = null;
  let particleFx = null;

  // 一键连击状态（连续点击任意任务 2.4 秒内自动叠加 Combo）
  let comboCount = 0;
  let comboTimer = null;
  let gyroEnabled = false;
  let shakeEnabled = false;
  let gyroRequesting = false;
  let shakeRequesting = false;

  // 3D 奖章庆祝队列，避免多个高光同时弹出互相覆盖
  const celebrationQueue = [];
  let isCelebrationOpen = false;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTaskDyeColor(iconId) {
    return ICON_ENERGY_COLORS[iconId] || (store.currentTheme === 'theme-cyber' ? '#00F5D4' : '#FF6B35');
  }

  function hydrateStaticIcons() {
    document.querySelectorAll('.icon-slot[data-icon]').forEach((el) => {
      const iconName = el.dataset.icon;
      const size = Number(el.dataset.size || 20);
      const colored = el.dataset.colored === 'true';
      el.innerHTML = IconKit.renderIcon(iconName, { size, colored });
    });
  }

  /**
   * Odometer 机械滚轮数字渲染：
   * 每位数字独立弹簧滚动，加分上滚、扣分下滚，带极轻棘轮声
   */
  function animatePointsTo(target) {
    const el = document.getElementById('jar-points-number');
    if (!el) return;
    const nextVal = Number(target) || 0;
    const str = String(nextVal);
    const prevStr = displayedPoints === null ? null : String(displayedPoints);

    if (prevStr === str && el.querySelector('.odometer-wrap')) {
      return;
    }

    const changed = prevStr !== null && prevStr !== str;
    displayedPoints = nextVal;

    const chars = str.split('');
    let wrap = el.querySelector('.odometer-wrap');
    const needRebuild =
      !wrap ||
      wrap.children.length !== chars.length ||
      chars.some((ch, idx) => {
        const child = wrap.children[idx];
        const isDigit = /\d/.test(ch);
        return isDigit ? !child.classList.contains('odometer-col') : !child.classList.contains('odometer-sign');
      });

    if (needRebuild) {
      el.innerHTML = `<span class="odometer-wrap">${chars
        .map((ch) => {
          if (!/\d/.test(ch)) {
            return `<span class="odometer-sign">${escapeHtml(ch)}</span>`;
          }
          const digits = Array.from({ length: 10 }, (_, d) => `<span class="odometer-digit">${d}</span>`).join('');
          return `<span class="odometer-col"><span class="odometer-strip" style="transform:translateY(-${Number(ch) * 1.06}em)">${digits}</span></span>`;
        })
        .join('')}</span>`;
      wrap = el.querySelector('.odometer-wrap');
    } else {
      chars.forEach((ch, idx) => {
        if (!/\d/.test(ch)) return;
        const strip = wrap.children[idx].querySelector('.odometer-strip');
        if (strip) {
          strip.style.transform = `translateY(-${Number(ch) * 1.06}em)`;
        }
      });
    }

    if (changed) {
      el.classList.remove('is-popping');
      void el.offsetWidth;
      el.classList.add('is-popping');
      setTimeout(() => el.classList.remove('is-popping'), 240);
      soundEngine.playOdometerTick();
    }
  }

  /** 触发一键连击胶囊提示 */
  function bumpCombo() {
    comboCount += 1;
    clearTimeout(comboTimer);

    const pill = ensureComboPill();
    if (comboCount >= 2 && pill) {
      pill.textContent = comboCount >= 5 ? `MAX COMBO ×${comboCount}` : `COMBO ×${comboCount}`;
      pill.classList.add('is-visible');
    }

    comboTimer = setTimeout(() => {
      comboCount = 0;
      if (pill) pill.classList.remove('is-visible');
    }, 2400);

    return comboCount;
  }

  function ensureComboPill() {
    let pill = document.getElementById('jar-combo-pill');
    if (!pill) {
      const stage = document.querySelector('.hero-stage');
      if (!stage) return null;
      pill = document.createElement('div');
      pill.id = 'jar-combo-pill';
      pill.className = 'jar-combo-pill';
      stage.appendChild(pill);
    }
    return pill;
  }

  /** 触发整个视口微震（长按暴击 / 封罐 / 拉闸透支） */
  function triggerScreenShake(isOverdraftTrip) {
    const shell = document.getElementById('app-shell');
    if (!shell) return;
    const cls = isOverdraftTrip ? 'is-overdraft-trip' : 'is-screen-shaking';
    shell.classList.remove('is-screen-shaking', 'is-overdraft-trip');
    void shell.offsetWidth;
    shell.classList.add(cls);
    setTimeout(() => shell.classList.remove(cls), isOverdraftTrip ? 680 : 320);
  }

  /** 液态能量球沿二阶贝塞尔弧线飞入能量罐头，落水瞬间注入任务专属染料 + 溅水花 */
  function launchEnergyOrbs(triggerEvent, count, dyeColor) {
    const jarEl = document.getElementById('jar-visual-wrap');
    if (!jarEl || currentTab !== 'home') return;

    const jarRect = jarEl.getBoundingClientRect();
    const targetX = jarRect.left + jarRect.width / 2;
    const targetY = jarRect.top + jarRect.height * 0.42;

    const srcRect =
      triggerEvent && triggerEvent.target && triggerEvent.target.getBoundingClientRect
        ? triggerEvent.target.getBoundingClientRect()
        : null;
    const startX =
      typeof triggerEvent?.clientX === 'number' && triggerEvent.clientX > 0
        ? triggerEvent.clientX
        : srcRect
        ? srcRect.left + srcRect.width / 2
        : window.innerWidth / 2;
    const startY =
      typeof triggerEvent?.clientY === 'number' && triggerEvent.clientY > 0
        ? triggerEvent.clientY
        : srcRect
        ? srcRect.top + srcRect.height / 2
        : window.innerHeight * 0.65;

    const orbCount = Math.min(9, Math.max(3, count || 4));
    for (let i = 0; i < orbCount; i++) {
      const orb = document.createElement('div');
      orb.className = 'flying-orb';
      if (dyeColor) {
        orb.style.background = `radial-gradient(circle at 35% 35%, #FFFFFF 0%, ${dyeColor} 68%)`;
        orb.style.boxShadow = `0 0 14px ${dyeColor}`;
      }
      document.body.appendChild(orb);

      const spreadX = (Math.random() - 0.5) * 96;
      const ctrlX = (startX + targetX) / 2 + spreadX;
      const ctrlY = Math.min(startY, targetY) - 66 - Math.random() * 54;
      const delay = i * 36;
      const duration = 380 + Math.random() * 100;
      const t0 = performance.now() + delay;

      function animateOrb(now) {
        if (now < t0) {
          orb.style.opacity = '0';
          requestAnimationFrame(animateOrb);
          return;
        }
        const p = Math.min(1, (now - t0) / duration);
        const ease = 1 - Math.pow(1 - p, 2.2);
        const inv = 1 - ease;
        const x = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * targetX;
        const y = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * targetY;
        const scale = 1.24 - ease * 0.56;
        orb.style.opacity = String(p < 0.85 ? 1 : (1 - p) / 0.15);
        orb.style.transform = `translate3d(${x - 6}px, ${y - 6}px, 0) scale(${scale})`;

        if (p < 1) {
          requestAnimationFrame(animateOrb);
        } else {
          orb.remove();
          if (jarView) {
            const isLast = i === orbCount - 1;
            jarView.pulse(isLast ? 14 : 6, {
              popLid: isLast,
              shockwave: isLast && orbCount >= 6,
              dyeColor: isLast ? dyeColor : null
            });
          }
        }
      }
      requestAnimationFrame(animateOrb);
    }
  }

  /** 兑换心愿时的反向能量抽离流光：从罐头液面抽出飞向心愿卡片 */
  function launchDrainOrbs(triggerEvent) {
    const jarEl = document.getElementById('jar-visual-wrap');
    const jarRect = jarEl && currentTab === 'home' ? jarEl.getBoundingClientRect() : null;
    const startX = jarRect ? jarRect.left + jarRect.width / 2 : window.innerWidth / 2;
    const startY = jarRect ? jarRect.top + jarRect.height * 0.45 : 140;

    const srcRect =
      triggerEvent && triggerEvent.target && triggerEvent.target.getBoundingClientRect
        ? triggerEvent.target.getBoundingClientRect()
        : null;
    const targetX = srcRect ? srcRect.left + srcRect.width / 2 : window.innerWidth / 2;
    const targetY = srcRect ? srcRect.top + srcRect.height / 2 : window.innerHeight * 0.62;

    for (let i = 0; i < 6; i++) {
      const orb = document.createElement('div');
      orb.className = 'drain-orb';
      document.body.appendChild(orb);

      const ctrlX = (startX + targetX) / 2 + (Math.random() - 0.5) * 90;
      const ctrlY = Math.min(startY, targetY) - 48 - Math.random() * 40;
      const delay = i * 32;
      const duration = 360 + Math.random() * 80;
      const t0 = performance.now() + delay;

      function step(now) {
        if (now < t0) {
          orb.style.opacity = '0';
          requestAnimationFrame(step);
          return;
        }
        const p = Math.min(1, (now - t0) / duration);
        const ease = 1 - Math.pow(1 - p, 2);
        const inv = 1 - ease;
        const x = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * targetX;
        const y = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * targetY;
        orb.style.opacity = String(p < 0.8 ? 1 : (1 - p) / 0.2);
        orb.style.transform = `translate3d(${x - 5}px, ${y - 5}px, 0) scale(${1.1 - ease * 0.4})`;
        if (p < 1) requestAnimationFrame(step);
        else orb.remove();
      }
      requestAnimationFrame(step);
    }
  }

  function spawnFloatingDelta(triggerEvent, text, isSpend) {
    const rect =
      triggerEvent && triggerEvent.target && triggerEvent.target.getBoundingClientRect
        ? triggerEvent.target.getBoundingClientRect()
        : null;
    const x =
      typeof triggerEvent?.clientX === 'number' && triggerEvent.clientX > 0
        ? triggerEvent.clientX
        : rect
        ? rect.left + rect.width / 2
        : window.innerWidth / 2;
    const y =
      typeof triggerEvent?.clientY === 'number' && triggerEvent.clientY > 0
        ? triggerEvent.clientY - 12
        : rect
        ? rect.top + 4
        : window.innerHeight / 2;
    const el = document.createElement('div');
    el.className = 'floating-delta' + (isSpend ? ' is-spend' : '');
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  function pulseCardFeedback(triggerEvent) {
    const card =
      triggerEvent && triggerEvent.target && triggerEvent.target.closest
        ? triggerEvent.target.closest('.bento-tile, .shelf-card, .task-card, .reward-card')
        : null;
    if (!card) return;
    card.classList.remove('is-just-earned');
    void card.offsetWidth;
    card.classList.add('is-just-earned');
    setTimeout(() => card.classList.remove('is-just-earned'), 540);
  }

  function showToast(message, options) {
    const opts = options || {};
    const container = document.getElementById('toast-container');
    const item = document.createElement('div');
    item.className = 'toast-item' + (opts.variant ? ` is-${opts.variant}` : '');

    const left = document.createElement('div');
    left.className = 'toast-left';
    if (opts.icon) {
      left.innerHTML = IconKit.renderIcon(opts.icon, { size: 16 });
    }
    const textSpan = document.createElement('span');
    textSpan.textContent = message;
    left.appendChild(textSpan);
    item.appendChild(left);

    if (opts.allowUndo) {
      const undoBtn = document.createElement('button');
      undoBtn.className = 'toast-undo-btn';
      undoBtn.type = 'button';
      undoBtn.textContent = '撤销';
      undoBtn.addEventListener('click', () => {
        if (store.undoLastAction()) {
          soundEngine.playTap(store.currentTheme);
          item.remove();
          showToast('已撤销刚才的操作', { icon: 'check-circle' });
        }
      });
      item.appendChild(undoBtn);
    }

    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = '0';
      item.style.transform = 'translateY(-10px)';
      item.style.transition = 'all 0.22s ease';
      setTimeout(() => item.remove(), 220);
    }, opts.duration || 2600);
  }

  /**
   * 全屏 3D 旋转反光奖章庆祝层（支持手指拖拽 3D 倾斜赏玩）
   */
  function enqueueCelebration(payload) {
    celebrationQueue.push(payload);
    if (!isCelebrationOpen) {
      processNextCelebration();
    }
  }

  function processNextCelebration() {
    const overlay = document.getElementById('celebration-overlay');
    if (!overlay || celebrationQueue.length === 0) {
      isCelebrationOpen = false;
      return;
    }
    isCelebrationOpen = true;
    const item = celebrationQueue.shift();

    if (particleFx) particleFx.confetti(76);
    soundEngine.playFanfare(store.currentTheme);

    overlay.innerHTML = `
      <div class="celeb-stage">
        <div class="celeb-godrays" aria-hidden="true"></div>
        <div class="celeb-card-3d" id="celeb-card-3d">
          <div class="celeb-sheen"></div>
          <span class="celeb-kicker">${escapeHtml(item.kicker || '高光时刻')}</span>
          <div class="celeb-medal" style="${item.medalBg ? `background:${item.medalBg}` : ''}">
            ${IconKit.renderIcon(item.icon || 'trophy', { size: 46 })}
          </div>
          <h3 class="celeb-title">${escapeHtml(item.title)}</h3>
          <p class="celeb-sub">${escapeHtml(item.subtitle || '')}</p>
          <div class="celeb-drag-tip">滑动卡片可 3D 旋转查看高光</div>
          <button class="celeb-cta-btn" type="button" id="btn-celeb-close">${escapeHtml(item.ctaText || '太棒了，收入囊中')}</button>
        </div>
      </div>
    `;

    overlay.classList.remove('is-hidden');
    overlay.setAttribute('aria-hidden', 'false');

    const card = overlay.querySelector('#celeb-card-3d');
    let dragging = false;

    const updateTilt = (clientX, clientY) => {
      const rect = card.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height - 0.5) * 2));
      card.style.transform = `rotateY(${nx * 18}deg) rotateX(${-ny * 14}deg)`;
      card.style.setProperty('--mx', `${(nx * 0.5 + 0.5) * 100}%`);
      card.style.setProperty('--my', `${(ny * 0.5 + 0.5) * 100}%`);
    };

    const resetTilt = () => {
      dragging = false;
      card.style.transform = 'rotateY(0deg) rotateX(0deg)';
    };

    card.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      dragging = true;
      updateTilt(e.clientX, e.clientY);
    });
    card.addEventListener('pointermove', (e) => {
      if (!dragging && e.pointerType !== 'mouse') return;
      updateTilt(e.clientX, e.clientY);
    });
    card.addEventListener('pointerup', resetTilt);
    card.addEventListener('pointerleave', resetTilt);

    const dismiss = () => {
      soundEngine.playTap(store.currentTheme);
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (celebrationQueue.length > 0) {
          processNextCelebration();
        } else {
          isCelebrationOpen = false;
        }
      }, 260);
    };

    overlay.querySelector('#btn-celeb-close').addEventListener('click', dismiss);
    overlay.addEventListener(
      'click',
      (e) => {
        if (e.target === overlay) dismiss();
      },
      { once: true }
    );
  }

  /** 通用滑动确认轨道（复用于心愿撕票 & 透支拉闸） */
  function bindSlideConfirmTrack(trackEl, { onProgress, onComplete, soundKind }) {
    const thumb = trackEl.querySelector('.slide-confirm-thumb');
    const fill = trackEl.querySelector('.slide-confirm-fill');
    const label = trackEl.querySelector('.slide-confirm-label');
    if (!thumb || !fill) return;

    let dragging = false;
    let startX = 0;
    let maxDist = 0;
    let lastTickStep = -1;
    let completed = false;

    const reset = () => {
      dragging = false;
      thumb.style.transition = 'transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)';
      fill.style.transition = 'width 0.28s cubic-bezier(0.32, 0.72, 0, 1)';
      thumb.style.transform = 'translateX(0px)';
      fill.style.width = '54px';
      if (label) label.style.opacity = '1';
      if (onProgress) onProgress(0);
    };

    thumb.addEventListener('pointerdown', (e) => {
      if (completed) return;
      e.stopPropagation();
      dragging = true;
      startX = e.clientX;
      maxDist = Math.max(40, trackEl.clientWidth - thumb.clientWidth - 8);
      thumb.style.transition = 'none';
      fill.style.transition = 'none';
      thumb.setPointerCapture(e.pointerId);
      soundEngine.haptic();
    });

    thumb.addEventListener('pointermove', (e) => {
      if (!dragging || completed) return;
      const dx = Math.max(0, Math.min(maxDist, e.clientX - startX));
      const progress = dx / maxDist;
      thumb.style.transform = `translateX(${dx}px)`;
      fill.style.width = `${dx + 50}px`;
      if (label) label.style.opacity = String(Math.max(0.15, 1 - progress * 1.1));
      if (onProgress) onProgress(progress);

      const step = Math.floor(progress * 6);
      if (step > lastTickStep && step > 0) {
        lastTickStep = step;
        if (soundKind === 'danger') {
          soundEngine.playSliderTick(progress);
        } else {
          soundEngine.haptic();
        }
      }

      if (progress >= 0.92) {
        completed = true;
        dragging = false;
        thumb.style.transform = `translateX(${maxDist}px)`;
        fill.style.width = '100%';
        if (onComplete) onComplete();
      }
    });

    const endDrag = () => {
      if (!dragging || completed) return;
      lastTickStep = -1;
      reset();
    };
    thumb.addEventListener('pointerup', endDrag);
    thumb.addEventListener('pointercancel', endDrag);
  }

  /**
   * Flighty 风格心愿兑换券撕票 / 盖章核销仪式
   */
  function showRedeemTicketModal(reward, actualCost, isOverdraft) {
    const overlay = document.getElementById('ticket-overlay');
    if (!overlay) return;

    const code = 'EC-' + String(Date.now()).slice(-6);
    const timeStr = TimeFormatter.formatClock(Date.now());

    overlay.innerHTML = `
      <div class="ticket-stage">
        <div class="ticket-card ${isOverdraft ? 'is-overdraft-ticket' : ''}" id="redeem-ticket-card">
          <div class="ticket-top">
            <div class="ticket-meta-row">
              <span>ENERGY PASS · ${code}</span>
              <span>${timeStr}</span>
            </div>
            <div class="ticket-main-row">
              <div class="squircle-icon is-lg">
                ${IconKit.renderIcon(reward.icon, { size: 26, colored: true })}
              </div>
              <div>
                <div class="ticket-title">${escapeHtml(reward.title)}</div>
                <div class="ticket-cost">-${actualCost} 能量${isOverdraft ? ' · 透支兑换' : ''}</div>
              </div>
            </div>
            <div class="ticket-stamp">已犒劳</div>
          </div>
          <div class="ticket-perforation"><div class="ticket-dash-line"></div></div>
          <div class="ticket-stub">
            <div class="slide-confirm-track" id="ticket-tear-track">
              <div class="slide-confirm-fill"></div>
              <span class="slide-confirm-label">向右滑动撕开票根核销</span>
              <div class="slide-confirm-thumb">›</div>
            </div>
          </div>
        </div>
        <button class="ticket-skip-btn" type="button" id="btn-ticket-skip">先收起，稍后享受</button>
      </div>
    `;

    overlay.classList.remove('is-hidden');
    overlay.setAttribute('aria-hidden', 'false');

    const card = overlay.querySelector('#redeem-ticket-card');
    const track = overlay.querySelector('#ticket-tear-track');
    const closeTicket = () => {
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
    };

    bindSlideConfirmTrack(track, {
      soundKind: 'normal',
      onComplete: () => {
        soundEngine.playTearTicket();
        card.classList.add('is-torn');
        setTimeout(() => {
          soundEngine.playStamp();
          card.classList.add('is-stamped');
          if (particleFx) {
            particleFx.burst(window.innerWidth / 2, window.innerHeight * 0.44, ['#10B981', '#F59E0B', '#FF6B35', '#00B8C9'], 28);
          }
        }, 160);
        setTimeout(closeTicket, 980);
      }
    });

    overlay.querySelector('#btn-ticket-skip').addEventListener('click', () => {
      soundEngine.playTap(store.currentTheme);
      closeTicket();
    });
    overlay.addEventListener(
      'click',
      (e) => {
        if (e.target === overlay) closeTicket();
      },
      { once: true }
    );
  }

  function celebrateMilestones(milestones) {
    if (!milestones || milestones.length === 0) return;
    if (jarView) jarView.fizzBurst('#F59E0B');
    milestones.forEach((m) => {
      enqueueCelebration({
        kicker: 'MILESTONE ACHIEVED',
        title: m.title,
        subtitle: m.subtitle || `已累计达成 ${Number(m['target-value']).toLocaleString()} ${m.unit || ''} 目标！`,
        icon: m.icon || 'trophy',
        medalBg: 'linear-gradient(145deg, #34D399 0%, #059669 100%)',
        ctaText: '继续下一座里程碑'
      });
    });
  }

  function celebrateBadges(badges) {
    if (!badges || badges.length === 0) return;
    badges.forEach((b) => {
      enqueueCelebration({
        kicker: 'NEW BADGE UNLOCKED',
        title: b.name,
        subtitle: b.desc,
        icon: b.icon,
        ctaText: '收进徽章墙'
      });
    });
  }

  function openSheet(title, htmlContent, bindEvents) {
    const backdrop = document.getElementById('sheet-backdrop');
    const titleEl = document.getElementById('sheet-title');
    const bodyEl = document.getElementById('sheet-body');
    titleEl.textContent = title;
    bodyEl.innerHTML = htmlContent;
    backdrop.classList.remove('is-hidden');
    backdrop.setAttribute('aria-hidden', 'false');
    if (typeof bindEvents === 'function') {
      bindEvents(bodyEl);
    }
  }

  function closeSheet() {
    const backdrop = document.getElementById('sheet-backdrop');
    backdrop.classList.add('is-hidden');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  function updateSyncDot(status) {
    const dot = document.getElementById('header-sync-dot');
    if (!dot) return;
    dot.className = 'sync-dot';
    if (!CloudSync.isConfigured()) return;
    if (status === 'synced') dot.classList.add('is-synced');
    else if (status === 'syncing') dot.classList.add('is-syncing');
    else if (status === 'offline' || status === 'error') dot.classList.add('is-offline');
  }

  function applyThemeToDOM() {
    const html = document.documentElement;
    html.classList.remove('theme-clay', 'theme-pixel', 'theme-notion', 'theme-cyber');
    html.classList.add(store.currentTheme);

    const isOverdraft = Boolean(store.userAssets['is-overdraft-active'] || store.userAssets['total-points'] < 0);
    const shell = document.getElementById('app-shell');
    if (shell) shell.classList.toggle('is-overdraft-mode', isOverdraft);

    const meta = THEME_META[store.currentTheme] || THEME_META['theme-clay'];
    const pageBg = isOverdraft ? '#FEE2E2' : meta.color;
    html.style.backgroundColor = pageBg;
    if (document.body) document.body.style.backgroundColor = pageBg;
    const metaThemeEl = document.getElementById('meta-theme-color');
    if (metaThemeEl) {
      metaThemeEl.setAttribute('content', pageBg);
    }
    const themeIconEl = document.getElementById('header-theme-icon');
    if (themeIconEl) {
      themeIconEl.innerHTML = IconKit.renderIcon(meta.icon, { size: 17, colored: true });
    }

    document.querySelectorAll('.theme-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.theme === store.currentTheme);
    });

    soundEngine.configure({
      soundEnabled: Boolean(store.settings['sound-enabled']),
      hapticsEnabled: Boolean(store.settings['haptics-enabled'])
    });
  }

  /**
   * Telegram / iOS 旗舰同款：View Transitions API 圆形水波纹扩散切肤
   */
  function switchThemeWithRipple(nextTheme, triggerEvent) {
    if (nextTheme === store.currentTheme) return;
    soundEngine.playTap(nextTheme);

    const runSwitch = () => {
      const newBadges = store.switchTheme(nextTheme);
      if (jarView) jarView.pulse(11, { popLid: true });
      if (newBadges && newBadges.length) {
        setTimeout(() => celebrateBadges(newBadges), 360);
      }
    };

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof document.startViewTransition === 'function' && !reduceMotion) {
      const rect =
        triggerEvent && triggerEvent.currentTarget && triggerEvent.currentTarget.getBoundingClientRect
          ? triggerEvent.currentTarget.getBoundingClientRect()
          : null;
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const maxR = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

      const vt = document.startViewTransition(() => {
        runSwitch();
      });
      vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`]
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)'
            }
          );
        })
        .catch(() => {});
    } else {
      const shell = document.getElementById('app-shell');
      if (shell) {
        shell.classList.remove('is-theme-morphing');
        void shell.offsetWidth;
        shell.classList.add('is-theme-morphing');
        setTimeout(() => shell.classList.remove('is-theme-morphing'), 400);
      }
      runSwitch();
    }
  }

  function getTodayTaskCounts() {
    const counts = {};
    let todayEarn = 0;
    (store.transactionFlow || []).forEach((item) => {
      if (item.type === 'earn' && TimeFormatter.isToday(item.timestamp)) {
        todayEarn += Math.abs(Number(item.amount) || 0);
        if (item['ref-id']) {
          counts[item['ref-id']] = (counts[item['ref-id']] || 0) + 1;
        }
      }
    });
    return { counts, todayEarn };
  }

  function getTimeGreeting(todayEarn) {
    const h = new Date().getHours();
    const greet = h < 6 ? '夜深了' : h < 11 ? '早安' : h < 14 ? '午安' : h < 18 ? '下午好' : '晚上好';
    return todayEarn > 0 ? `${greet} · 今日已充能 +${todayEarn}` : `${greet} · 点一下即刻充能`;
  }

  function computeLast7Days() {
    const days = [];
    const now = new Date();
    const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      days.push({
        key,
        label: offset === 0 ? '今' : weekNames[d.getDay()],
        isToday: offset === 0,
        earn: 0,
        spend: 0
      });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    (store.transactionFlow || []).forEach((item) => {
      if (!item.timestamp) return;
      const d = new Date(item.timestamp);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      const bucket = map.get(key);
      if (!bucket) return;
      if (item.type === 'earn') bucket.earn += Math.abs(Number(item.amount) || 0);
      else bucket.spend += Math.abs(Number(item.amount) || 0);
    });
    return days;
  }

  function getFeaturedMilestone() {
    const list = store.milestoneList || [];
    if (list.length === 0) return null;
    const active = list
      .filter((m) => !m['completed-at'])
      .sort((a, b) => b['current-value'] / b['target-value'] - a['current-value'] / a['target-value']);
    return active[0] || list[0];
  }

  function handleSealFullCan() {
    const res = store.sealFullCan();
    if (!res.success) {
      showToast(res.msg || '当前罐头尚未蓄满', { icon: 'alert' });
      return;
    }
    soundEngine.playSealCan(store.currentTheme);
    triggerScreenShake(false);
    if (jarView) jarView.fizzBurst('#F59E0B');

    const tierName = TIER_LABELS[res.record.tier] || TIER_LABELS[0];
    enqueueCelebration({
      kicker: `CAN #${res.sealedCans} SEALED`,
      title: `已封存第 ${res.sealedCans} 罐满格能量！`,
      subtitle: `可用积分完整保留 · 罐体已进化为「${tierName}」，并收进陈列架`,
      icon: 'can',
      medalBg: 'linear-gradient(145deg, #F59E0B 0%, #FF6B35 52%, #8B5CF6 100%)',
      ctaText: '开启下一罐蓄能'
    });
    celebrateBadges(res.newBadges);
  }

  function renderAll() {
    applyThemeToDOM();

    const points = store.userAssets['total-points'];
    const historyEarned = store.userAssets['history-earned'];
    const isOverdraft = Boolean(store.userAssets['is-overdraft-active'] || points < 0);
    const sealStatus = store.getSealStatus();

    const badgeList = Achievements.getBadgeDisplayList(store);
    const unlockedCount = badgeList.filter((b) => b.unlocked).length;
    const msDoneCount = (store.milestoneList || []).filter((m) => m['completed-at']).length;
    document.getElementById('header-badge-count').textContent = String(unlockedCount + msDoneCount + sealStatus.sealedCans);
    document.getElementById('task-badge-summary').textContent = `里程碑 ${msDoneCount}/${(store.milestoneList || []).length} · 徽章 ${unlockedCount}/${badgeList.length} · 封罐 ${sealStatus.sealedCans}`;

    const todayStats = getTodayTaskCounts();
    document.getElementById('header-subtitle').textContent = isOverdraft
      ? `透支负债 · 差 ${Math.abs(points)} 清零`
      : getTimeGreeting(todayStats.todayEarn);

    const overdraftBanner = document.getElementById('overdraft-banner');
    if (isOverdraft) {
      overdraftBanner.classList.remove('is-hidden');
      document.getElementById('overdraft-debt-msg').textContent = `当前透支 ${points} 点，再赚取 ${Math.abs(points)} 点即可清零还债`;
    } else {
      overdraftBanner.classList.add('is-hidden');
    }

    document.getElementById('home-history-earned').textContent = String(historyEarned);
    const bestStreak = store.taskList.reduce((max, t) => {
      const eff = TimeFormatter.getEffectiveStreak(t['streak-days'], t['last-record-time']);
      return Math.max(max, eff);
    }, 0);
    document.getElementById('home-best-streak').textContent = `${bestStreak} 天`;

    const pointsNumEl = document.getElementById('jar-points-number');
    pointsNumEl.classList.toggle('is-overdraft', isOverdraft);
    animatePointsTo(points);

    document.getElementById('jar-points-label').textContent = isOverdraft
      ? '透支负债中'
      : sealStatus.sealedCans > 0
      ? `${TIER_LABELS[sealStatus.tier]} · 已封 ${sealStatus.sealedCans}`
      : '当前能量';

    document.getElementById('jar-level-tag').textContent = isOverdraft
      ? '请尽快充能还债'
      : sealStatus.canSealNow
      ? '已蓄满 300 · 可封罐'
      : `本罐进度 · ${sealStatus.pct}%`;

    const sealBtn = document.getElementById('btn-seal-can');
    if (sealBtn) {
      sealBtn.classList.toggle('is-hidden', !sealStatus.canSealNow);
    }

    if (jarView) {
      jarView.setState({ points, isOverdraft, theme: store.currentTheme, sealStatus });
    }

    renderHomeBentoAndShelves();
    renderTaskPage();
    renderRewardPage();
    renderFlowPage();
    updateDockActionIcon();
  }

  /** 首页非对称 Bento + 横向滑架（支持点击 + 拖拽投喂进罐头） */
  function renderHomeBentoAndShelves() {
    const bentoEl = document.getElementById('home-bento-grid');
    const shelfEl = document.getElementById('home-quick-tasks');
    const moreBlock = document.getElementById('home-more-tasks-block');

    const todayCounts = getTodayTaskCounts().counts;
    const quickTasks = store.taskList.filter((t) => t['is-quick']);
    const pool = quickTasks.length > 0 ? quickTasks : store.taskList;
    const heroTask = pool[0] || null;
    const secondTask = pool[1] || null;
    const restTasks = pool.slice(2, 8);

    const heroHtml = heroTask
      ? (() => {
          const effStreak = TimeFormatter.getEffectiveStreak(heroTask['streak-days'], heroTask['last-record-time']);
          const nextStreak = TimeFormatter.computeNextStreak(heroTask['streak-days'], heroTask['last-record-time']);
          const previewScore = DynamicPricing.calculateStreakBonus(heroTask['base-score'], nextStreak);
          const hasBonus = previewScore > heroTask['base-score'];
          const qtyText =
            heroTask['total-quantity'] > 0
              ? `已累计 ${heroTask['total-quantity'].toLocaleString()} ${escapeHtml(heroTask.unit || '次')}`
              : '点一下立刻搞定';
          return `
            <div class="bento-tile bento-hero-task" id="bento-hero-task" role="button" tabindex="0" data-hero-task-id="${escapeHtml(heroTask['task-id'])}">
              <div class="bento-hero-top">
                <div class="charge-ring-wrap">
                  <svg class="charge-ring-svg" viewBox="0 0 50 50" aria-hidden="true">
                    <circle class="charge-ring-bg" cx="25" cy="25" r="21"></circle>
                    <circle class="charge-ring-progress" cx="25" cy="25" r="21"></circle>
                  </svg>
                  <div class="squircle-icon" style="width:36px;height:36px;border-radius:50%;">
                    ${IconKit.renderIcon(heroTask.icon, { size: 19, colored: true })}
                  </div>
                </div>
                <span class="bento-badge-tag">${todayCounts[heroTask['task-id']] ? `今日 ×${todayCounts[heroTask['task-id']]}` : hasBonus ? '连胜 +10%' : '一键打卡'}</span>
              </div>
              <div class="bento-hero-body">
                <div class="bento-hero-title">${escapeHtml(heroTask.title)}</div>
                <div class="bento-hero-hint">
                  ${IconKit.renderIcon(effStreak > 0 ? 'flame' : 'bolt', { size: 12, colored: true })}
                  <span>${qtyText}</span>
                </div>
              </div>
              <div class="bento-hero-footer">
                <span class="bento-hero-score">+${previewScore}</span>
                <span class="bento-hold-cue">点按 / 长按蓄力</span>
              </div>
            </div>
          `;
        })()
      : `
        <button class="bento-tile bento-hero-task" type="button" id="bento-empty-add">
          <div class="squircle-icon">${IconKit.renderIcon('bolt', { size: 20, colored: true })}</div>
          <div class="bento-hero-body">
            <div class="bento-hero-title">添加你最常做的一键任务</div>
          </div>
          <span class="bento-hold-cue">轻触创建 ›</span>
        </button>
      `;

    const featuredMs = getFeaturedMilestone();
    const milestoneTileHtml = featuredMs
      ? (() => {
          const pct = Math.min(100, Math.round((featuredMs['current-value'] / featuredMs['target-value']) * 100));
          const circ = 2 * Math.PI * 19;
          const dashOffset = circ * (1 - pct / 100);
          return `
            <div class="bento-tile bento-milestone-card" role="button" tabindex="0" data-action="open-milestones">
              <div class="bento-ms-info">
                <span class="bento-ms-kicker">里程碑</span>
                <div class="bento-ms-title">${escapeHtml(featuredMs.title)}</div>
                <div class="bento-ms-nums">${featuredMs['current-value'].toLocaleString()} / ${featuredMs['target-value'].toLocaleString()} ${escapeHtml(featuredMs.unit || '')}</div>
              </div>
              <div class="ms-ring-box">
                <svg class="ms-ring-svg" viewBox="0 0 48 48" aria-hidden="true">
                  <circle class="ms-ring-track" cx="24" cy="24" r="19"></circle>
                  <circle class="ms-ring-fill" cx="24" cy="24" r="19" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"></circle>
                </svg>
                <span class="ms-ring-pct">${pct}%</span>
              </div>
            </div>
          `;
        })()
      : `
        <div class="bento-tile bento-milestone-card" role="button" tabindex="0" data-action="open-milestones">
          <div class="bento-ms-info">
            <span class="bento-ms-kicker">里程碑</span>
            <div class="bento-ms-title">设定你的累计目标</div>
            <div class="bento-ms-nums">如累计俯卧撑 1000 个</div>
          </div>
          <div class="squircle-icon">${IconKit.renderIcon('trophy', { size: 19, colored: true })}</div>
        </div>
      `;

    const secondHtml = secondTask
      ? (() => {
          const nextStreak = TimeFormatter.computeNextStreak(secondTask['streak-days'], secondTask['last-record-time']);
          const score = DynamicPricing.calculateStreakBonus(secondTask['base-score'], nextStreak);
          return `
            <button class="bento-tile bento-quick-secondary" type="button" data-action="commit-task" data-draggable-task="true" data-id="${escapeHtml(secondTask['task-id'])}">
              <div class="shelf-card-top">
                <div class="squircle-icon" style="width:32px;height:32px;border-radius:10px;">
                  ${IconKit.renderIcon(secondTask.icon, { size: 17, colored: true })}
                </div>
                <span class="quick-score-pill">+${score}</span>
              </div>
              <div class="quick-title">${escapeHtml(secondTask.title)}</div>
            </button>
          `;
        })()
      : `
        <button class="bento-tile bento-quick-secondary" type="button" data-action="open-add-task">
          <div class="squircle-icon" style="width:32px;height:32px;border-radius:10px;">
            ${IconKit.renderIcon('bolt', { size: 17, colored: true })}
          </div>
          <div class="quick-title">+ 添加一键任务</div>
        </button>
      `;

    bentoEl.innerHTML = heroHtml + milestoneTileHtml + secondHtml;
    bindHeroChargeGesture();

    if (restTasks.length === 0) {
      moreBlock.style.display = 'none';
    } else {
      moreBlock.style.display = '';
      shelfEl.innerHTML = restTasks
        .map((t) => {
          const nextStreak = TimeFormatter.computeNextStreak(t['streak-days'], t['last-record-time']);
          const previewScore = DynamicPricing.calculateStreakBonus(t['base-score'], nextStreak);
          const hasBonus = previewScore > t['base-score'];
          return `
            <button class="shelf-card" type="button" data-action="commit-task" data-draggable-task="true" data-id="${escapeHtml(t['task-id'])}">
              <div class="shelf-card-top">
                <div class="squircle-icon">${IconKit.renderIcon(t.icon, { size: 19, colored: true })}</div>
                <span class="quick-score-pill">+${previewScore}${hasBonus ? IconKit.renderIcon('flame', { size: 11 }) : ''}</span>
              </div>
              <div class="quick-title">${escapeHtml(t.title)}</div>
              <div class="quick-meta">
                <span>${t['total-quantity'] > 0 ? `累计 ${t['total-quantity']} ${escapeHtml(t.unit || '次')}` : '点按 / 拖入罐头'}</span>
              </div>
            </button>
          `;
        })
        .join('');
    }

    renderHomeQuickRewards();
  }

  /** 长按蓄力高频震颤 + 音效连续滑升 + 40ms Hit-Stop 顿帧 + 视口微震暴击 */
  function bindHeroChargeGesture() {
    const heroEl = document.getElementById('bento-hero-task');
    if (!heroEl) {
      const emptyBtn = document.getElementById('bento-empty-add');
      if (emptyBtn) emptyBtn.addEventListener('click', () => openTaskEditorSheet(null));
      return;
    }

    const taskId = heroEl.dataset.heroTaskId;
    let holdTimer = null;
    let tickInterval = null;
    let charged = false;
    let startX = 0;
    let startY = 0;
    let activePointer = false;

    const cancelHold = () => {
      clearTimeout(holdTimer);
      clearInterval(tickInterval);
      holdTimer = null;
      tickInterval = null;
      heroEl.classList.remove('is-charging');
      activePointer = false;
    };

    heroEl.addEventListener('pointerdown', (e) => {
      activePointer = true;
      charged = false;
      startX = e.clientX;
      startY = e.clientY;
      heroEl.classList.add('is-charging');
      soundEngine.haptic();
      if (jarView) jarView.pulse(3.5, { popLid: false });

      let step = 0;
      tickInterval = setInterval(() => {
        step += 1;
        soundEngine.playChargeTick(store.currentTheme, step / 4);
        soundEngine.haptic();
        if (jarView) jarView.pulse(2.2 + step * 0.8, { popLid: false });
      }, 110);

      holdTimer = setTimeout(() => {
        charged = true;
        cancelHold();
        // 40ms Hit-Stop 顿帧暴击演出
        soundEngine.playCritImpact(store.currentTheme);
        setTimeout(() => {
          triggerScreenShake(false);
          handleCommitTask(taskId, { target: heroEl }, true);
        }, 40);
      }, 450);
    });

    heroEl.addEventListener('pointermove', (e) => {
      if (!activePointer) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 14) {
        cancelHold();
      }
    });

    heroEl.addEventListener('pointerup', () => {
      if (!activePointer) return;
      const wasCharged = charged;
      cancelHold();
      if (!wasCharged) {
        handleCommitTask(taskId, { target: heroEl }, false);
      }
    });

    heroEl.addEventListener('pointercancel', cancelHold);
  }

  /** 首页快捷任务芯片：全局事件委托，长按 220ms 后可拖起直接“投喂”进能量罐头（零监听器泄漏） */
  function setupDragToJarDelegation() {
    const homeEl = document.getElementById('page-home');
    const jarEl = document.getElementById('jar-visual-wrap');
    if (!homeEl || !jarEl) return;

    let holdTimer = null;
    let dragging = false;
    let activeCard = null;
    let activeTaskId = null;
    let ghost = null;
    let startX = 0;
    let startY = 0;
    let overJar = false;

    const cleanup = () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      if (ghost) {
        ghost.remove();
        ghost = null;
      }
      if (jarView) jarView.setMagnetHover(false);
      overJar = false;
      dragging = false;
      activeCard = null;
      activeTaskId = null;
    };

    homeEl.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('[data-draggable-task="true"]');
      if (!card) return;
      const taskId = card.dataset.id;
      const task = store.taskList.find((t) => t['task-id'] === taskId);
      if (!task) return;

      activeCard = card;
      activeTaskId = taskId;
      startX = e.clientX;
      startY = e.clientY;

      holdTimer = setTimeout(() => {
        dragging = true;
        soundEngine.hapticPattern('double');
        ghost = document.createElement('div');
        ghost.className = 'drag-ghost-pill';
        ghost.innerHTML = `${IconKit.renderIcon(task.icon, { size: 17, colored: true })}<span>${escapeHtml(task.title)}</span>`;
        ghost.style.left = `${startX}px`;
        ghost.style.top = `${startY}px`;
        document.body.appendChild(ghost);
        if (activeCard) activeCard.dataset.suppressClick = '1';
      }, 230);
    });

    window.addEventListener('pointermove', (e) => {
      if (holdTimer && !dragging) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        return;
      }
      if (!dragging || !ghost) return;
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;

      const jr = jarEl.getBoundingClientRect();
      const hit =
        e.clientX >= jr.left - 24 &&
        e.clientX <= jr.right + 24 &&
        e.clientY >= jr.top - 24 &&
        e.clientY <= jr.bottom + 24;

      if (hit !== overJar) {
        overJar = hit;
        ghost.classList.toggle('is-over-jar', hit);
        if (jarView) jarView.setMagnetHover(hit);
        if (hit) soundEngine.haptic();
      }
    });

    const finish = (e) => {
      if (!dragging) {
        clearTimeout(holdTimer);
        holdTimer = null;
        return;
      }
      const droppedOnJar = overJar;
      const taskId = activeTaskId;
      const cardRef = activeCard;
      const dropX = e.clientX;
      const dropY = e.clientY;
      cleanup();
      if (cardRef) {
        setTimeout(() => {
          delete cardRef.dataset.suppressClick;
        }, 80);
      }
      if (droppedOnJar && taskId) {
        handleCommitTask(taskId, { target: jarEl, clientX: dropX, clientY: dropY }, true);
      }
    };

    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cleanup);
  }

  function renderHomeQuickRewards() {
    const container = document.getElementById('home-quick-rewards');
    const points = store.userAssets['total-points'];
    if (store.rewardList.length === 0) {
      container.innerHTML = `<div class="empty-state" style="width:100%;padding:20px;"><div class="empty-state-desc">还没有心愿奖励，去「心愿」页添加吧</div></div>`;
      return;
    }

    container.innerHTML = store.rewardList
      .slice(0, 6)
      .map((r) => {
        const info = DynamicPricing.getInflationInfo(r['base-cost'], r['redeem-count'], r['last-redeem-time']);
        const affordable = points >= info.cost;
        return `
          <button class="shelf-card ${affordable ? '' : 'is-unaffordable'}" type="button" data-action="redeem-reward" data-id="${escapeHtml(r['reward-id'])}">
            <div class="squircle-icon">${IconKit.renderIcon(r.icon, { size: 19, colored: true })}</div>
            <div class="quick-title">${escapeHtml(r.title)}</div>
            <div class="mini-reward-cost ${affordable ? 'is-affordable' : ''}">
              <span>-${info.cost}</span>
              ${info.isInflated ? IconKit.renderIcon('trend-up', { size: 12 }) : ''}
              ${affordable ? '' : '<span>· 可透支</span>'}
            </div>
          </button>
        `;
      })
      .join('');
  }

  function renderTaskPage() {
    const container = document.getElementById('task-list-container');
    if (store.taskList.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${IconKit.renderIcon('sprout', { size: 24, colored: true })}</div><div class="empty-state-title">任务清单空空如也</div><div class="empty-state-desc">点击右上角「+ 新任务」或右下角悬浮按钮创建习惯</div></div>`;
      return;
    }

    const todayTaskMap = getTodayTaskCounts().counts;
    container.innerHTML = store.taskList
      .map((t) => {
        const effStreak = TimeFormatter.getEffectiveStreak(t['streak-days'], t['last-record-time']);
        const nextStreak = TimeFormatter.computeNextStreak(t['streak-days'], t['last-record-time']);
        const score = DynamicPricing.calculateStreakBonus(t['base-score'], nextStreak);
        const hasBonus = score > t['base-score'];
        const totalQty = Number(t['total-quantity']) || 0;

        return `
          <div class="swipe-row" data-swipe-type="task" data-id="${escapeHtml(t['task-id'])}">
            <div class="swipe-bg">
              <span class="swipe-bg-side">${IconKit.renderIcon('bolt', { size: 16 })}<span>松手充能 +${score}</span></span>
              <span class="swipe-bg-side"><span>${t['is-quick'] ? '取消首页固定' : '固定到首页'}</span>${IconKit.renderIcon('star', { size: 15 })}</span>
            </div>
            <div class="task-card" data-action="edit-task" data-id="${escapeHtml(t['task-id'])}">
              <div class="squircle-icon is-lg">${IconKit.renderIcon(t.icon, { size: 22, colored: true })}</div>
              <div class="item-content">
                <div class="item-title-row">
                  <span class="item-title">${escapeHtml(t.title)}</span>
                  ${t['is-quick'] ? '<span class="quick-pin-tag">首页</span>' : ''}
                </div>
                <div class="item-tags">
                  ${todayTaskMap[t['task-id']] ? `<span class="tag-chip is-today-done">今日 ✓×${todayTaskMap[t['task-id']]}</span>` : ''}
                  <span class="tag-chip ${effStreak >= 3 ? 'is-streak' : ''}">
                    ${effStreak > 0 ? `${IconKit.renderIcon('flame', { size: 11 })}连胜 ${effStreak} 天` : '未开始连胜'}
                  </span>
                  ${hasBonus ? `<span class="tag-chip is-streak">${IconKit.renderIcon('bolt', { size: 11 })}+10% 加成</span>` : ''}
                  ${totalQty > 0 ? `<span class="tag-chip">累计 ${totalQty.toLocaleString()} ${escapeHtml(t.unit || '次')}</span>` : ''}
                </div>
              </div>
              <div class="item-actions">
                <button class="action-cta-btn" type="button" data-action="commit-task" data-id="${escapeHtml(t['task-id'])}">+${score}</button>
                <button class="item-edit-trigger" type="button" data-action="edit-task" data-id="${escapeHtml(t['task-id'])}">编辑</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    bindCardSwipeGestures(container);
  }

  function renderRewardPage() {
    const points = store.userAssets['total-points'];
    document.getElementById('rewards-current-points').textContent = String(points);

    const container = document.getElementById('reward-list-container');
    if (store.rewardList.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${IconKit.renderIcon('gift', { size: 24, colored: true })}</div><div class="empty-state-title">心愿商店还没有商品</div><div class="empty-state-desc">点击「+ 新心愿」设置你想犒劳自己的奖励</div></div>`;
      return;
    }

    container.innerHTML = store.rewardList
      .map((r) => {
        const info = DynamicPricing.getInflationInfo(r['base-cost'], r['redeem-count'], r['last-redeem-time']);
        const affordable = points >= info.cost;

        return `
          <div class="swipe-row is-reward-swipe" data-swipe-type="reward" data-id="${escapeHtml(r['reward-id'])}">
            <div class="swipe-bg">
              <span class="swipe-bg-side">${IconKit.renderIcon('gift', { size: 16 })}<span>松手兑换 -${info.cost}</span></span>
              <span class="swipe-bg-side"><span>编辑心愿</span>${IconKit.renderIcon('settings', { size: 15 })}</span>
            </div>
            <div class="reward-card ${affordable ? '' : 'is-unaffordable'}" data-action="edit-reward" data-id="${escapeHtml(r['reward-id'])}">
              <div class="squircle-icon is-lg">${IconKit.renderIcon(r.icon, { size: 22, colored: true })}</div>
              <div class="item-content">
                <div class="item-title-row">
                  <span class="item-title">${escapeHtml(r.title)}</span>
                </div>
                <div class="item-tags">
                  ${
                    info.isInflated
                      ? `<span class="tag-chip is-inflation">${IconKit.renderIcon('trend-up', { size: 11 })}通胀 +${info.ratePercent}% · ${info.remainingDays}天后回落</span>`
                      : `<span class="tag-chip">原价 ${info.baseCost} 能量</span>`
                  }
                  ${!affordable ? '<span class="tag-chip is-overdraft-hint">积分不足 · 可透支</span>' : ''}
                </div>
              </div>
              <div class="item-actions">
                <button class="action-cta-btn ${affordable ? '' : 'is-overdraft-btn'}" type="button" data-action="redeem-reward" data-id="${escapeHtml(r['reward-id'])}">-${info.cost}</button>
                <button class="item-edit-trigger" type="button" data-action="edit-reward" data-id="${escapeHtml(r['reward-id'])}">编辑</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    bindCardSwipeGestures(container);
  }

  /** iOS 列表卡片原生左右滑动手势（右滑充能/兑换，左滑置顶/编辑） */
  function bindCardSwipeGestures(container) {
    container.querySelectorAll('.swipe-row').forEach((row) => {
      const card = row.querySelector('.task-card, .reward-card');
      if (!card) return;
      const type = row.dataset.swipeType;
      const id = row.dataset.id;

      let startX = 0;
      let startY = 0;
      let dx = 0;
      let tracking = false;
      let lockedHorizontal = false;
      let thresholdCrossed = false;

      row.addEventListener(
        'touchstart',
        (e) => {
          if (e.target.closest('button')) return;
          const t = e.touches[0];
          startX = t.clientX;
          startY = t.clientY;
          dx = 0;
          tracking = true;
          lockedHorizontal = false;
          thresholdCrossed = false;
        },
        { passive: true }
      );

      row.addEventListener(
        'touchmove',
        (e) => {
          if (!tracking) return;
          const t = e.touches[0];
          const moveX = t.clientX - startX;
          const moveY = t.clientY - startY;

          if (!lockedHorizontal) {
            if (Math.abs(moveY) > 12 && Math.abs(moveY) > Math.abs(moveX)) {
              tracking = false;
              return;
            }
            if (Math.abs(moveX) > 12 && Math.abs(moveX) > Math.abs(moveY) * 1.25) {
              lockedHorizontal = true;
              row.classList.add('is-dragging');
            } else {
              return;
            }
          }

          e.stopPropagation();
          dx = Math.max(-116, Math.min(116, moveX * 0.85));
          card.style.transform = `translateX(${dx}px)`;
          row.classList.toggle('is-swiping-right', dx > 10);
          row.classList.toggle('is-swiping-left', dx < -10);

          const crossed = Math.abs(dx) >= 68;
          if (crossed && !thresholdCrossed) {
            thresholdCrossed = true;
            soundEngine.haptic();
          } else if (!crossed) {
            thresholdCrossed = false;
          }
        },
        { passive: true }
      );

      const finish = () => {
        if (!tracking && !lockedHorizontal) return;
        const finalDx = dx;
        tracking = false;
        lockedHorizontal = false;
        row.classList.remove('is-dragging', 'is-swiping-right', 'is-swiping-left');
        card.style.transform = '';

        if (finalDx >= 68) {
          if (type === 'task') {
            handleCommitTask(id, { target: card }, false);
          } else {
            handleRedeemReward(id, false, { target: card });
          }
        } else if (finalDx <= -68) {
          soundEngine.playTap(store.currentTheme);
          if (type === 'task') {
            const updated = store.toggleTaskQuick(id);
            if (updated) {
              showToast(updated['is-quick'] ? '已固定到首页一键充能' : '已从首页取消固定', { icon: 'star' });
            }
          } else {
            openRewardEditorSheet(id);
          }
        }
      };

      row.addEventListener('touchend', finish);
      row.addEventListener('touchcancel', finish);
    });
  }

  function renderFlowPage() {
    const flow = store.transactionFlow || [];
    let todayNet = 0;
    let totalSpent = 0;

    flow.forEach((item) => {
      if (TimeFormatter.isToday(item.timestamp)) {
        todayNet += Number(item.amount) || 0;
      }
      if (item.type === 'spend') {
        totalSpent += Math.abs(Number(item.amount) || 0);
      }
    });

    const todayEl = document.getElementById('stat-today-net');
    todayEl.textContent = todayNet > 0 ? `+${todayNet}` : String(todayNet);
    todayEl.className = 'summary-value ' + (todayNet > 0 ? 'is-earn' : todayNet < 0 ? 'is-spend' : '');
    document.getElementById('stat-total-earned').textContent = `+${store.userAssets['history-earned']}`;
    document.getElementById('stat-total-spent').textContent = `-${totalSpent}`;

    const trendEl = document.getElementById('flow-trend-bars');
    if (trendEl) {
      const days7 = computeLast7Days();
      const maxVal = Math.max(20, ...days7.map((d) => Math.max(d.earn, d.spend)));
      trendEl.innerHTML = days7
        .map((d) => {
          const earnH = d.earn > 0 ? Math.max(6, Math.round((d.earn / maxVal) * 50)) : 3;
          const spendH = d.spend > 0 ? Math.max(6, Math.round((d.spend / maxVal) * 50)) : 3;
          return `
            <div class="trend-col ${d.isToday ? 'is-today-col' : ''}">
              <span class="trend-val">${d.earn > 0 ? `+${d.earn}` : ''}</span>
              <div class="trend-pair">
                <div class="trend-bar is-earn" style="height:${earnH}px" title="赚取 +${d.earn}"></div>
                <div class="trend-bar is-spend" style="height:${spendH}px" title="消耗 -${d.spend}"></div>
              </div>
              <span class="trend-day ${d.isToday ? 'is-today' : ''}">${d.label}</span>
            </div>
          `;
        })
        .join('');
    }

    const filtered = flow.filter((f) => flowFilter === 'all' || f.type === flowFilter);
    const container = document.getElementById('flow-list-container');

    if (filtered.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${IconKit.renderIcon('ledger', { size: 24, colored: true })}</div><div class="empty-state-title">暂无流水记录</div><div class="empty-state-desc">完成一次打卡或心愿兑换后，账单会实时记录在这里</div></div>`;
      return;
    }

    const visibleSlice = filtered.slice(0, flowVisibleCount);
    const groups = new Map();
    visibleSlice.forEach((item) => {
      const label = TimeFormatter.formatDateGroup(item.timestamp);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    });

    let html = '';
    groups.forEach((items, dateLabel) => {
      html += `<div class="flow-date-group"><div class="flow-date-label">${escapeHtml(dateLabel)}</div><div class="flow-group-list">`;
      html += items
        .map((item) => {
          const isEarn = item.type === 'earn';
          const amtText = isEarn ? `+${Math.abs(item.amount)}` : `-${Math.abs(item.amount)}`;
          const fid = escapeHtml(item['flow-id']);
          return `
            <div class="swipe-row is-flow-swipe" data-flow-id="${fid}">
              <div class="swipe-bg">
                <span class="swipe-bg-side"><span>松手删除</span>${IconKit.renderIcon('alert', { size: 15 })}</span>
              </div>
              <div class="flow-item">
                <div class="flow-item-left">
                  <div class="flow-dot ${isEarn ? 'is-earn' : 'is-spend'}">${IconKit.renderIcon(isEarn ? 'bolt' : 'gift', { size: 17 })}</div>
                  <div class="flow-info">
                    <div class="flow-title">${escapeHtml(item.title)}</div>
                    <div class="flow-time">${TimeFormatter.formatClock(item.timestamp)} · 左滑可删除</div>
                  </div>
                </div>
                <div class="flow-amount ${isEarn ? 'is-earn' : 'is-spend'}">${amtText}</div>
              </div>
            </div>
          `;
        })
        .join('');
      html += '</div></div>';
    });

    if (filtered.length > flowVisibleCount) {
      const remaining = filtered.length - flowVisibleCount;
      html += `<button class="load-more-btn" type="button" data-action="load-more-flow">加载更多记录（剩余 ${remaining} 条）</button>`;
    }

    container.innerHTML = html;
    bindFlowSwipeDelete(container);
  }

  /** 账单流水左滑删除确认（删除后自动回退能量，5秒内仍可撤销） */
  function openDeleteFlowConfirmSheet(flowId) {
    const item = (store.transactionFlow || []).find((f) => f['flow-id'] === flowId);
    if (!item) return;
    soundEngine.playTap(store.currentTheme);
    const isEarn = item.type === 'earn';
    const absAmt = Math.abs(Number(item.amount) || 0);
    const rollbackNote = isEarn ? `将从当前能量中扣回 <b>-${absAmt}</b> 点` : `将把已消耗的 <b>+${absAmt}</b> 点能量退回罐头`;

    const html = `
      <div class="overdraft-confirm-box">
        <strong>确认删除这条流水记录？</strong>
        <div>「${escapeHtml(item.title)}」（${TimeFormatter.formatClock(item.timestamp)}）。删除后${rollbackNote}（删除后 5 秒内仍可撤销）。</div>
      </div>
      <div class="sheet-btn-row">
        <button class="sheet-btn is-ghost" type="button" id="btn-cancel-del-flow">取消</button>
        <button class="sheet-btn is-danger" type="button" id="btn-confirm-del-flow">确认删除并回退</button>
      </div>
    `;
    openSheet('删除流水记录', html, (body) => {
      body.querySelector('#btn-cancel-del-flow').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        closeSheet();
      });
      body.querySelector('#btn-confirm-del-flow').addEventListener('click', () => {
        const res = store.deleteFlowItem(flowId);
        closeSheet();
        if (res.success) {
          soundEngine.playTap(store.currentTheme);
          if (jarView) jarView.pulse(8, { popLid: false });
          showToast(`已删除记录并回退 ${isEarn ? '-' : '+'}${res.absAmt} 能量`, {
            icon: 'check-circle',
            allowUndo: true,
            duration: 5000
          });
        }
      });
    });
  }

  function bindFlowSwipeDelete(container) {
    container.querySelectorAll('.swipe-row.is-flow-swipe').forEach((row) => {
      const card = row.querySelector('.flow-item');
      if (!card) return;
      const flowId = row.dataset.flowId;
      let startX = 0;
      let startY = 0;
      let dx = 0;
      let tracking = false;
      let locked = false;
      let crossed = false;

      const onStart = (x, y) => {
        startX = x;
        startY = y;
        dx = 0;
        tracking = true;
        locked = false;
        crossed = false;
      };

      const onMove = (x, y, stopProp) => {
        if (!tracking) return;
        const mx = x - startX;
        const my = y - startY;
        if (!locked) {
          if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) {
            tracking = false;
            return;
          }
          if (mx < -12 && Math.abs(mx) > Math.abs(my) * 1.25) {
            locked = true;
            row.classList.add('is-dragging');
          } else {
            return;
          }
        }
        if (stopProp) stopProp();
        dx = Math.max(-116, Math.min(0, mx * 0.85));
        card.style.transform = `translateX(${dx}px)`;
        row.classList.toggle('is-swiping-left', dx < -10);
        const hit = dx <= -64;
        if (hit && !crossed) {
          crossed = true;
          soundEngine.haptic();
        } else if (!hit) {
          crossed = false;
        }
      };

      const onEnd = () => {
        if (!tracking && !locked) return;
        const finalDx = dx;
        tracking = false;
        locked = false;
        row.classList.remove('is-dragging', 'is-swiping-left');
        card.style.transform = '';
        if (finalDx <= -64) {
          openDeleteFlowConfirmSheet(flowId);
        }
      };

      row.addEventListener('touchstart', (e) => onStart(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
      row.addEventListener('touchmove', (e) => onMove(e.touches[0].clientX, e.touches[0].clientY, () => e.stopPropagation()), { passive: true });
      row.addEventListener('touchend', onEnd);
      row.addEventListener('touchcancel', onEnd);
    });
  }

  /** 开启自定义数量 X 的任务：点击弹出极速数字录入抽屉（带 4 个快捷胶囊 + 实时能量预览） */
  function openQuickQtySheet(task, triggerEvent) {
    soundEngine.playTap(store.currentTheme);
    const unit = task.unit || '次';
    const defaultStep = Math.max(0.1, Number(task['step-amount']) || 1);
    const baseScore = Number(task['base-score']) || 10;
    const nextStreak = TimeFormatter.computeNextStreak(task['streak-days'], task['last-record-time']);

    const presets =
      unit.includes('公里') || unit.toLowerCase() === 'km'
        ? [5, 10, 15, 20]
        : defaultStep >= 10
        ? [defaultStep, defaultStep * 1.5, defaultStep * 2, defaultStep * 3]
        : [defaultStep, defaultStep * 2, defaultStep * 5, defaultStep * 10];

    const calcPreview = (q) => {
      const qty = Math.max(0.1, Number(q) || 0);
      const scaled = Math.max(1, Math.round((qty / defaultStep) * baseScore));
      return DynamicPricing.calculateStreakBonus(scaled, nextStreak);
    };

    const initialQty = presets[0];
    const html = `
      <div class="qty-preset-grid">
        ${presets
          .map(
            (v, idx) =>
              `<button type="button" class="qty-preset-pill ${idx === 0 ? 'is-selected' : ''}" data-qty-val="${v}">${v} ${escapeHtml(unit)}</button>`
          )
          .join('')}
      </div>
      <div class="form-group">
        <label class="form-label" for="input-quick-qty">自定义本次数量（${escapeHtml(unit)}）</label>
        <input class="form-input qty-big-input" id="input-quick-qty" type="number" step="0.5" min="0.1" inputmode="decimal" value="${initialQty}" />
      </div>
      <div class="qty-preview-bar">
        <span>换算标准：每 ${defaultStep} ${escapeHtml(unit)} = +${baseScore} 能量${nextStreak >= 3 ? '（含连胜 +10%）' : ''}</span>
        <strong id="qty-energy-preview">+${calcPreview(initialQty)}</strong>
      </div>
      <div class="sheet-btn-row">
        <button class="sheet-btn is-primary" type="button" id="btn-confirm-quick-qty">确认充能</button>
      </div>
    `;

    openSheet(`${task.title} · 录入数量`, html, (body) => {
      const input = body.querySelector('#input-quick-qty');
      const previewEl = body.querySelector('#qty-energy-preview');
      const refreshPreview = () => {
        const val = Number(input.value);
        previewEl.textContent = val > 0 ? `+${calcPreview(val)}` : '+0';
      };

      body.querySelectorAll('.qty-preset-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playTap(store.currentTheme);
          input.value = btn.dataset.qtyVal;
          body.querySelectorAll('.qty-preset-pill').forEach((b) => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
          refreshPreview();
        });
      });

      input.addEventListener('input', () => {
        body.querySelectorAll('.qty-preset-pill').forEach((b) => b.classList.remove('is-selected'));
        refreshPreview();
      });

      body.querySelector('#btn-confirm-quick-qty').addEventListener('click', () => {
        const val = Number(input.value);
        if (!val || val <= 0) {
          showToast('请输入大于 0 的数量', { icon: 'alert' });
          return;
        }
        closeSheet();
        handleCommitTask(task['task-id'], triggerEvent, false, val);
      });
    });
  }

  function handleCommitTask(taskId, triggerEvent, isChargedHold, customQty) {
    const targetTask = store.taskList.find((t) => t['task-id'] === taskId);
    if (!targetTask) return;
    if (targetTask['allow-custom-qty'] && !isChargedHold && (customQty === undefined || customQty === null)) {
      openQuickQtySheet(targetTask, triggerEvent);
      return;
    }
    const res = store.commitTask(taskId, customQty);
    if (!res.success) return;

    const combo = bumpCombo();
    const dyeColor = getTaskDyeColor(res.task.icon);

    if (!isChargedHold) {
      soundEngine.playEarn(store.currentTheme, res.hasBonus || combo >= 3, combo);
    }

    if (jarView) {
      jarView.pulse(isChargedHold || combo >= 3 ? 17 : 11, {
        popLid: true,
        shockwave: isChargedHold || combo >= 3,
        dyeColor
      });
    }

    const shellEl = document.getElementById('app-shell');
    if (shellEl) {
      shellEl.classList.remove('is-pulse-flash');
      void shellEl.offsetWidth;
      shellEl.classList.add('is-pulse-flash');
      setTimeout(() => shellEl.classList.remove('is-pulse-flash'), 480);
    }

    const rect = triggerEvent && triggerEvent.target && triggerEvent.target.getBoundingClientRect ? triggerEvent.target.getBoundingClientRect() : null;
    const fxX =
      typeof triggerEvent?.clientX === 'number' && triggerEvent.clientX > 0
        ? triggerEvent.clientX
        : rect
        ? rect.left + rect.width / 2
        : window.innerWidth / 2;
    const fxY =
      typeof triggerEvent?.clientY === 'number' && triggerEvent.clientY > 0
        ? triggerEvent.clientY
        : rect
        ? rect.top + rect.height / 2
        : window.innerHeight / 2;
    const fxPalette =
      store.currentTheme === 'theme-cyber'
        ? [dyeColor, '#00F5D4', '#9B5DE5', '#38BDF8']
        : store.currentTheme === 'theme-notion'
        ? [dyeColor, '#C84B31', '#2D6A4F', '#D97706']
        : [dyeColor, '#FF6B35', '#00B8C9', '#10B981', '#F59E0B'];

    particleFx.burst(fxX, fxY, fxPalette, isChargedHold ? 32 : Math.min(30, 14 + combo * 3));
    launchEnergyOrbs(triggerEvent, isChargedHold ? 8 : Math.min(7, 3 + combo), dyeColor);
    spawnFloatingDelta(triggerEvent, `+${res.finalScore}`, false);
    pulseCardFeedback(triggerEvent);

    const qtyNote = res.stepAmount > 1 ? ` · 累计 ${res.totalQuantity.toLocaleString()}${res.unit}` : '';
    if (res.debtCleared) {
      enqueueCelebration({
        kicker: 'DEBT CLEARED',
        title: '债务已清零，满血复活！',
        subtitle: '你靠实打实的行动把透支的能量全部赚了回来',
        icon: 'shield-check',
        medalBg: 'linear-gradient(145deg, #10B981 0%, #0EA5E9 100%)',
        ctaText: '继续保持状态'
      });
    } else {
      const prefix = isChargedHold ? '超能蓄力！' : combo >= 2 ? `连击 ×${combo}！` : res.hasBonus ? '连胜加成！' : '';
      showToast(`${prefix}+${res.finalScore} 能量${qtyNote}`, {
        icon: res.hasBonus || combo >= 2 ? 'flame' : 'bolt',
        allowUndo: true
      });
    }

    celebrateMilestones(res.completedMilestones);
    celebrateBadges(res.newBadges);
  }

  function handleRedeemReward(rewardId, forceOverdraft, triggerEvent) {
    const res = store.redeemReward(rewardId, Boolean(forceOverdraft));

    if (!res.success && res.needsOverdraftConfirm) {
      soundEngine.playTap(store.currentTheme);
      openOverdraftConfirmSheet(res, triggerEvent);
      return;
    }

    if (!res.success) {
      showToast(res.msg || '兑换失败', { icon: 'alert' });
      return;
    }

    // 高压液压挤压 + 破口液柱喷射三段式大招！
    soundEngine.playSqueezeEject(store.currentTheme, res.isOverdraft);

    const jarEl = document.getElementById('jar-visual-wrap');
    const jarRect = jarEl && currentTab === 'home' ? jarEl.getBoundingClientRect() : null;
    const originX = jarRect ? jarRect.left + jarRect.width / 2 : window.innerWidth / 2;
    const originY = jarRect ? jarRect.top + jarRect.height * 0.42 : 160;

    const srcRect =
      triggerEvent && triggerEvent.target && triggerEvent.target.getBoundingClientRect
        ? triggerEvent.target.getBoundingClientRect()
        : null;
    const targetX = srcRect ? srcRect.left + srcRect.width / 2 : window.innerWidth / 2;
    const targetY = srcRect ? srcRect.top + srcRect.height / 2 : window.innerHeight * 0.62;

    const jetPalette =
      store.currentTheme === 'theme-cyber'
        ? ['#00F5D4', '#9B5DE5', '#38BDF8', '#FFFFFF']
        : store.currentTheme === 'theme-notion'
        ? ['#E07A5F', '#C84B31', '#F59E0B', '#FFFFFF']
        : ['#FF6B35', '#FF9A62', '#F59E0B', '#FFFFFF'];

    const fireJetBurst = () => {
      triggerScreenShake(res.isOverdraft);
      if (particleFx) {
        particleFx.liquidJet(originX, originY, targetX, targetY, jetPalette, res.isOverdraft);
      }
      launchDrainOrbs(triggerEvent);
    };

    if (jarView && currentTab === 'home') {
      jarView.squeezeEject({ isOverdraft: res.isOverdraft, onBurst: fireJetBurst });
    } else {
      if (jarView) jarView.squeezeEject({ isOverdraft: res.isOverdraft });
      setTimeout(fireJetBurst, 90);
    }

    if (triggerEvent) {
      spawnFloatingDelta(triggerEvent, `-${res.actualCost}`, true);
      pulseCardFeedback(triggerEvent);
    }

    if (res.isOverdraft) {
      showToast(`已透支兑换「${res.reward.title}」，进入负债模式`, {
        icon: 'alert',
        variant: 'danger',
        allowUndo: true,
        duration: 3400
      });
    } else {
      showToast(`高压释放！消耗 ${res.actualCost} 能量兑换「${res.reward.title}」`, { icon: 'gift', allowUndo: true });
    }

    // 等高压液柱喷射大秀完整展示后弹出心愿撕票核销券
    setTimeout(() => {
      showRedeemTicketModal(res.reward, res.actualCost, res.isOverdraft);
    }, 520);

    celebrateBadges(res.newBadges);
  }

  /** 透支确认升级：Apple 关机滑块式「滑动拉闸透支」 */
  function openOverdraftConfirmSheet(info, triggerEvent) {
    const html = `
      <div class="overdraft-confirm-box" id="overdraft-warn-box">
        <strong>能量不足，确定要拉闸透支吗？</strong>
        <div>兑换「${escapeHtml(info.reward.title)}」需要 <b>${info.actualCost}</b> 能量。确认后你的总能量将变为 <b>${info.projectedPoints}</b>，罐头立即切入红警还债模式（透支不设上限）。</div>
      </div>
      <div class="slide-confirm-track is-danger-track" id="overdraft-slide-track">
        <div class="slide-confirm-fill"></div>
        <span class="slide-confirm-label">向右滑动拉闸透支 -${info.actualCost}</span>
        <div class="slide-confirm-thumb">⚡</div>
      </div>
      <div class="sheet-btn-row" style="margin-top:14px;">
        <button class="sheet-btn is-ghost" type="button" id="btn-cancel-overdraft">冷静一下，先去赚分</button>
      </div>
    `;
    openSheet('透支能量确认', html, (body) => {
      body.querySelector('#btn-cancel-overdraft').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        closeSheet();
        switchTab('tasks');
      });

      const warnBox = body.querySelector('#overdraft-warn-box');
      const track = body.querySelector('#overdraft-slide-track');
      bindSlideConfirmTrack(track, {
        soundKind: 'danger',
        onProgress: (p) => {
          if (warnBox) {
            warnBox.style.transform = p > 0.1 ? `scale(${1 + p * 0.025})` : '';
            warnBox.style.boxShadow = p > 0.1 ? `0 0 ${Math.round(p * 26)}px rgba(239, 68, 68, ${(p * 0.45).toFixed(2)})` : '';
          }
        },
        onComplete: () => {
          closeSheet();
          handleRedeemReward(info.reward['reward-id'], true, triggerEvent);
        }
      });
    });
  }

  /** 里程碑 & 成就徽章 & 罐头陈列中心（三分栏切换） */
  function openMilestonesAndBadgesSheet(initialTab) {
    soundEngine.playTap(store.currentTheme);
    let activeTab = initialTab || 'milestones';

    const renderBody = () => {
      const milestones = store.milestoneList || [];
      const badges = Achievements.getBadgeDisplayList(store);
      const sealStatus = store.getSealStatus();
      const msDone = milestones.filter((m) => m['completed-at']).length;
      const bgDone = badges.filter((b) => b.unlocked).length;

      const tabsHtml = `
        <div class="sheet-tabs is-3col">
          <button type="button" class="sheet-tab-btn ${activeTab === 'milestones' ? 'is-active' : ''}" data-sheet-tab="milestones">里程碑 ${msDone}/${milestones.length}</button>
          <button type="button" class="sheet-tab-btn ${activeTab === 'badges' ? 'is-active' : ''}" data-sheet-tab="badges">徽章 ${bgDone}/${badges.length}</button>
          <button type="button" class="sheet-tab-btn ${activeTab === 'cans' ? 'is-active' : ''}" data-sheet-tab="cans">封罐 ${sealStatus.sealedCans}</button>
        </div>
      `;

      let contentHtml = '';
      if (activeTab === 'milestones') {
        const cards = milestones.length
          ? milestones
              .map((m) => {
                const cur = Number(m['current-value']) || 0;
                const tgt = Math.max(1, Number(m['target-value']) || 1);
                const pct = Math.min(100, Math.round((cur / tgt) * 100));
                const done = Boolean(m['completed-at'] || cur >= tgt);
                return `
                  <div class="milestone-card ${done ? 'is-completed' : ''}">
                    <div class="milestone-card-head">
                      <div class="squircle-icon">${IconKit.renderIcon(m.icon || 'trophy', { size: 20, colored: true })}</div>
                      <div class="milestone-card-meta">
                        <div class="milestone-card-title">${escapeHtml(m.title)}</div>
                        <div class="milestone-card-sub">${escapeHtml(m.subtitle || (m['linked-task-id'] ? '已关联任务，打卡自动累加' : '独立累计目标'))}</div>
                      </div>
                      ${
                        done
                          ? '<span class="milestone-done-stamp">已达成</span>'
                          : `<button type="button" class="milestone-step-btn" data-ms-step="${escapeHtml(m['milestone-id'])}">+${m['step-amount'] || 1}${escapeHtml(m.unit || '')}</button>`
                      }
                    </div>
                    <div class="milestone-bar-track">
                      <div class="milestone-bar-fill" style="width:${pct}%"></div>
                    </div>
                    <div class="milestone-card-foot">
                      <span>${cur.toLocaleString()} / ${tgt.toLocaleString()} ${escapeHtml(m.unit || '')} · ${pct}%</span>
                      <button type="button" class="item-edit-trigger" data-ms-edit="${escapeHtml(m['milestone-id'])}">编辑</button>
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<div class="empty-state"><div class="empty-state-title">还没有设定里程碑</div><div class="empty-state-desc">点击下方按钮创建一个累计目标，例如“累计俯卧撑 1000 个”</div></div>`;

        contentHtml = `
          <div class="milestone-wall-list">${cards}</div>
          <div class="sheet-btn-row">
            <button type="button" class="sheet-btn is-primary" id="btn-add-milestone">+ 新建自定义里程碑</button>
          </div>
        `;
      } else if (activeTab === 'badges') {
        contentHtml = `<div class="badge-grid">${badges
          .map(
            (b) => `
            <div class="badge-card ${b.unlocked ? '' : 'is-locked'}">
              <div class="badge-card-top">
                <div class="squircle-icon">${IconKit.renderIcon(b.icon, { size: 20, colored: true })}</div>
                <span class="badge-status">${b.unlocked ? '已解锁' : `${b.current}/${b.target}`}</span>
              </div>
              <div class="badge-name">${escapeHtml(b.name)}</div>
              <div class="badge-desc">${escapeHtml(b.desc)}</div>
              <div class="badge-progress-track">
                <div class="badge-progress-fill" style="width:${b.percent}%"></div>
              </div>
            </div>
          `
          )
          .join('')}</div>`;
      } else {
        const tierLabel = TIER_LABELS[sealStatus.tier] || TIER_LABELS[0];
        const cansHtml = sealStatus.sealedHistory.length
          ? `<div class="sealed-shelf-grid">${sealStatus.sealedHistory
              .map((c) => {
                const tm = THEME_META[c.theme] || THEME_META['theme-clay'];
                return `
                  <div class="sealed-can-tile is-tier-${c.tier || 1}">
                    <img class="sealed-can-thumb" src="${tm.jarImg}" alt="封罐 #${c.index}" />
                    <div class="sealed-can-num">#${c.index} 满格罐</div>
                    <div class="sealed-can-date">${TimeFormatter.formatDateGroup(c.sealedAt)}</div>
                  </div>
                `;
              })
              .join('')}</div>`
          : `<div class="empty-state"><div class="empty-state-icon">${IconKit.renderIcon('can', { size: 24, colored: true })}</div><div class="empty-state-title">陈列架虚位以待</div><div class="empty-state-desc">每累计赚取 300 点能量即可免费封存 1 罐（不扣可用积分），持续进化罐体材质</div></div>`;

        contentHtml = `
          <div class="sealed-shelf-summary">
            <div>
              <strong>当前段位：${tierLabel}</strong>
              <span>本罐蓄能 ${sealStatus.currentCanProgress} / ${sealStatus.capacity} · 满 300 即可封存</span>
            </div>
            ${sealStatus.canSealNow ? '<button type="button" class="milestone-step-btn" id="btn-sheet-seal-now">立即封罐</button>' : ''}
          </div>
          ${cansHtml}
        `;
      }

      openSheet('里程碑 · 徽章 · 罐头陈列', tabsHtml + contentHtml, (body) => {
        body.querySelectorAll('[data-sheet-tab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            soundEngine.playTap(store.currentTheme);
            activeTab = btn.dataset.sheetTab;
            renderBody();
          });
        });

        body.querySelectorAll('[data-ms-step]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.msStep;
            const res = store.incrementMilestone(id);
            if (!res.success) return;
            soundEngine.playEarn(store.currentTheme, res.newlyCompleted);
            if (jarView) jarView.pulse(12, { popLid: true });
            if (res.newlyCompleted) {
              closeSheet();
              celebrateMilestones([res.milestone]);
            } else {
              showToast(`${res.milestone.title} +${res.delta}${res.milestone.unit}`, {
                icon: res.milestone.icon || 'trophy',
                allowUndo: true
              });
              renderBody();
            }
          });
        });

        body.querySelectorAll('[data-ms-edit]').forEach((btn) => {
          btn.addEventListener('click', () => openMilestoneEditorSheet(btn.dataset.msEdit));
        });

        const addBtn = body.querySelector('#btn-add-milestone');
        if (addBtn) {
          addBtn.addEventListener('click', () => openMilestoneEditorSheet(null));
        }

        const sealNowBtn = body.querySelector('#btn-sheet-seal-now');
        if (sealNowBtn) {
          sealNowBtn.addEventListener('click', () => {
            closeSheet();
            handleSealFullCan();
          });
        }
      });
    };

    renderBody();
  }

  function openMilestoneEditorSheet(milestoneId) {
    soundEngine.playTap(store.currentTheme);
    const existing = milestoneId ? (store.milestoneList || []).find((m) => m['milestone-id'] === milestoneId) : null;
    let selectedIcon = existing ? IconKit.resolveIconId(existing.icon, 'dumbbell') : 'dumbbell';

    const taskOptions = [
      `<option value="">不关联（独立手动累计）</option>`,
      ...store.taskList.map(
        (t) =>
          `<option value="${escapeHtml(t['task-id'])}" ${existing && existing['linked-task-id'] === t['task-id'] ? 'selected' : ''}>${escapeHtml(t.title)}（每次 +${t['step-amount'] || 1}${escapeHtml(t.unit || '次')}）</option>`
      )
    ].join('');

    const html = `
      <div class="form-group">
        <label class="form-label">选择图标</label>
        <div class="emoji-picker-grid">
          ${IconKit.TASK_ICON_IDS.map(
            (id) => `<button type="button" class="emoji-option-btn ${id === selectedIcon ? 'is-selected' : ''}" data-icon-id="${id}">${IconKit.renderIcon(id, { size: 20, colored: true })}</button>`
          ).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="ms-title">里程碑名称</label>
        <input class="form-input" id="ms-title" type="text" maxlength="26" placeholder="例如：累计俯卧撑 1,000 个" value="${existing ? escapeHtml(existing.title) : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="ms-sub">激励副标题（可选）</label>
        <input class="form-input" id="ms-sub" type="text" maxlength="32" placeholder="例如：解锁强壮上肢" value="${existing ? escapeHtml(existing.subtitle || '') : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="ms-linked-task">关联任务（打卡时自动累计）</label>
        <select class="form-input" id="ms-linked-task">${taskOptions}</select>
      </div>
      <div class="form-row-2col">
        <div class="form-group">
          <label class="form-label" for="ms-target">目标数值</label>
          <input class="form-input" id="ms-target" type="number" min="1" inputmode="numeric" value="${existing ? existing['target-value'] : 1000}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ms-unit">计量单位</label>
          <input class="form-input" id="ms-unit" type="text" maxlength="8" placeholder="个 / 层 / 分钟" value="${existing ? escapeHtml(existing.unit || '个') : '个'}" />
        </div>
      </div>
      <div class="form-row-2col">
        <div class="form-group">
          <label class="form-label" for="ms-current">当前已完成</label>
          <input class="form-input" id="ms-current" type="number" min="0" inputmode="numeric" value="${existing ? existing['current-value'] : 0}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="ms-step">单次递增步长</label>
          <input class="form-input" id="ms-step" type="number" min="1" inputmode="numeric" value="${existing ? existing['step-amount'] || 20 : 20}" />
        </div>
      </div>
      <div class="sheet-btn-row">
        ${existing ? '<button class="sheet-btn is-danger" type="button" id="btn-del-ms">删除</button>' : ''}
        <button class="sheet-btn is-primary" type="button" id="btn-save-ms">${existing ? '保存修改' : '创建里程碑'}</button>
      </div>
    `;

    openSheet(existing ? '编辑里程碑' : '新建里程碑', html, (body) => {
      body.querySelectorAll('.emoji-option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playTap(store.currentTheme);
          selectedIcon = btn.dataset.iconId;
          body.querySelectorAll('.emoji-option-btn').forEach((b) => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
        });
      });

      const linkedSelect = body.querySelector('#ms-linked-task');
      linkedSelect.addEventListener('change', () => {
        const t = store.taskList.find((x) => x['task-id'] === linkedSelect.value);
        if (t) {
          body.querySelector('#ms-unit').value = t.unit || '次';
          body.querySelector('#ms-step').value = t['step-amount'] || 1;
          if (!existing) body.querySelector('#ms-current').value = t['total-quantity'] || 0;
        }
      });

      const delBtn = body.querySelector('#btn-del-ms');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          store.deleteMilestone(existing['milestone-id']);
          openMilestonesAndBadgesSheet('milestones');
          showToast('已删除里程碑', { icon: 'check-circle' });
        });
      }

      body.querySelector('#btn-save-ms').addEventListener('click', () => {
        const title = body.querySelector('#ms-title').value;
        if (!title.trim()) {
          showToast('请先输入里程碑名称', { icon: 'alert' });
          return;
        }
        store.upsertMilestone({
          milestoneId: existing ? existing['milestone-id'] : null,
          title,
          subtitle: body.querySelector('#ms-sub').value,
          icon: selectedIcon,
          linkedTaskId: linkedSelect.value || null,
          currentValue: body.querySelector('#ms-current').value,
          targetValue: body.querySelector('#ms-target').value,
          unit: body.querySelector('#ms-unit').value,
          stepAmount: body.querySelector('#ms-step').value
        });
        soundEngine.playTap(store.currentTheme);
        openMilestonesAndBadgesSheet('milestones');
        showToast(existing ? '里程碑已更新' : '新里程碑已创建', { icon: 'check-circle' });
      });
    });
  }

  function openTaskEditorSheet(taskId) {
    soundEngine.playTap(store.currentTheme);
    const existing = taskId ? store.taskList.find((t) => t['task-id'] === taskId) : null;
    let selectedIcon = existing ? IconKit.resolveIconId(existing.icon, 'dumbbell') : IconKit.TASK_ICON_IDS[0];
    let isQuick = existing ? Boolean(existing['is-quick']) : true;
    let allowCustomQty = existing ? Boolean(existing['allow-custom-qty']) : false;

    const html = `
      <div class="form-group">
        <label class="form-label">选择图标</label>
        <div class="emoji-picker-grid">
          ${IconKit.TASK_ICON_IDS.map(
            (id) => `<button type="button" class="emoji-option-btn ${id === selectedIcon ? 'is-selected' : ''}" data-icon-id="${id}">${IconKit.renderIcon(id, { size: 20, colored: true })}</button>`
          ).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="input-task-title">任务名称</label>
        <input class="form-input" id="input-task-title" type="text" maxlength="24" placeholder="例如：俯卧撑 20 个" value="${existing ? escapeHtml(existing.title) : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="input-task-score">单次打卡能量分值</label>
        <input class="form-input" id="input-task-score" type="number" min="1" max="9999" inputmode="numeric" value="${existing ? existing['base-score'] : 15}" />
      </div>
      <div class="form-row-2col">
        <div class="form-group">
          <label class="form-label" for="input-task-step">每次累计量（用于里程碑）</label>
          <input class="form-input" id="input-task-step" type="number" min="1" max="99999" inputmode="numeric" value="${existing ? existing['step-amount'] || 1 : 20}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="input-task-unit">计量单位</label>
          <input class="form-input" id="input-task-unit" type="text" maxlength="8" placeholder="个 / 层 / 分钟" value="${existing ? escapeHtml(existing.unit || '次') : '个'}" />
        </div>
      </div>
      <div class="toggle-row" id="row-toggle-custom-qty" role="button" tabindex="0">
        <div>
          <div class="toggle-row-title">每次打卡输入自定义数量 X</div>
          <div class="toggle-row-sub">适合骑行 X 公里、俯卧撑 X 个，按比例自动算分</div>
        </div>
        <div class="ios-switch ${allowCustomQty ? 'is-on' : ''}" id="switch-task-custom-qty"></div>
      </div>
      <div class="toggle-row" id="row-toggle-quick" role="button" tabindex="0">
        <div>
          <div class="toggle-row-title">固定到首页一键充能</div>
          <div class="toggle-row-sub">打开 App 点一下直接搞定</div>
        </div>
        <div class="ios-switch ${isQuick ? 'is-on' : ''}" id="switch-task-quick"></div>
      </div>
      <div class="sheet-btn-row">
        ${existing ? '<button class="sheet-btn is-danger" type="button" id="btn-delete-task">删除</button>' : ''}
        <button class="sheet-btn is-primary" type="button" id="btn-save-task">${existing ? '保存修改' : '添加任务'}</button>
      </div>
    `;

    openSheet(existing ? '编辑充能任务' : '新建充能任务', html, (body) => {
      body.querySelectorAll('.emoji-option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playTap(store.currentTheme);
          selectedIcon = btn.dataset.iconId;
          body.querySelectorAll('.emoji-option-btn').forEach((b) => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
        });
      });

      const swCustom = body.querySelector('#switch-task-custom-qty');
      body.querySelector('#row-toggle-custom-qty').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        allowCustomQty = !allowCustomQty;
        swCustom.classList.toggle('is-on', allowCustomQty);
      });

      const sw = body.querySelector('#switch-task-quick');
      body.querySelector('#row-toggle-quick').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        isQuick = !isQuick;
        sw.classList.toggle('is-on', isQuick);
      });

      const delBtn = body.querySelector('#btn-delete-task');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          store.deleteTask(existing['task-id']);
          closeSheet();
          showToast('已删除任务', { icon: 'check-circle' });
        });
      }

      body.querySelector('#btn-save-task').addEventListener('click', () => {
        const title = body.querySelector('#input-task-title').value;
        const baseScore = body.querySelector('#input-task-score').value;
        const stepAmount = body.querySelector('#input-task-step').value;
        const unit = body.querySelector('#input-task-unit').value;
        if (!title.trim()) {
          showToast('请先输入任务名称', { icon: 'alert' });
          return;
        }
        store.upsertTask({
          taskId: existing ? existing['task-id'] : null,
          title,
          baseScore,
          icon: selectedIcon,
          isQuick,
          stepAmount,
          unit,
          allowCustomQty
        });
        soundEngine.playTap(store.currentTheme);
        closeSheet();
        showToast(existing ? '任务已更新' : '新任务已添加', { icon: 'check-circle' });
      });
    });
  }

  function openRewardEditorSheet(rewardId) {
    soundEngine.playTap(store.currentTheme);
    const existing = rewardId ? store.rewardList.find((r) => r['reward-id'] === rewardId) : null;
    let selectedIcon = existing ? IconKit.resolveIconId(existing.icon, 'boba') : IconKit.REWARD_ICON_IDS[0];

    const html = `
      <div class="form-group">
        <label class="form-label">选择图标</label>
        <div class="emoji-picker-grid">
          ${IconKit.REWARD_ICON_IDS.map(
            (id) => `<button type="button" class="emoji-option-btn ${id === selectedIcon ? 'is-selected' : ''}" data-icon-id="${id}">${IconKit.renderIcon(id, { size: 20, colored: true })}</button>`
          ).join('')}
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="input-reward-title">心愿名称</label>
        <input class="form-input" id="input-reward-title" type="text" maxlength="24" placeholder="例如：吃一次披萨" value="${existing ? escapeHtml(existing.title) : ''}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="input-reward-cost">基础消耗能量</label>
        <input class="form-input" id="input-reward-cost" type="number" min="1" max="99999" inputmode="numeric" value="${existing ? existing['base-cost'] : 100}" />
      </div>
      <div class="sheet-btn-row">
        ${existing ? '<button class="sheet-btn is-danger" type="button" id="btn-delete-reward">删除</button>' : ''}
        <button class="sheet-btn is-primary" type="button" id="btn-save-reward">${existing ? '保存修改' : '添加心愿'}</button>
      </div>
    `;

    openSheet(existing ? '编辑放纵心愿' : '新建放纵心愿', html, (body) => {
      body.querySelectorAll('.emoji-option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          soundEngine.playTap(store.currentTheme);
          selectedIcon = btn.dataset.iconId;
          body.querySelectorAll('.emoji-option-btn').forEach((b) => b.classList.remove('is-selected'));
          btn.classList.add('is-selected');
        });
      });

      const delBtn = body.querySelector('#btn-delete-reward');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          store.deleteReward(existing['reward-id']);
          closeSheet();
          showToast('已删除心愿', { icon: 'check-circle' });
        });
      }

      body.querySelector('#btn-save-reward').addEventListener('click', () => {
        const title = body.querySelector('#input-reward-title').value;
        const baseCost = body.querySelector('#input-reward-cost').value;
        if (!title.trim()) {
          showToast('请先输入心愿名称', { icon: 'alert' });
          return;
        }
        store.upsertReward({
          rewardId: existing ? existing['reward-id'] : null,
          title,
          baseCost,
          icon: selectedIcon
        });
        soundEngine.playTap(store.currentTheme);
        closeSheet();
        showToast(existing ? '心愿已更新' : '新心愿已上架', { icon: 'check-circle' });
      });
    });
  }

  async function copyTextSafe(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function openCloudSyncSheet() {
    soundEngine.playTap(store.currentTheme);
    const cfg = CloudSync.loadConfig();

    const html = `
      <div class="pwa-tip-card">
        <div>${IconKit.renderIcon('shield-check', { size: 18, colored: true })}</div>
        <div>
          <strong>已预填默认账号，只需填 2 项即可开启云同步</strong>
          <span>用户名与口令已给默认值（可随时改）；Project URL 支持只填项目 ID 自动补全，或直接一键粘贴识别。</span>
        </div>
      </div>

      <div class="sheet-btn-row" style="margin-top:0; margin-bottom:14px;">
        <button class="sheet-btn is-ghost" type="button" id="btn-smart-paste">${IconKit.renderIcon('sparkles', { size: 15 })}<span>智能粘贴识别</span></button>
        <button class="sheet-btn is-ghost" type="button" id="btn-copy-sql">${IconKit.renderIcon('book', { size: 15 })}<span>复制建表 SQL</span></button>
      </div>

      <div id="smart-paste-box" style="display:none; margin-bottom:14px;">
        <textarea class="form-input" id="smart-paste-input" rows="3" placeholder="把 Supabase 的 URL、Anon Key 或换机链接整段粘贴到这里，点击下方识别..."></textarea>
        <button class="sheet-btn is-primary" type="button" id="btn-apply-smart-paste" style="width:100%; margin-top:8px;">立即识别并填入</button>
      </div>

      <div class="form-group">
        <label class="form-label" for="cloud-endpoint">Supabase Project URL 或 Project Ref</label>
        <input class="form-input" id="cloud-endpoint" type="text" placeholder="填完整地址或只填项目 ID（自动补全域名）" value="${escapeHtml(cfg.endpoint)}" />
      </div>
      <div class="form-group">
        <label class="form-label" for="cloud-key">Supabase Anon Public Key</label>
        <input class="form-input" id="cloud-key" type="password" placeholder="粘贴 sb_publishable_ 或 eyJ... 公钥" value="${escapeHtml(cfg.anonKey)}" />
      </div>
      <div class="form-row-2col">
        <div class="form-group">
          <label class="form-label" for="cloud-user">同步用户名（默认 my-can）</label>
          <input class="form-input" id="cloud-user" type="text" placeholder="my-can" value="${escapeHtml(cfg.username)}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="cloud-pin">同步口令（默认 888888）</label>
          <input class="form-input" id="cloud-pin" type="text" inputmode="numeric" maxlength="16" placeholder="888888" value="${escapeHtml(cfg.pin)}" />
        </div>
      </div>

      <div id="cloud-test-banner" style="display:none; margin-bottom:12px; padding:10px 12px; border-radius:12px; font-size:13px; line-height:1.45;"></div>

      <div class="toggle-row" id="row-cloud-auto" role="button" tabindex="0">
        <div>
          <div class="toggle-row-title">开启双向自动同步</div>
          <div class="toggle-row-sub">变动自动上传，打开 App 时静默拉取最新云端数据</div>
        </div>
        <div class="ios-switch ${cfg.autoSync ? 'is-on' : ''}" id="sw-cloud-auto"></div>
      </div>

      <div class="sheet-btn-row">
        <button class="sheet-btn is-primary" type="button" id="btn-cloud-push">${IconKit.renderIcon('upload', { size: 15 })}<span>上传到云端</span></button>
        <button class="sheet-btn is-ghost" type="button" id="btn-cloud-pull">${IconKit.renderIcon('download', { size: 15 })}<span>从云端恢复</span></button>
      </div>
      <div class="sheet-btn-row" style="margin-top:8px;">
        <button class="sheet-btn is-ghost" type="button" id="btn-cloud-test">${IconKit.renderIcon('check-circle', { size: 15 })}<span>测试连接</span></button>
        <button class="sheet-btn is-ghost" type="button" id="btn-copy-quick-link">${IconKit.renderIcon('phone', { size: 15 })}<span>换机直连链接</span></button>
      </div>
      <div class="sheet-btn-row" style="margin-top:8px;">
        <button class="sheet-btn is-ghost" type="button" id="btn-copy-personal-init">${IconKit.renderIcon('sparkles', { size: 15 })}<span>复制个人初始化链接 (#init)</span></button>
      </div>
    `;

    openSheet('云端同步 (Supabase 免费版)', html, (body) => {
      let autoSync = Boolean(cfg.autoSync);
      const endpointInput = body.querySelector('#cloud-endpoint');
      const keyInput = body.querySelector('#cloud-key');
      const userInput = body.querySelector('#cloud-user');
      const pinInput = body.querySelector('#cloud-pin');
      const testBanner = body.querySelector('#cloud-test-banner');
      const pasteBox = body.querySelector('#smart-paste-box');
      const pasteInput = body.querySelector('#smart-paste-input');

      const showBanner = (msg, ok) => {
        testBanner.style.display = 'block';
        testBanner.style.background = ok ? 'rgba(52, 199, 89, 0.14)' : 'rgba(255, 59, 48, 0.12)';
        testBanner.style.color = ok ? 'var(--accent-green, #1E9E5A)' : 'var(--accent-danger, #D92D20)';
        testBanner.style.border = ok ? '1px solid rgba(52, 199, 89, 0.35)' : '1px solid rgba(255, 59, 48, 0.3)';
        testBanner.textContent = msg;
      };

      const readAndSave = () => {
        const normalizedUrl = CloudSync.normalizeEndpoint(endpointInput.value);
        if (normalizedUrl && normalizedUrl !== endpointInput.value.trim()) {
          endpointInput.value = normalizedUrl;
        }
        const next = CloudSync.saveConfig({
          endpoint: normalizedUrl,
          anonKey: keyInput.value.trim(),
          username: userInput.value.trim() || 'my-can',
          pin: pinInput.value.trim() || '888888',
          autoSync,
          lastSyncAt: cfg.lastSyncAt || null
        });
        userInput.value = next.username;
        pinInput.value = next.pin;
        return next;
      };

      const applySmartText = (raw) => {
        const parsed = CloudSync.parseSmartPaste(raw);
        if (!parsed.matchedCount) {
          showToast('未识别到 Supabase 地址或 Key，请确认内容', { icon: 'alert', variant: 'danger' });
          return false;
        }
        if (parsed.endpoint) endpointInput.value = parsed.endpoint;
        if (parsed.anonKey) keyInput.value = parsed.anonKey;
        if (parsed.username) userInput.value = parsed.username;
        if (parsed.pin) pinInput.value = parsed.pin;
        readAndSave();
        pasteBox.style.display = 'none';
        pasteInput.value = '';
        soundEngine.playTap(store.currentTheme);
        showToast(`已自动识别并填入 ${parsed.matchedCount} 项配置`, { icon: 'sparkles' });
        return true;
      };

      endpointInput.addEventListener('blur', () => {
        const norm = CloudSync.normalizeEndpoint(endpointInput.value);
        if (norm) endpointInput.value = norm;
      });

      body.querySelector('#btn-smart-paste').addEventListener('click', async () => {
        soundEngine.playTap(store.currentTheme);
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const clip = await navigator.clipboard.readText();
            if (clip && CloudSync.parseSmartPaste(clip).matchedCount > 0) {
              applySmartText(clip);
              return;
            }
          }
        } catch (_) {}
        pasteBox.style.display = pasteBox.style.display === 'none' ? 'block' : 'none';
        if (pasteBox.style.display === 'block') pasteInput.focus();
      });

      body.querySelector('#btn-apply-smart-paste').addEventListener('click', () => {
        applySmartText(pasteInput.value);
      });

      body.querySelector('#btn-copy-sql').addEventListener('click', async () => {
        const ok = await copyTextSafe(CloudSync.INIT_SQL);
        soundEngine.playTap(store.currentTheme);
        if (ok) {
          showToast('已复制建表 SQL，去 Supabase SQL Editor 粘贴运行即可', { icon: 'check-circle', duration: 3500 });
        } else {
          showToast('复制失败，请手动允许剪贴板权限', { icon: 'alert', variant: 'danger' });
        }
      });

      body.querySelector('#row-cloud-auto').addEventListener('click', () => {
        autoSync = !autoSync;
        body.querySelector('#sw-cloud-auto').classList.toggle('is-on', autoSync);
        readAndSave();
        soundEngine.playTap(store.currentTheme);
      });

      body.querySelector('#btn-cloud-test').addEventListener('click', async () => {
        const next = readAndSave();
        showBanner('正在检测 Supabase 连接与建表状态...', true);
        const result = await CloudSync.testConnection(next);
        showBanner(result.message, result.ok);
        if (result.ok) {
          soundEngine.playTap(store.currentTheme);
        }
      });

      body.querySelector('#btn-copy-quick-link').addEventListener('click', async () => {
        const next = readAndSave();
        try {
          const quickUrl = CloudSync.buildQuickConnectUrl(next);
          const ok = await copyTextSafe(quickUrl);
          soundEngine.playTap(store.currentTheme);
          if (ok) {
            showToast('已复制换机直连链接，在手机打开即自动导入配置', { icon: 'check-circle', duration: 3600 });
          } else {
            showBanner('直连片段：' + quickUrl, true);
          }
        } catch (err) {
          showToast(err.message || '请先填写地址和 Key', { icon: 'alert', variant: 'danger' });
        }
      });

      body.querySelector('#btn-copy-personal-init').addEventListener('click', async () => {
        const next = readAndSave();
        try {
          const initUrl = CloudSync.buildPersonalInitUrl({
            cloudCfg: next,
            theme: store.currentTheme,
            tasks: store.taskList,
            rewards: store.rewardList,
            milestones: store.milestoneList,
            fresh: true
          });
          const ok = await copyTextSafe(initUrl);
          soundEngine.playTap(store.currentTheme);
          if (ok) {
            showToast('已复制个人 #init 初始化链接（含当前任务/心愿/云同步配置）', { icon: 'sparkles', duration: 3800 });
          } else {
            showBanner('个人初始化链接：' + initUrl, true);
          }
        } catch (err) {
          showToast(err.message || '生成个人初始化链接失败', { icon: 'alert', variant: 'danger' });
        }
      });

      body.querySelector('#btn-cloud-push').addEventListener('click', async () => {
        readAndSave();
        try {
          await CloudSync.pushSnapshot(store.getBackupObject());
          soundEngine.playFanfare(store.currentTheme);
          closeSheet();
          showToast('数据已成功同步到云端', { icon: 'check-circle' });
        } catch (err) {
          showBanner(err.message || '云端上传失败', false);
          showToast(err.message || '云端上传失败', { icon: 'alert', variant: 'danger' });
        }
      });

      body.querySelector('#btn-cloud-pull').addEventListener('click', async () => {
        readAndSave();
        try {
          const row = await CloudSync.pullSnapshot();
          store.applyBackupObject(row.payload);
          soundEngine.playFanfare(store.currentTheme);
          closeSheet();
          showToast('已从云端恢复最新数据', { icon: 'check-circle' });
        } catch (err) {
          showBanner(err.message || '云端拉取失败', false);
          showToast(err.message || '云端拉取失败', { icon: 'alert', variant: 'danger' });
        }
      });
    });
  }

  /** 点击右上角风格图标展开：4 套主题大卡片选择 + 每次打开随机切换风格开关 */
  function openThemePickerSheet() {
    soundEngine.playTap(store.currentTheme);
    const THEME_LIST = [
      { id: 'theme-clay', name: '液态玻璃', desc: '柔彩多巴胺 · iOS 26 镜面质感' },
      { id: 'theme-pixel', name: '复古掌机', desc: '硬核像素 · 街机按键几何' },
      { id: 'theme-notion', name: '瑞士手账', desc: '暖白纸感 · 极简杂志排版' },
      { id: 'theme-cyber', name: '暗夜舱', desc: 'OLED 深空 · 霓虹流体 HUD' }
    ];

    const renderPicker = () => {
      const cur = store.currentTheme;
      const randomOn = Boolean(store.settings['random-theme-on-open']);
      const cardsHtml = THEME_LIST.map((t) => {
        const meta = THEME_META[t.id];
        const selected = t.id === cur;
        return `
          <button type="button" class="theme-card-opt ${selected ? 'is-selected' : ''}" data-pick-theme="${t.id}">
            ${selected ? '<span class="theme-card-check">✓</span>' : ''}
            <img class="theme-card-thumb" src="${meta.jarImg}" alt="${t.name}" />
            <div class="theme-card-name">${t.name}</div>
            <div class="theme-card-desc">${t.desc}</div>
          </button>
        `;
      }).join('');

      const html = `
        <div class="theme-picker-grid">${cardsHtml}</div>
        <div class="toggle-row" id="toggle-random-theme-row" role="button" tabindex="0">
          <div class="toggle-row-left">
            <div class="squircle-icon">${IconKit.renderIcon('sparkles', { size: 18, colored: true })}</div>
            <div>
              <div class="toggle-row-title">每次打开随机切换风格</div>
              <div class="toggle-row-sub">每次冷启动自动换一套新皮肤，保持新鲜感</div>
            </div>
          </div>
          <div class="ios-switch ${randomOn ? 'is-on' : ''}" id="sw-random-theme"></div>
        </div>
        <div class="sheet-btn-row">
          <button class="sheet-btn is-primary" type="button" id="btn-roll-random-theme">${IconKit.renderIcon('palette', { size: 16 })}<span>立即随机换一套</span></button>
        </div>
      `;

      openSheet('外观与风格切换', html, (body) => {
        body.querySelectorAll('[data-pick-theme]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            const next = btn.dataset.pickTheme;
            if (next === store.currentTheme) return;
            switchThemeWithRipple(next, e);
            setTimeout(renderPicker, 60);
          });
        });

        body.querySelector('#toggle-random-theme-row').addEventListener('click', () => {
          const next = !store.settings['random-theme-on-open'];
          store.updateSettings({ 'random-theme-on-open': next });
          body.querySelector('#sw-random-theme').classList.toggle('is-on', next);
          soundEngine.playTap(store.currentTheme);
          showToast(next ? '已开启：每次打开自动随机风格' : '已关闭：固定使用当前风格', { icon: 'sparkles' });
        });

        body.querySelector('#btn-roll-random-theme').addEventListener('click', (e) => {
          const others = THEME_LIST.map((x) => x.id).filter((id) => id !== store.currentTheme);
          const picked = others[Math.floor(Math.random() * others.length)];
          switchThemeWithRipple(picked, e);
          showToast(`随机抽中：${THEME_META[picked].label}`, { icon: THEME_META[picked].icon });
          setTimeout(renderPicker, 60);
        });
      });
    };

    renderPicker();
  }

  /** 桌面 PWA 首次打开 1 秒粘贴 #init= 链接完成云同步与个人预设导入 */
  function openQuickPasteInitSheet() {
    soundEngine.playTap(store.currentTheme);

    const applyPastedInit = (rawText) => {
      const parsed = CloudSync.parseSmartPaste(rawText);
      if (!parsed.matchedCount && !parsed.initPreset) {
        showToast('未识别到有效的 #init= 链接或 Supabase 配置', { icon: 'alert', variant: 'danger' });
        return;
      }
      if (parsed.endpoint && parsed.anonKey) {
        CloudSync.saveConfig({
          endpoint: parsed.endpoint,
          anonKey: parsed.anonKey,
          username: parsed.username || 'my-can',
          pin: parsed.pin || '888888',
          autoSync: true,
          lastSyncAt: null
        });
      }
      closeSheet();
      const bar = document.getElementById('install-guide-bar');
      if (bar) bar.classList.add('is-hidden');

      const preset = parsed.initPreset || {};
      const fallbackApply = () => {
        if (parsed.initPreset) {
          store.applyPersonalPreset(preset);
          if (CloudSync.isConfigured()) {
            CloudSync.pushSnapshot(store.getBackupObject()).catch(() => {});
          }
        }
        soundEngine.playFanfare(store.currentTheme);
        showToast('已导入个人配置与预设，桌面模式已就绪！', { icon: 'sparkles', duration: 3400 });
      };

      if (CloudSync.isConfigured() && !preset.force) {
        showToast('已识别配置，正在从云端恢复最新进度...', { icon: 'sparkles', duration: 2600 });
        CloudSync.pullSnapshot()
          .then((row) => {
            store.applyBackupObject(row.payload);
            soundEngine.playFanfare(store.currentTheme);
            showToast('已同步云端最新数据，桌面 App 就绪！', { icon: 'check-circle', duration: 3200 });
          })
          .catch(fallbackApply);
      } else {
        fallbackApply();
      }
    };

    const html = `
      <div class="pwa-tip-card">
        <div>${IconKit.renderIcon('sparkles', { size: 18, colored: true })}</div>
        <div>
          <strong>为什么桌面图标需要粘贴一次？</strong>
          <span>iOS 规定桌面图标与 Safari 的本地存储相互隔离。只需在这里粘贴一次你的 <code>#init=</code> 链接，以后打开桌面图标就会永久自动云同步，无需再粘。</span>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="pwa-init-paste-input">粘贴你的个人 #init= 专属链接</label>
        <textarea class="form-input" id="pwa-init-paste-input" rows="3" placeholder="粘贴整条 #init=... 专属初始化链接"></textarea>
      </div>
      <div class="sheet-btn-row">
        <button class="sheet-btn is-ghost" type="button" id="btn-read-clipboard-init">读取剪贴板</button>
        <button class="sheet-btn is-primary" type="button" id="btn-apply-pwa-init">立即导入并同步</button>
      </div>
    `;

    openSheet('桌面 App 一键恢复配置', html, (body) => {
      const input = body.querySelector('#pwa-init-paste-input');
      body.querySelector('#btn-read-clipboard-init').addEventListener('click', async () => {
        soundEngine.playTap(store.currentTheme);
        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const clip = await navigator.clipboard.readText();
            if (clip) {
              input.value = clip;
              applyPastedInit(clip);
              return;
            }
          }
        } catch (_) {}
        showToast('请长按上方输入框手动粘贴链接', { icon: 'alert' });
        input.focus();
      });
      body.querySelector('#btn-apply-pwa-init').addEventListener('click', () => {
        applyPastedInit(input.value);
      });
    });
  }

  function openSettingsSheet() {
    soundEngine.playTap(store.currentTheme);
    const soundOn = Boolean(store.settings['sound-enabled']);
    const hapticOn = Boolean(store.settings['haptics-enabled']);
    const randomThemeOn = Boolean(store.settings['random-theme-on-open']);
    const cloudCfg = CloudSync.loadConfig();
    const cloudReady = CloudSync.isConfigured(cloudCfg);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    const pwaTipHtml = isStandalone
      ? `<div class="pwa-tip-card"><div>${IconKit.renderIcon('phone', { size: 18, colored: true })}</div><div><strong>已进入 iOS 独立全屏模式</strong><span>离线秒开 + 联网自动更新 + 云端防丢保护已生效。</span></div></div>`
      : `<div class="pwa-tip-card"><div>${IconKit.renderIcon('phone', { size: 18, colored: true })}</div><div><strong>长期使用建议添加到主屏幕</strong><span>在 Safari 点击底部「分享」→「添加到主屏幕」，首次打开桌面图标后粘贴一次 #init= 链接即可永久同步。</span></div></div>`;

    const html = `
      ${pwaTipHtml}
      <div class="toggle-row" id="toggle-sound-row" role="button" tabindex="0">
        <div class="toggle-row-left">
          <div class="squircle-icon">${IconKit.renderIcon('volume', { size: 18, colored: true })}</div>
          <div>
            <div class="toggle-row-title">交互拟物音效 2.0</div>
            <div class="toggle-row-sub">五声音阶连击 + 白噪声拟真水声与撕票声</div>
          </div>
        </div>
        <div class="ios-switch ${soundOn ? 'is-on' : ''}" id="sw-sound"></div>
      </div>
      <div class="toggle-row" id="toggle-haptic-row" role="button" tabindex="0">
        <div class="toggle-row-left">
          <div class="squircle-icon">${IconKit.renderIcon('vibrate', { size: 18, colored: true })}</div>
          <div>
            <div class="toggle-row-title">iOS 触感微震反馈</div>
            <div class="toggle-row-sub">多拍触感编排（支持 iOS 17.4+ Safari）</div>
          </div>
        </div>
        <div class="ios-switch ${hapticOn ? 'is-on' : ''}" id="sw-haptic"></div>
      </div>
      <div class="toggle-row" id="toggle-settings-random-theme" role="button" tabindex="0">
        <div class="toggle-row-left">
          <div class="squircle-icon">${IconKit.renderIcon('palette', { size: 18, colored: true })}</div>
          <div>
            <div class="toggle-row-title">每次打开随机切换风格</div>
            <div class="toggle-row-sub">4 套主题轮换惊喜，右上角调色板可随时手选</div>
          </div>
        </div>
        <div class="ios-switch ${randomThemeOn ? 'is-on' : ''}" id="sw-settings-random-theme"></div>
      </div>

      <div class="sheet-section-title">
        <span>云端防丢同步</span>
        <span class="cloud-status-pill ${cloudReady ? 'is-connected' : ''}">${cloudReady ? '已连接' : '未配置'}</span>
      </div>
      <div class="cloud-card">
        <div class="cloud-status-row">
          <span>${cloudReady ? `账号：${escapeHtml(cloudCfg.username)}` : '已预填默认账号，填地址与 Key 即可开启'}</span>
          <span>${cloudCfg.lastSyncAt ? TimeFormatter.formatRelative(cloudCfg.lastSyncAt) : ''}</span>
        </div>
        <button class="sheet-btn is-primary" style="width:100%;" type="button" id="btn-open-cloud-sync">
          ${IconKit.renderIcon('upload', { size: 15 })}
          <span>${cloudReady ? '管理云端同步 / 立即同步' : '配置免费云同步 (Supabase)'}</span>
        </button>
      </div>

      <div class="sheet-section-title"><span>数据重置（告别测试数据）</span></div>
      <div class="cloud-card" style="gap:10px;">
        <button class="sheet-btn is-primary" style="width:100%;" type="button" id="btn-start-fresh">
          ${IconKit.renderIcon('sparkles', { size: 15 })}
          <span>清零进度，从 0 正式开始（推荐）</span>
        </button>
        <div class="sheet-btn-row" style="margin-top:0;">
          <button class="sheet-btn is-danger" type="button" id="btn-wipe-blank">彻底清空（空白起步）</button>
          <button class="sheet-btn is-ghost" type="button" id="btn-reset-demo">恢复演示数据</button>
        </div>
      </div>

      <div class="sheet-section-title"><span>本地文件备份</span></div>
      <div class="sheet-btn-row" style="margin-top:0;">
        <button class="sheet-btn is-ghost" type="button" id="btn-export-backup">${IconKit.renderIcon('upload', { size: 15 })}<span>导出 JSON</span></button>
        <button class="sheet-btn is-ghost" type="button" id="btn-import-backup">${IconKit.renderIcon('download', { size: 15 })}<span>导入恢复</span></button>
      </div>
    `;

    openSheet('偏好设置与数据管理', html, (body) => {
      body.querySelector('#toggle-sound-row').addEventListener('click', () => {
        const next = !store.settings['sound-enabled'];
        store.updateSettings({ 'sound-enabled': next });
        body.querySelector('#sw-sound').classList.toggle('is-on', next);
        if (next) soundEngine.playTap(store.currentTheme);
      });

      body.querySelector('#toggle-haptic-row').addEventListener('click', () => {
        const next = !store.settings['haptics-enabled'];
        store.updateSettings({ 'haptics-enabled': next });
        body.querySelector('#sw-haptic').classList.toggle('is-on', next);
        if (next) soundEngine.haptic();
      });

      body.querySelector('#toggle-settings-random-theme').addEventListener('click', () => {
        const next = !store.settings['random-theme-on-open'];
        store.updateSettings({ 'random-theme-on-open': next });
        body.querySelector('#sw-settings-random-theme').classList.toggle('is-on', next);
        soundEngine.playTap(store.currentTheme);
      });

      body.querySelector('#btn-open-cloud-sync').addEventListener('click', openCloudSyncSheet);

      body.querySelector('#btn-export-backup').addEventListener('click', () => {
        const jsonStr = store.exportBackupJson();
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `energy-can-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('已导出本地备份文件', { icon: 'check-circle' });
      });

      body.querySelector('#btn-import-backup').addEventListener('click', () => {
        document.getElementById('import-file-input').click();
      });

      body.querySelector('#btn-start-fresh').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        openSheet(
          '从 0 正式开始',
          `
            <div class="pwa-tip-card">
              <div>${IconKit.renderIcon('sparkles', { size: 18, colored: true })}</div>
              <div>
                <strong>保留任务与心愿模板，仅清零所有进度</strong>
                <span>积分、连击天数、打卡流水、里程碑计数和徽章将全部归零，方便你立刻开始真实记录（操作后 5 秒内可撤销）。</span>
              </div>
            </div>
            <div class="sheet-btn-row">
              <button class="sheet-btn is-ghost" type="button" id="btn-cancel-fresh">返回</button>
              <button class="sheet-btn is-primary" type="button" id="btn-confirm-fresh">确认归零开始</button>
            </div>
          `,
          (confirmBody) => {
            confirmBody.querySelector('#btn-cancel-fresh').addEventListener('click', openSettingsSheet);
            confirmBody.querySelector('#btn-confirm-fresh').addEventListener('click', () => {
              store.startFreshClean();
              closeSheet();
              soundEngine.playTap(store.currentTheme);
              showToast('进度已归零，能量罐头从 0 正式起航！', { icon: 'sparkles', allowUndo: true, duration: 5000 });
            });
          }
        );
      });

      body.querySelector('#btn-wipe-blank').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        openSheet(
          '彻底清空（空白起步）',
          `
            <div class="overdraft-confirm-box">
              <strong>确定要清空所有任务、心愿与记录吗？</strong>
              <div>积分、流水、任务、心愿、里程碑与徽章将全部清空，你可以 100% 按自己的习惯从零创建（操作后 5 秒内可撤销）。</div>
            </div>
            <div class="sheet-btn-row">
              <button class="sheet-btn is-ghost" type="button" id="btn-cancel-wipe">返回</button>
              <button class="sheet-btn is-danger" type="button" id="btn-confirm-wipe">确认彻底清空</button>
            </div>
          `,
          (confirmBody) => {
            confirmBody.querySelector('#btn-cancel-wipe').addEventListener('click', openSettingsSheet);
            confirmBody.querySelector('#btn-confirm-wipe').addEventListener('click', () => {
              store.wipeAllBlank();
              closeSheet();
              showToast('已彻底清空，欢迎从空白开始定制', { icon: 'check-circle', allowUndo: true, duration: 5000 });
            });
          }
        );
      });

      body.querySelector('#btn-reset-demo').addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        openSheet(
          '恢复默认演示数据',
          `
            <div class="overdraft-confirm-box">
              <strong>确定要恢复内置演示数据吗？</strong>
              <div>将重新载入示例任务、心愿、里程碑和演示积分（操作后 5 秒内可撤销）。</div>
            </div>
            <div class="sheet-btn-row">
              <button class="sheet-btn is-ghost" type="button" id="btn-cancel-reset">返回</button>
              <button class="sheet-btn is-danger" type="button" id="btn-confirm-reset">确认恢复演示</button>
            </div>
          `,
          (confirmBody) => {
            confirmBody.querySelector('#btn-cancel-reset').addEventListener('click', openSettingsSheet);
            confirmBody.querySelector('#btn-confirm-reset').addEventListener('click', () => {
              store.resetAllData();
              closeSheet();
              showToast('已恢复初始演示数据', { icon: 'check-circle', allowUndo: true, duration: 5000 });
            });
          }
        );
      });
    });
  }

  function updateDockActionIcon() {
    const slot = document.getElementById('dock-action-icon');
    const btn = document.getElementById('btn-dock-action');
    if (!slot || !btn) return;
    if (currentTab === 'rewards') {
      slot.innerHTML = IconKit.renderIcon('gift', { size: 22 });
      btn.setAttribute('aria-label', '新建放纵心愿');
    } else if (currentTab === 'flow') {
      slot.innerHTML = IconKit.renderIcon('trophy', { size: 20 });
      btn.setAttribute('aria-label', '打开里程碑墙');
    } else {
      slot.innerHTML = IconKit.renderIcon('bolt', { size: 22 });
      btn.setAttribute('aria-label', '新建充能任务');
    }
  }

  function switchTab(tabName) {
    const mainEl = document.getElementById('app-main');
    if (currentTab === tabName) {
      if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (mainEl) tabScrollTop[currentTab] = mainEl.scrollTop;

    const prevIdx = TAB_ORDER.indexOf(currentTab);
    const nextIdx = TAB_ORDER.indexOf(tabName);
    const slideClass = nextIdx > prevIdx ? 'is-slide-left' : 'is-slide-right';

    currentTab = tabName;
    soundEngine.playTap(store.currentTheme);

    document.querySelectorAll('.page-view').forEach((sec) => {
      sec.classList.remove('is-active', 'is-slide-left', 'is-slide-right');
      if (sec.dataset.page === tabName) {
        sec.classList.add('is-active', slideClass);
      }
    });

    const indicator = document.getElementById('tab-indicator');
    if (indicator && nextIdx >= 0) {
      indicator.style.transform = `translateX(${nextIdx * 100}%)`;
    }

    document.querySelectorAll('.tab-item').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    updateDockActionIcon();

    if (mainEl) {
      requestAnimationFrame(() => {
        mainEl.scrollTop = tabScrollTop[tabName] || 0;
      });
    }
  }

  /** 启用 iPhone 陀螺仪重力左右摇摆（罐体钟摆 + 液体浅水波实时联动） */
  function enableGyroIfAvailable() {
    if (gyroEnabled || gyroRequesting || typeof DeviceOrientationEvent === 'undefined') return;
    const attach = () => {
      gyroEnabled = true;
      window.addEventListener('deviceorientation', (ev) => {
        if (typeof ev.gamma === 'number' && jarView) {
          const clampedGamma = Math.max(-50, Math.min(50, ev.gamma));
          jarView.setGyroTilt((clampedGamma / 50) * 0.28);
        }
      });
    };
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      gyroRequesting = true;
      DeviceOrientationEvent.requestPermission()
        .then((state) => {
          if (state === 'granted') attach();
        })
        .catch(() => {})
        .finally(() => {
          gyroRequesting = false;
        });
    } else {
      attach();
    }
  }

  /** 启用 iPhone 真·加速度计物理摇晃：轻晃即驱动流体荡漾，剧烈摇晃碳酸喷发 */
  function enableMotionShakeIfAvailable() {
    if (shakeEnabled || shakeRequesting || typeof DeviceMotionEvent === 'undefined') return;
    let lastShakeTs = 0;
    let lastImpulseTs = 0;

    const attach = () => {
      shakeEnabled = true;
      window.addEventListener('devicemotion', (ev) => {
        if (currentTab !== 'home' || !jarView) return;
        const pureAcc = ev.acceleration;
        const gAcc = ev.accelerationIncludingGravity;
        const now = Date.now();

        if (pureAcc && typeof pureAcc.x === 'number' && Math.abs(pureAcc.x) > 1.8 && now - lastImpulseTs > 60) {
          lastImpulseTs = now;
          jarView.applyLateralImpulse(pureAcc.x * 0.65);
        }

        if (!gAcc) return;
        const mag = Math.hypot(gAcc.x || 0, gAcc.y || 0, gAcc.z || 0);
        if (mag > 20) {
          if (now - lastShakeTs > 200) {
            lastShakeTs = now;
            soundEngine.playFizz(store.currentTheme);
            soundEngine.haptic();
            const burst = jarView.addShakeEnergy(24, pureAcc ? pureAcc.x : gAcc.x);
            if (burst) {
              soundEngine.playCritImpact(store.currentTheme);
              triggerScreenShake(false);
              if (particleFx) particleFx.confetti(48);
              showToast('碳酸气压爆棚！能量罐头元气喷发！', { icon: 'sparkles', duration: 2400 });
            }
          }
        }
      });
    };

    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      shakeRequesting = true;
      DeviceMotionEvent.requestPermission()
        .then((state) => {
          if (state === 'granted') attach();
        })
        .catch(() => {})
        .finally(() => {
          shakeRequesting = false;
        });
    } else {
      attach();
    }
  }

  async function tryAutoPullCloud() {
    if (!CloudSync || !CloudSync.checkAndPullNewer) return;
    const localTs = Number(localStorage.getItem('energy-can-local-updated-at') || 0);
    const newer = await CloudSync.checkAndPullNewer(localTs);
    if (newer && newer.payload) {
      store.applyBackupObject(newer.payload);
      localStorage.setItem('energy-can-local-updated-at', String(newer.updatedAt));
      showToast('已自动同步云端最新记录', { icon: 'check-circle', duration: 2200 });
    }
  }

  function setupInstallGuideBar() {
    const bar = document.getElementById('install-guide-bar');
    if (!bar) return;
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const dismissed = localStorage.getItem('energy-can-install-dismissed') === '1';

    if (isStandalone && !CloudSync.isConfigured()) {
      bar.classList.remove('is-hidden');
      bar.classList.add('is-pwa-init');
      bar.innerHTML = `
        <div class="install-guide-left">
          ${IconKit.renderIcon('sparkles', { size: 16, colored: true })}
          <span>刚添加到桌面？点此粘贴 <strong>#init=</strong> 链接 1 秒恢复个人配置</span>
        </div>
        <button class="install-guide-cta" type="button" id="btn-pwa-paste-init">粘贴导入</button>
      `;
      bar.addEventListener('click', openQuickPasteInitSheet);
      return;
    }

    if (isIOS && !isStandalone && !dismissed) {
      bar.classList.remove('is-hidden');
    }

    const dismissBtn = document.getElementById('btn-dismiss-install');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        bar.classList.add('is-hidden');
        localStorage.setItem('energy-can-install-dismissed', '1');
      });
    }
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.tab-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('btn-dock-action').addEventListener('click', () => {
      if (currentTab === 'rewards') {
        openRewardEditorSheet(null);
      } else if (currentTab === 'flow') {
        openMilestonesAndBadgesSheet('milestones');
      } else {
        openTaskEditorSheet(null);
      }
    });

    document.getElementById('btn-achievements').addEventListener('click', () => openMilestonesAndBadgesSheet('milestones'));
    document.getElementById('task-badge-banner').addEventListener('click', () => openMilestonesAndBadgesSheet('milestones'));
    document.getElementById('btn-settings').addEventListener('click', openSettingsSheet);

    const sealBtn = document.getElementById('btn-seal-can');
    if (sealBtn) {
      sealBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSealFullCan();
      });
    }

    document.getElementById('btn-theme-cycle').addEventListener('click', () => {
      openThemePickerSheet();
    });

    // 能量罐头增强物理交互：戳玻璃起涟漪 + 拖拽晃动蓄气压 + 双击气泡爆发 + 陀螺仪/摇一摇授权
    const jarWrap = document.getElementById('jar-visual-wrap');
    let jarDragStartX = null;
    let lastJarTapTs = 0;

    jarWrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('#btn-seal-can')) return;
      jarDragStartX = e.clientX;
      enableGyroIfAvailable();
      enableMotionShakeIfAvailable();

      const now = Date.now();
      if (now - lastJarTapTs < 300) {
        lastJarTapTs = 0;
        soundEngine.playCritImpact(store.currentTheme);
        if (jarView) jarView.fizzBurst();
        if (particleFx) {
          particleFx.burst(e.clientX, e.clientY, ['#FF6B35', '#00B8C9', '#F59E0B', '#FFFFFF'], 26);
        }
      } else {
        lastJarTapTs = now;
        soundEngine.playTap(store.currentTheme);
        if (jarView) jarView.poke(e.clientX, e.clientY);
      }
    });

    let lastFizzTs = 0;
    jarWrap.addEventListener('pointermove', (e) => {
      if (jarDragStartX === null || !jarView) return;
      const dx = e.clientX - jarDragStartX;
      jarView.setTilt(dx * 0.0028);
      if (Math.abs(dx) > 12) {
        jarView.pulse(2.5, { popLid: false });
        const now = Date.now();
        if (now - lastFizzTs > 220) {
          lastFizzTs = now;
          soundEngine.playFizz(store.currentTheme);
          const burst = jarView.addShakeEnergy(18);
          if (burst) {
            soundEngine.playCritImpact(store.currentTheme);
            triggerScreenShake(false);
            if (particleFx) particleFx.confetti(44);
          }
        }
      }
    });

    const resetJarTilt = () => {
      jarDragStartX = null;
      if (jarView) jarView.setTilt(0);
    };
    jarWrap.addEventListener('pointerup', resetJarTilt);
    jarWrap.addEventListener('pointercancel', resetJarTilt);

    jarWrap.addEventListener('mousemove', (e) => {
      if (jarDragStartX !== null || !jarView) return;
      const rect = jarWrap.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      jarView.setGyroTilt(nx * 0.2);
    });
    jarWrap.addEventListener('mouseleave', () => {
      if (jarView && !gyroEnabled) jarView.setGyroTilt(0);
    });

    // iOS Safari / PWA 要求在 touchend 或 click 等有效用户手势中请求陀螺仪与加速度计权限
    const activateSensorsOnGesture = () => {
      enableGyroIfAvailable();
      enableMotionShakeIfAvailable();
      if (gyroEnabled && shakeEnabled) {
        document.removeEventListener('touchend', activateSensorsOnGesture);
        document.removeEventListener('click', activateSensorsOnGesture);
      }
    };
    document.addEventListener('touchend', activateSensorsOnGesture, { passive: true });
    document.addEventListener('click', activateSensorsOnGesture, { passive: true });

    // 主视图左右滑屏切换页面（避开滑架、罐头、英雄卡与列表滑卡区域）
    const mainEl = document.getElementById('app-main');
    let swipeStartX = null;
    let swipeStartY = null;
    mainEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.target.closest('.snap-shelf, #jar-visual-wrap, #bento-hero-task, .swipe-row')) return;
        const touch = e.touches[0];
        swipeStartX = touch.clientX;
        swipeStartY = touch.clientY;
      },
      { passive: true }
    );
    mainEl.addEventListener(
      'touchend',
      (e) => {
        if (swipeStartX === null) return;
        const touch = e.changedTouches[0];
        const dx = touch.clientX - swipeStartX;
        const dy = touch.clientY - swipeStartY;
        swipeStartX = null;
        swipeStartY = null;
        if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          const idx = TAB_ORDER.indexOf(currentTab);
          if (dx < 0 && idx < TAB_ORDER.length - 1) switchTab(TAB_ORDER[idx + 1]);
          else if (dx > 0 && idx > 0) switchTab(TAB_ORDER[idx - 1]);
        }
      },
      { passive: true }
    );

    document.getElementById('btn-repay-jump').addEventListener('click', () => switchTab('tasks'));
    document.getElementById('btn-manage-quick').addEventListener('click', () => switchTab('tasks'));
    document.getElementById('btn-jump-rewards').addEventListener('click', () => switchTab('rewards'));
    document.getElementById('btn-add-task').addEventListener('click', () => openTaskEditorSheet(null));
    document.getElementById('btn-add-reward').addEventListener('click', () => openRewardEditorSheet(null));
    const chipFlow = document.getElementById('chip-jump-flow');
    if (chipFlow) chipFlow.addEventListener('click', () => switchTab('flow'));
    const chipTasks = document.getElementById('chip-jump-tasks');
    if (chipTasks) chipTasks.addEventListener('click', () => switchTab('tasks'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSheet();
    });

    document.querySelectorAll('#flow-filter-tabs .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        soundEngine.playTap(store.currentTheme);
        flowFilter = btn.dataset.filter;
        flowVisibleCount = FLOW_PAGE_SIZE;
        const idx = Number(btn.dataset.index || 0);
        const segIndicator = document.getElementById('seg-indicator');
        if (segIndicator) segIndicator.style.transform = `translateX(${idx * 100}%)`;
        document.querySelectorAll('#flow-filter-tabs .seg-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        renderFlowPage();
      });
    });

    mainEl.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      if (target.dataset.suppressClick === '1') return;
      const action = target.dataset.action;
      const id = target.dataset.id;

      if (action === 'commit-task') {
        handleCommitTask(id, e, false);
      } else if (action === 'redeem-reward') {
        handleRedeemReward(id, false, e);
      } else if (action === 'edit-task') {
        openTaskEditorSheet(id);
      } else if (action === 'edit-reward') {
        openRewardEditorSheet(id);
      } else if (action === 'open-milestones') {
        openMilestonesAndBadgesSheet('milestones');
      } else if (action === 'open-add-task') {
        openTaskEditorSheet(null);
      } else if (action === 'load-more-flow') {
        flowVisibleCount += FLOW_PAGE_SIZE;
        soundEngine.playTap(store.currentTheme);
        renderFlowPage();
      }
    });

    // Bottom Sheet 下拉关闭手势
    const sheetBackdrop = document.getElementById('sheet-backdrop');
    const bottomSheet = document.getElementById('bottom-sheet');
    document.getElementById('sheet-close-btn').addEventListener('click', closeSheet);
    sheetBackdrop.addEventListener('click', (e) => {
      if (e.target.id === 'sheet-backdrop') closeSheet();
    });

    let sheetStartY = null;
    let sheetDeltaY = 0;
    [bottomSheet.querySelector('.sheet-handle-bar'), bottomSheet.querySelector('.sheet-header')].forEach((zone) => {
      if (!zone) return;
      zone.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        sheetStartY = e.clientY;
        sheetDeltaY = 0;
        bottomSheet.classList.add('is-dragging');
      });
    });
    window.addEventListener('pointermove', (e) => {
      if (sheetStartY === null) return;
      sheetDeltaY = Math.max(0, e.clientY - sheetStartY);
      bottomSheet.style.transform = `translateY(${sheetDeltaY}px)`;
      const fade = Math.max(0.08, 0.42 - sheetDeltaY / 700);
      sheetBackdrop.style.background = `rgba(15, 23, 42, ${fade})`;
    });
    const finishSheetDrag = () => {
      if (sheetStartY === null) return;
      bottomSheet.classList.remove('is-dragging');
      bottomSheet.style.transform = '';
      sheetBackdrop.style.background = '';
      if (sheetDeltaY > 95) closeSheet();
      sheetStartY = null;
      sheetDeltaY = 0;
    };
    window.addEventListener('pointerup', finishSheetDrag);
    window.addEventListener('pointercancel', finishSheetDrag);

    // 0ms 全局按压微弹反馈
    let pressTarget = null;
    let pressStartX = 0;
    let pressStartY = 0;
    document.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('button, .achievement-mini-bar, .toggle-row, .bento-milestone-card');
      if (!btn) return;
      pressTarget = btn;
      pressStartX = e.clientX;
      pressStartY = e.clientY;
      btn.classList.add('is-pressed');
    });
    document.addEventListener('pointermove', (e) => {
      if (!pressTarget) return;
      if (Math.hypot(e.clientX - pressStartX, e.clientY - pressStartY) > 8) {
        pressTarget.classList.remove('is-pressed');
        pressTarget = null;
      }
    });
    const clearPress = () => {
      if (pressTarget) {
        pressTarget.classList.remove('is-pressed');
        pressTarget = null;
      }
    };
    document.addEventListener('pointerup', clearPress);
    document.addEventListener('pointercancel', clearPress);

    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          store.importBackupJson(String(reader.result));
          closeSheet();
          showToast('备份已成功恢复', { icon: 'check-circle' });
        } catch (err) {
          showToast(err.message || '导入失败，请检查 JSON 文件', { icon: 'alert', variant: 'danger' });
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    window.addEventListener('online', () => {
      updateSyncDot('synced');
      if (CloudSync.isConfigured()) {
        showToast('已恢复联网，正在同步数据', { icon: 'check-circle', duration: 2000 });
        tryAutoPullCloud();
      }
    });
    window.addEventListener('offline', () => {
      updateSyncDot('offline');
      showToast('已切换至离线模式，本地记录正常保存', { icon: 'shield-check', duration: 2200 });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        tryAutoPullCloud();
      }
    });
  }

  function init() {
    hydrateStaticIcons();
    jarView = new EnergyJarView(document.getElementById('energy-jar-canvas'));
    particleFx = new ParticleFX(document.getElementById('fx-canvas'));

    if (CloudSync && CloudSync.subscribeStatus) {
      CloudSync.subscribeStatus(updateSyncDot);
      if (CloudSync.isConfigured()) updateSyncDot(navigator.onLine ? 'synced' : 'offline');
    }

    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    store.subscribe(() => {
      localStorage.setItem('energy-can-local-updated-at', String(Date.now()));
      renderAll();
    });

    const importedSync = CloudSync && CloudSync.tryImportFromUrlHash ? CloudSync.tryImportFromUrlHash() : { imported: false };
    if (importedSync.imported) {
      updateSyncDot(navigator.onLine ? 'syncing' : 'offline');
    }

    const explicitInitTheme = importedSync.imported && importedSync.preset && importedSync.preset.theme;
    if (store.settings['random-theme-on-open'] && !explicitInitTheme) {
      const allThemes = ['theme-clay', 'theme-pixel', 'theme-notion', 'theme-cyber'];
      const candidates = allThemes.filter((t) => t !== store.currentTheme);
      const randomPick = candidates[Math.floor(Math.random() * candidates.length)];
      if (randomPick) {
        store.currentTheme = randomPick;
      }
    }

    bindGlobalEvents();
    setupDragToJarDelegation();
    setupInstallGuideBar();
    renderAll();

    if (importedSync.imported && importedSync.mode === 'init') {
      const preset = importedSync.preset || {};
      const applyLocalPreset = (alsoPush) => {
        store.applyPersonalPreset(preset);
        showToast('已载入你的个人初始化预设与配置！', { icon: 'sparkles', duration: 3400 });
        if (alsoPush && CloudSync.isConfigured()) {
          CloudSync.pushSnapshot(store.getBackupObject()).catch(() => {});
        }
      };

      if (CloudSync.isConfigured() && !preset.force) {
        showToast('检测到个人 #init 配置，正在同步云端数据...', { icon: 'sparkles', duration: 2800 });
        CloudSync.pullSnapshot()
          .then((row) => {
            store.applyBackupObject(row.payload);
            showToast('已连接云端并恢复你的最新进度', { icon: 'check-circle' });
          })
          .catch(() => {
            applyLocalPreset(true);
          });
      } else {
        applyLocalPreset(true);
      }
    } else if (importedSync.imported) {
      showToast('已导入换机云同步配置，正在拉取数据...', { icon: 'sparkles', duration: 3000 });
      CloudSync.pullSnapshot()
        .then((row) => {
          store.applyBackupObject(row.payload);
          showToast('已自动从云端同步最新数据', { icon: 'check-circle' });
        })
        .catch(() => {
          showToast('云同步配置已保存（云端暂无备份，可随时上传）', { icon: 'check-circle', duration: 3200 });
        });
    } else {
      tryAutoPullCloud();
    }

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let swReloading = false;
      if (hadController) {
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (swReloading) return;
          swReloading = true;
          window.location.reload();
        });
      }
      navigator.serviceWorker
        .register('./sw.js')
        .then((reg) => {
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
