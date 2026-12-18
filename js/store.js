(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    USER_ASSETS: 'user-assets',
    TASK_LIST: 'task-list',
    REWARD_LIST: 'reward-list',
    TRANSACTION_FLOW: 'transaction-flow',
    MILESTONE_LIST: 'milestone-list',
    APP_THEME: 'app-theme',
    APP_SETTINGS: 'app-settings',
    UNLOCKED_BADGES: 'unlocked-badges',
    BADGE_META: 'badge-meta',
    LOCAL_UPDATED_AT: 'energy-can-local-updated-at'
  };

  const DEFAULT_USER_ASSETS = {
    'total-points': 35,
    'history-earned': 35,
    'is-overdraft-active': false,
    'sealed-cans': 0,
    'sealed-history': []
  };

  const DEFAULT_TASKS = [
    {
      'task-id': 't-pushup',
      title: '俯卧撑 20 个',
      'base-score': 12,
      icon: 'dumbbell',
      'streak-days': 2,
      'last-record-time': Date.now() - 24 * 60 * 60 * 1000,
      'is-quick': true,
      unit: '个',
      'step-amount': 20,
      'total-quantity': 120
    },
    {
      'task-id': 't-001',
      title: '爬楼梯 7 层',
      'base-score': 7,
      icon: 'stairs',
      'streak-days': 2,
      'last-record-time': Date.now() - 24 * 60 * 60 * 1000,
      'is-quick': true,
      unit: '层',
      'step-amount': 7,
      'total-quantity': 28
    },
    {
      'task-id': 't-002',
      title: '专注深度工作 25 分钟',
      'base-score': 25,
      icon: 'target',
      'streak-days': 3,
      'last-record-time': Date.now() - 24 * 60 * 60 * 1000,
      'is-quick': true,
      unit: '分钟',
      'step-amount': 25,
      'total-quantity': 150
    },
    {
      'task-id': 't-003',
      title: '喝水 500ml',
      'base-score': 10,
      icon: 'droplet',
      'streak-days': 1,
      'last-record-time': Date.now() - 24 * 60 * 60 * 1000,
      'is-quick': true,
      unit: 'ml',
      'step-amount': 500,
      'total-quantity': 2500
    },
    {
      'task-id': 't-004',
      title: '跑步 / 力量训练 30 分钟',
      'base-score': 40,
      icon: 'run',
      'streak-days': 0,
      'last-record-time': null,
      'is-quick': false,
      unit: '分钟',
      'step-amount': 30,
      'total-quantity': 0
    },
    {
      'task-id': 't-005',
      title: '睡前阅读 20 分钟',
      'base-score': 18,
      icon: 'book',
      'streak-days': 0,
      'last-record-time': null,
      'is-quick': false,
      unit: '分钟',
      'step-amount': 20,
      'total-quantity': 0
    }
  ];

  const DEFAULT_MILESTONES = [
    {
      'milestone-id': 'm-pushup-1000',
      title: '累计俯卧撑 1,000 个',
      subtitle: '雕刻核心上肢力量',
      icon: 'dumbbell',
      'linked-task-id': 't-pushup',
      'current-value': 120,
      'target-value': 1000,
      unit: '个',
      'step-amount': 20,
      'completed-at': null
    },
    {
      'milestone-id': 'm-stairs-100',
      title: '累计爬楼梯 100 层',
      subtitle: '约等于徒步登顶摩天大楼',
      icon: 'stairs',
      'linked-task-id': 't-001',
      'current-value': 28,
      'target-value': 100,
      unit: '层',
      'step-amount': 7,
      'completed-at': null
    },
    {
      'milestone-id': 'm-focus-600',
      title: '累计深度专注 600 分钟',
      subtitle: '累积 10 小时高质量心流',
      icon: 'target',
      'linked-task-id': 't-002',
      'current-value': 150,
      'target-value': 600,
      unit: '分钟',
      'step-amount': 25,
      'completed-at': null
    },
    {
      'milestone-id': 'm-water-20000',
      title: '累计喝水 20,000 ml',
      subtitle: '相当于 40 瓶矿泉水',
      icon: 'droplet',
      'linked-task-id': 't-003',
      'current-value': 2500,
      'target-value': 20000,
      unit: 'ml',
      'step-amount': 500,
      'completed-at': null
    }
  ];

  const DEFAULT_REWARDS = [
    {
      'reward-id': 'r-001',
      title: '喝一杯全糖奶茶',
      'base-cost': 60,
      icon: 'boba',
      'redeem-count': 0,
      'last-redeem-time': null
    },
    {
      'reward-id': 'r-002',
      title: '畅玩游戏 / 刷剧 1 小时',
      'base-cost': 80,
      icon: 'gamepad',
      'redeem-count': 0,
      'last-redeem-time': null
    },
    {
      'reward-id': 'r-003',
      title: '吃一次芝士披萨大餐',
      'base-cost': 200,
      icon: 'pizza',
      'redeem-count': 0,
      'last-redeem-time': null
    },
    {
      'reward-id': 'r-004',
      title: '周末睡到自然醒',
      'base-cost': 120,
      icon: 'moon-bed',
      'redeem-count': 0,
      'last-redeem-time': null
    },
    {
      'reward-id': 'r-005',
      title: '买一件心仪小礼物',
      'base-cost': 350,
      icon: 'bag',
      'redeem-count': 0,
      'last-redeem-time': null
    }
  ];

  const DEFAULT_FLOW = [
    {
      'flow-id': 'f-' + (Date.now() - 3600 * 1000),
      type: 'earn',
      amount: 25,
      'ref-id': 't-002',
      title: '专注深度工作 25 分钟',
      timestamp: Date.now() - 3600 * 1000
    },
    {
      'flow-id': 'f-' + (Date.now() - 7200 * 1000),
      type: 'earn',
      amount: 10,
      'ref-id': 't-003',
      title: '喝水 500ml',
      timestamp: Date.now() - 7200 * 1000
    }
  ];

  const DEFAULT_SETTINGS = {
    'sound-enabled': true,
    'haptics-enabled': true,
    'random-theme-on-open': true
  };

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return JSON.parse(JSON.stringify(fallback));
      return JSON.parse(raw);
    } catch (_) {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn('LocalStorage 写入失败:', err);
    }
  }

  class CoreStore {
    constructor() {
      this.listeners = new Set();
      this.lastUndoSnapshot = null;
      this.autoSyncTimer = null;
      this.loadFromLocal();
    }

    loadFromLocal() {
      const hasInitialized = localStorage.getItem(STORAGE_KEYS.USER_ASSETS) !== null;
      this.userAssets = readStorage(STORAGE_KEYS.USER_ASSETS, DEFAULT_USER_ASSETS);
      if (typeof this.userAssets['sealed-cans'] !== 'number') this.userAssets['sealed-cans'] = 0;
      if (!Array.isArray(this.userAssets['sealed-history'])) this.userAssets['sealed-history'] = [];
      this.taskList = readStorage(STORAGE_KEYS.TASK_LIST, DEFAULT_TASKS);
      this.rewardList = readStorage(STORAGE_KEYS.REWARD_LIST, DEFAULT_REWARDS);
      this.transactionFlow = readStorage(STORAGE_KEYS.TRANSACTION_FLOW, DEFAULT_FLOW);
      this.milestoneList = readStorage(STORAGE_KEYS.MILESTONE_LIST, DEFAULT_MILESTONES);
      this.currentTheme = readStorage(STORAGE_KEYS.APP_THEME, 'theme-clay');
      this.settings = Object.assign({}, DEFAULT_SETTINGS, readStorage(STORAGE_KEYS.APP_SETTINGS, DEFAULT_SETTINGS));
      this.unlockedBadges = readStorage(STORAGE_KEYS.UNLOCKED_BADGES, {});
      this.badgeMeta = readStorage(STORAGE_KEYS.BADGE_META, {
        'has-cleared-debt': false,
        'has-redeemed-inflated': false,
        'visited-themes': [this.currentTheme]
      });

      let migrated = false;
      if (global.EnergyCan && global.EnergyCan.IconKit) {
        const resolve = global.EnergyCan.IconKit.resolveIconId;
        this.taskList.forEach((t) => {
          const next = resolve(t.icon, 'bolt');
          if (next !== t.icon) {
            t.icon = next;
            migrated = true;
          }
          if (typeof t['step-amount'] !== 'number') t['step-amount'] = 1;
          if (typeof t['total-quantity'] !== 'number') t['total-quantity'] = 0;
          if (!t.unit) t.unit = '次';
        });
        this.rewardList.forEach((r) => {
          const next = resolve(r.icon, 'gift');
          if (next !== r.icon) {
            r.icon = next;
            migrated = true;
          }
        });
        this.milestoneList.forEach((m) => {
          const next = resolve(m.icon, 'trophy');
          if (next !== m.icon) {
            m.icon = next;
            migrated = true;
          }
        });
      }

      if (!hasInitialized || migrated || localStorage.getItem(STORAGE_KEYS.MILESTONE_LIST) === null) {
        global.EnergyCan.Achievements.evaluateAchievements(this);
        this.saveToLocal(true);
      }
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    notify() {
      this.listeners.forEach((fn) => fn(this));
    }

    saveToLocal(skipCloud, immediateCloud) {
      writeStorage(STORAGE_KEYS.USER_ASSETS, this.userAssets);
      writeStorage(STORAGE_KEYS.TASK_LIST, this.taskList);
      writeStorage(STORAGE_KEYS.REWARD_LIST, this.rewardList);
      writeStorage(STORAGE_KEYS.TRANSACTION_FLOW, this.transactionFlow);
      writeStorage(STORAGE_KEYS.MILESTONE_LIST, this.milestoneList);
      writeStorage(STORAGE_KEYS.APP_THEME, this.currentTheme);
      writeStorage(STORAGE_KEYS.APP_SETTINGS, this.settings);
      writeStorage(STORAGE_KEYS.UNLOCKED_BADGES, this.unlockedBadges);
      writeStorage(STORAGE_KEYS.BADGE_META, this.badgeMeta);
      this.notify();

      if (!skipCloud) {
        this.scheduleAutoCloudSync(Boolean(immediateCloud));
      }
    }

    scheduleAutoCloudSync(immediate) {
      if (!global.EnergyCan || !global.EnergyCan.CloudSync) return;
      const cfg = global.EnergyCan.CloudSync.loadConfig();
      if (!cfg.autoSync || !global.EnergyCan.CloudSync.isConfigured(cfg)) return;
      clearTimeout(this.autoSyncTimer);
      if (immediate) {
        global.EnergyCan.CloudSync.pushSnapshot(this.getBackupObject()).catch(() => {});
      } else {
        this.autoSyncTimer = setTimeout(() => {
          global.EnergyCan.CloudSync.pushSnapshot(this.getBackupObject()).catch(() => {});
        }, 1200);
      }
    }

    createSnapshot() {
      return JSON.parse(
        JSON.stringify({
          userAssets: this.userAssets,
          taskList: this.taskList,
          rewardList: this.rewardList,
          transactionFlow: this.transactionFlow,
          milestoneList: this.milestoneList,
          unlockedBadges: this.unlockedBadges,
          badgeMeta: this.badgeMeta
        })
      );
    }

    undoLastAction() {
      if (!this.lastUndoSnapshot) return false;
      const snap = this.lastUndoSnapshot;
      this.userAssets = snap.userAssets;
      this.taskList = snap.taskList;
      this.rewardList = snap.rewardList;
      this.transactionFlow = snap.transactionFlow;
      this.milestoneList = snap.milestoneList || this.milestoneList;
      this.unlockedBadges = snap.unlockedBadges;
      this.badgeMeta = snap.badgeMeta;
      this.lastUndoSnapshot = null;
      this.saveToLocal();
      return true;
    }

    /** 推进关联里程碑并返回本次新达成的里程碑列表 */
    advanceMilestonesForTask(taskId, stepAmount, now) {
      const completedNow = [];
      const delta = Math.max(1, Number(stepAmount) || 1);
      this.milestoneList.forEach((m) => {
        if (m['linked-task-id'] !== taskId) return;
        const prev = Number(m['current-value']) || 0;
        const next = prev + delta;
        m['current-value'] = next;
        if (!m['completed-at'] && next >= m['target-value']) {
          m['completed-at'] = now;
          completedNow.push(m);
        }
      });
      return completedNow;
    }

    /** 独立里程碑手动 +1 步推进 */
    incrementMilestone(milestoneId, customDelta) {
      const m = this.milestoneList.find((x) => x['milestone-id'] === milestoneId);
      if (!m) return { success: false };

      this.lastUndoSnapshot = this.createSnapshot();
      const delta = Math.max(1, Number(customDelta || m['step-amount']) || 1);
      const prev = Number(m['current-value']) || 0;
      const next = prev + delta;
      m['current-value'] = next;

      // 若关联了任务，同步累加任务的 total-quantity
      if (m['linked-task-id']) {
        const task = this.taskList.find((t) => t['task-id'] === m['linked-task-id']);
        if (task) {
          task['total-quantity'] = (Number(task['total-quantity']) || 0) + delta;
        }
      }

      let newlyCompleted = false;
      if (!m['completed-at'] && next >= m['target-value']) {
        m['completed-at'] = Date.now();
        newlyCompleted = true;
      }

      this.saveToLocal();
      return { success: true, milestone: m, delta, newlyCompleted };
    }

    upsertMilestone({ milestoneId, title, subtitle, icon, linkedTaskId, currentValue, targetValue, unit, stepAmount }) {
      const cleanTitle = String(title || '').trim();
      const target = Math.max(1, Math.round(Number(targetValue) || 100));
      const current = Math.max(0, Math.round(Number(currentValue) || 0));
      const step = Math.max(1, Math.round(Number(stepAmount) || 1));
      if (!cleanTitle) return false;

      if (milestoneId) {
        const m = this.milestoneList.find((x) => x['milestone-id'] === milestoneId);
        if (!m) return false;
        m.title = cleanTitle;
        m.subtitle = String(subtitle || '').trim();
        m.icon = icon || 'trophy';
        m['linked-task-id'] = linkedTaskId || null;
        m['current-value'] = current;
        m['target-value'] = target;
        m.unit = String(unit || '次').trim() || '次';
        m['step-amount'] = step;
        m['completed-at'] = current >= target ? m['completed-at'] || Date.now() : null;
      } else {
        this.milestoneList.unshift({
          'milestone-id': 'm-' + Date.now(),
          title: cleanTitle,
          subtitle: String(subtitle || '').trim(),
          icon: icon || 'trophy',
          'linked-task-id': linkedTaskId || null,
          'current-value': current,
          'target-value': target,
          unit: String(unit || '次').trim() || '次',
          'step-amount': step,
          'completed-at': current >= target ? Date.now() : null
        });
      }
      this.saveToLocal();
      return true;
    }

    deleteMilestone(milestoneId) {
      this.milestoneList = this.milestoneList.filter((m) => m['milestone-id'] !== milestoneId);
      this.saveToLocal();
    }

    commitTask(taskId, customQty) {
      const task = this.taskList.find((t) => t['task-id'] === taskId);
      if (!task) return { success: false, msg: '找不到该任务' };

      this.lastUndoSnapshot = this.createSnapshot();

      const now = Date.now();
      const wasOverdraft = Boolean(this.userAssets['is-overdraft-active']);
      const nextStreak = global.EnergyCan.TimeFormatter.computeNextStreak(
        task['streak-days'],
        task['last-record-time'],
        now
      );

      const defaultStep = Math.max(0.1, Number(task['step-amount']) || 1);
      const parsedCustom = customQty !== undefined && customQty !== null ? Number(customQty) : null;
      const actualQty = parsedCustom && parsedCustom > 0 ? Math.round(parsedCustom * 10) / 10 : defaultStep;
      const scaledBase = Math.max(1, Math.round((actualQty / defaultStep) * (Number(task['base-score']) || 1)));

      const finalScore = global.EnergyCan.DynamicPricing.calculateStreakBonus(scaledBase, nextStreak);
      const hasBonus = finalScore > scaledBase;

      task['streak-days'] = nextStreak;
      task['last-record-time'] = now;
      task['total-quantity'] = Math.round(((Number(task['total-quantity']) || 0) + actualQty) * 10) / 10;

      this.userAssets['total-points'] += finalScore;
      this.userAssets['history-earned'] += finalScore;

      let debtCleared = false;
      if (this.userAssets['total-points'] >= 0) {
        if (wasOverdraft) {
          debtCleared = true;
          this.badgeMeta['has-cleared-debt'] = true;
        }
        this.userAssets['is-overdraft-active'] = false;
      }

      const unitLabel = task.unit || '次';
      const qtyTitle = task['allow-custom-qty'] || parsedCustom ? `${task.title} ${actualQty}${unitLabel}` : task.title;
      this.transactionFlow.unshift({
        'flow-id': 'f-' + now + '-' + Math.floor(Math.random() * 1000),
        type: 'earn',
        amount: finalScore,
        qty: actualQty,
        'ref-id': taskId,
        title: hasBonus ? `${qtyTitle}（连胜加成）` : qtyTitle,
        timestamp: now
      });

      const completedMilestones = this.advanceMilestonesForTask(taskId, actualQty, now);
      const newBadges = global.EnergyCan.Achievements.evaluateAchievements(this);
      this.saveToLocal();

      return {
        success: true,
        task,
        finalScore,
        hasBonus,
        nextStreak,
        stepAmount: actualQty,
        unit: unitLabel,
        totalQuantity: task['total-quantity'],
        debtCleared,
        newBadges,
        completedMilestones
      };
    }

    redeemReward(rewardId, allowOverdraft) {
      const reward = this.rewardList.find((r) => r['reward-id'] === rewardId);
      if (!reward) return { success: false, msg: '找不到该心愿' };

      const now = Date.now();
      const pricing = global.EnergyCan.DynamicPricing.getInflationInfo(
        reward['base-cost'],
        reward['redeem-count'],
        reward['last-redeem-time'],
        now
      );
      const actualCost = pricing.cost;

      if (!allowOverdraft && this.userAssets['total-points'] < actualCost) {
        return {
          success: false,
          needsOverdraftConfirm: true,
          actualCost,
          projectedPoints: this.userAssets['total-points'] - actualCost,
          reward
        };
      }

      this.lastUndoSnapshot = this.createSnapshot();

      const isWithinWeek =
        reward['last-redeem-time'] &&
        now - reward['last-redeem-time'] < global.EnergyCan.DynamicPricing.ONE_WEEK_MS;

      if (pricing.isInflated) {
        this.badgeMeta['has-redeemed-inflated'] = true;
      }

      this.userAssets['total-points'] -= actualCost;
      const isOverdraft = this.userAssets['total-points'] < 0;
      if (isOverdraft) {
        this.userAssets['is-overdraft-active'] = true;
      }

      reward['redeem-count'] = isWithinWeek ? (reward['redeem-count'] || 0) + 1 : 1;
      reward['last-redeem-time'] = now;

      this.transactionFlow.unshift({
        'flow-id': 'f-' + now + '-' + Math.floor(Math.random() * 1000),
        type: 'spend',
        amount: -actualCost,
        'ref-id': rewardId,
        title: pricing.isInflated
          ? `${reward.title}（通胀 +${pricing.ratePercent}%）`
          : reward.title,
        timestamp: now
      });

      const newBadges = global.EnergyCan.Achievements.evaluateAchievements(this);
      this.saveToLocal();

      return {
        success: true,
        reward,
        actualCost,
        isOverdraft,
        isInflated: pricing.isInflated,
        newBadges
      };
    }

    upsertTask({ taskId, title, baseScore, icon, isQuick, unit, stepAmount, allowCustomQty }) {
      const cleanTitle = String(title || '').trim();
      const score = Math.max(1, Math.round(Number(baseScore) || 1));
      const cleanUnit = String(unit || '次').trim() || '次';
      const step = Math.max(0.1, Math.round((Number(stepAmount) || 1) * 10) / 10);
      if (!cleanTitle) return false;

      if (taskId) {
        const target = this.taskList.find((t) => t['task-id'] === taskId);
        if (!target) return false;
        target.title = cleanTitle;
        target['base-score'] = score;
        target.icon = icon || 'bolt';
        target['is-quick'] = Boolean(isQuick);
        target.unit = cleanUnit;
        target['step-amount'] = step;
        target['allow-custom-qty'] = Boolean(allowCustomQty);
      } else {
        this.taskList.unshift({
          'task-id': 't-' + Date.now(),
          title: cleanTitle,
          'base-score': score,
          icon: icon || 'bolt',
          'streak-days': 0,
          'last-record-time': null,
          'is-quick': Boolean(isQuick),
          unit: cleanUnit,
          'step-amount': step,
          'allow-custom-qty': Boolean(allowCustomQty),
          'total-quantity': 0
        });
      }
      this.saveToLocal();
      return true;
    }

    deleteTask(taskId) {
      this.taskList = this.taskList.filter((t) => t['task-id'] !== taskId);
      this.saveToLocal();
    }

    toggleTaskQuick(taskId) {
      const target = this.taskList.find((t) => t['task-id'] === taskId);
      if (!target) return null;
      target['is-quick'] = !target['is-quick'];
      this.saveToLocal();
      return target;
    }

    /** 计算当前罐头蓄满与可封存状态（不扣除可用积分，每累计赚取 300 点可封存 1 罐） */
    getSealStatus() {
      const CAN_CAPACITY = 300;
      const historyEarned = Math.max(0, Number(this.userAssets['history-earned']) || 0);
      const sealedCans = Math.max(0, Number(this.userAssets['sealed-cans']) || 0);
      const eligibleCans = Math.floor(historyEarned / CAN_CAPACITY);
      const canSealNow = eligibleCans > sealedCans && !this.userAssets['is-overdraft-active'];
      const currentCanProgress = canSealNow ? CAN_CAPACITY : historyEarned % CAN_CAPACITY;
      const pct = Math.min(100, Math.round((currentCanProgress / CAN_CAPACITY) * 100));
      const tier = sealedCans >= 6 ? 3 : sealedCans >= 3 ? 2 : sealedCans >= 1 ? 1 : 0;
      return {
        capacity: CAN_CAPACITY,
        sealedCans,
        eligibleCans,
        canSealNow,
        currentCanProgress,
        pct,
        tier,
        sealedHistory: this.userAssets['sealed-history'] || []
      };
    }

    /** 封存满格能量罐头（保留可用积分用于心愿兑换，同时推进段位与罐头陈列架） */
    sealFullCan() {
      const status = this.getSealStatus();
      if (!status.canSealNow) return { success: false, msg: '当前罐头尚未蓄满' };
      this.lastUndoSnapshot = this.createSnapshot();
      const nextCount = status.sealedCans + 1;
      const record = {
        id: 'can-' + Date.now(),
        index: nextCount,
        theme: this.currentTheme,
        sealedAt: Date.now(),
        tier: nextCount >= 6 ? 3 : nextCount >= 3 ? 2 : 1
      };
      this.userAssets['sealed-cans'] = nextCount;
      this.userAssets['sealed-history'] = [record, ...(this.userAssets['sealed-history'] || [])].slice(0, 36);
      const newBadges = global.EnergyCan.Achievements.evaluateAchievements(this);
      this.saveToLocal();
      return { success: true, record, sealedCans: nextCount, newBadges };
    }

    upsertReward({ rewardId, title, baseCost, icon }) {
      const cleanTitle = String(title || '').trim();
      const cost = Math.max(1, Math.round(Number(baseCost) || 10));
      if (!cleanTitle) return false;

      if (rewardId) {
        const target = this.rewardList.find((r) => r['reward-id'] === rewardId);
        if (!target) return false;
        target.title = cleanTitle;
        target['base-cost'] = cost;
        target.icon = icon || 'gift';
      } else {
        this.rewardList.unshift({
          'reward-id': 'r-' + Date.now(),
          title: cleanTitle,
          'base-cost': cost,
          icon: icon || 'gift',
          'redeem-count': 0,
          'last-redeem-time': null
        });
      }
      this.saveToLocal();
      return true;
    }

    deleteReward(rewardId) {
      this.rewardList = this.rewardList.filter((r) => r['reward-id'] !== rewardId);
      this.saveToLocal();
    }

    /** 根据剩余流水重算某个任务的自然日连胜与最近打卡时间 */
    recalcTaskStreakFromFlow(task) {
      const taskId = task['task-id'];
      const records = (this.transactionFlow || [])
        .filter((f) => f.type === 'earn' && f['ref-id'] === taskId && f.timestamp)
        .sort((a, b) => a.timestamp - b.timestamp);
      if (records.length === 0) {
        task['streak-days'] = 0;
        task['last-record-time'] = null;
        return;
      }
      let streak = 0;
      let lastTs = null;
      records.forEach((rec) => {
        streak = global.EnergyCan.TimeFormatter.computeNextStreak(streak, lastTs, rec.timestamp);
        lastTs = rec.timestamp;
      });
      task['streak-days'] = streak;
      task['last-record-time'] = lastTs;
    }

    /** 删除单条流水记录并全链路回退能量、任务累计量、关联里程碑与连胜天数 */
    deleteFlowItem(flowId) {
      const idx = (this.transactionFlow || []).findIndex((f) => f['flow-id'] === flowId);
      if (idx < 0) return { success: false };

      this.lastUndoSnapshot = this.createSnapshot();
      const [removed] = this.transactionFlow.splice(idx, 1);
      const absAmt = Math.abs(Number(removed.amount) || 0);

      if (removed.type === 'earn') {
        this.userAssets['total-points'] -= absAmt;
        this.userAssets['history-earned'] = Math.max(0, (Number(this.userAssets['history-earned']) || 0) - absAmt);

        const task = removed['ref-id'] ? this.taskList.find((t) => t['task-id'] === removed['ref-id']) : null;
        if (task) {
          let rollbackQty = Number(removed.qty);
          if (!rollbackQty || rollbackQty <= 0) {
            const numMatch = String(removed.title || '').match(/(\d+(?:\.\d+)?)\s*(?:公里|km|个|层|分钟|ml|次)/i);
            if (numMatch) {
              rollbackQty = Number(numMatch[1]);
            } else {
              const base = Math.max(1, Number(task['base-score']) || 1);
              const step = Math.max(0.1, Number(task['step-amount']) || 1);
              rollbackQty = Math.round(((absAmt / base) * step) * 10) / 10;
            }
          }
          task['total-quantity'] = Math.max(0, Math.round(((Number(task['total-quantity']) || 0) - rollbackQty) * 10) / 10);

          // 同步回退关联里程碑进度
          this.milestoneList.forEach((m) => {
            if (m['linked-task-id'] !== task['task-id']) return;
            const nextVal = Math.max(0, Math.round(((Number(m['current-value']) || 0) - rollbackQty) * 10) / 10);
            m['current-value'] = nextVal;
            if (nextVal < m['target-value']) {
              m['completed-at'] = null;
            }
          });

          // 重算该任务的连胜天数与最近打卡时间
          this.recalcTaskStreakFromFlow(task);
        }
      } else if (removed.type === 'spend') {
        this.userAssets['total-points'] += absAmt;
      }

      this.userAssets['is-overdraft-active'] = this.userAssets['total-points'] < 0;
      // 删除后立即推送云端，防止用户立刻划掉 App 重开导致旧云端数据覆盖回来
      this.saveToLocal(false, true);
      return { success: true, removed, absAmt };
    }

    switchTheme(themeName) {
      if (!['theme-clay', 'theme-pixel', 'theme-notion', 'theme-cyber'].includes(themeName)) return [];
      this.currentTheme = themeName;
      const visited = new Set(this.badgeMeta['visited-themes'] || []);
      visited.add(themeName);
      this.badgeMeta['visited-themes'] = Array.from(visited);
      const newBadges = global.EnergyCan.Achievements.evaluateAchievements(this);
      this.saveToLocal();
      return newBadges;
    }

    updateSettings(partial) {
      this.settings = { ...this.settings, ...partial };
      this.saveToLocal();
    }

    getBackupObject() {
      return {
        version: '3.1',
        exportedAt: new Date().toISOString(),
        'user-assets': this.userAssets,
        'task-list': this.taskList,
        'reward-list': this.rewardList,
        'transaction-flow': this.transactionFlow,
        'milestone-list': this.milestoneList,
        'app-theme': this.currentTheme,
        'app-settings': this.settings,
        'unlocked-badges': this.unlockedBadges,
        'badge-meta': this.badgeMeta
      };
    }

    exportBackupJson() {
      return JSON.stringify(this.getBackupObject(), null, 2);
    }

    applyBackupObject(parsed) {
      if (!parsed || typeof parsed !== 'object' || !parsed['user-assets'] || !Array.isArray(parsed['task-list'])) {
        throw new Error('备份数据格式不正确');
      }
      this.userAssets = parsed['user-assets'];
      this.taskList = parsed['task-list'];
      this.rewardList = Array.isArray(parsed['reward-list']) ? parsed['reward-list'] : [];
      this.transactionFlow = Array.isArray(parsed['transaction-flow']) ? parsed['transaction-flow'] : [];
      if (Array.isArray(parsed['milestone-list'])) {
        this.milestoneList = parsed['milestone-list'];
      }
      if (parsed['app-theme']) this.currentTheme = parsed['app-theme'];
      if (parsed['app-settings']) this.settings = parsed['app-settings'];
      if (parsed['unlocked-badges']) this.unlockedBadges = parsed['unlocked-badges'];
      if (parsed['badge-meta']) this.badgeMeta = parsed['badge-meta'];
      if (global.EnergyCan && global.EnergyCan.IconKit) {
        const resolve = global.EnergyCan.IconKit.resolveIconId;
        this.taskList.forEach((t) => {
          t.icon = resolve(t.icon, 'bolt');
          if (typeof t['step-amount'] !== 'number') t['step-amount'] = 1;
          if (typeof t['total-quantity'] !== 'number') t['total-quantity'] = 0;
          if (!t.unit) t.unit = '次';
        });
        this.rewardList.forEach((r) => {
          r.icon = resolve(r.icon, 'gift');
        });
        this.milestoneList.forEach((m) => {
          m.icon = resolve(m.icon, 'trophy');
        });
      }
      this.lastUndoSnapshot = null;
      this.saveToLocal(true);
    }

    importBackupJson(rawText) {
      const parsed = JSON.parse(rawText);
      this.applyBackupObject(parsed);
    }

    /** 清零所有测试进度，保留任务/心愿/里程碑模板，从 0 正式开始 */
    startFreshClean() {
      this.lastUndoSnapshot = this.createSnapshot();
      this.userAssets = {
        'total-points': 0,
        'history-earned': 0,
        'is-overdraft-active': false,
        'sealed-cans': 0,
        'sealed-history': []
      };
      const baseTasks = this.taskList && this.taskList.length ? this.taskList : JSON.parse(JSON.stringify(DEFAULT_TASKS));
      this.taskList = baseTasks.map((t) =>
        Object.assign({}, t, {
          'streak-days': 0,
          'last-record-time': null,
          'total-quantity': 0
        })
      );
      const baseRewards = this.rewardList && this.rewardList.length ? this.rewardList : JSON.parse(JSON.stringify(DEFAULT_REWARDS));
      this.rewardList = baseRewards.map((r) =>
        Object.assign({}, r, {
          'redeem-count': 0,
          'last-redeem-time': null
        })
      );
      const baseMilestones = this.milestoneList && this.milestoneList.length ? this.milestoneList : JSON.parse(JSON.stringify(DEFAULT_MILESTONES));
      this.milestoneList = baseMilestones.map((m) =>
        Object.assign({}, m, {
          'current-value': 0,
          'completed-at': null
        })
      );
      this.transactionFlow = [];
      this.unlockedBadges = {};
      this.badgeMeta = {
        'has-cleared-debt': false,
        'has-redeemed-inflated': false,
        'visited-themes': [this.currentTheme]
      };
      this.saveToLocal();
    }

    /** 彻底清空全部数据（空白起步，零任务/零心愿/零里程碑） */
    wipeAllBlank() {
      this.lastUndoSnapshot = this.createSnapshot();
      this.userAssets = {
        'total-points': 0,
        'history-earned': 0,
        'is-overdraft-active': false,
        'sealed-cans': 0,
        'sealed-history': []
      };
      this.taskList = [];
      this.rewardList = [];
      this.milestoneList = [];
      this.transactionFlow = [];
      this.unlockedBadges = {};
      this.badgeMeta = {
        'has-cleared-debt': false,
        'has-redeemed-inflated': false,
        'visited-themes': [this.currentTheme]
      };
      this.saveToLocal();
    }

    /** 应用个人初始化预设（支持 presetName='personal' 或自定义数组/对象） */
    applyPersonalPreset({ presetName, theme, tasks, rewards, milestones, fresh } = {}) {
      this.lastUndoSnapshot = this.createSnapshot();

      if (fresh || presetName === 'personal' || presetName === 'my') {
        this.userAssets = {
          'total-points': 0,
          'history-earned': 0,
          'is-overdraft-active': false,
          'sealed-cans': 0,
          'sealed-history': []
        };
        this.transactionFlow = [];
        this.unlockedBadges = {};
        this.badgeMeta = {
          'has-cleared-debt': false,
          'has-redeemed-inflated': false,
          'visited-themes': [theme || this.currentTheme]
        };
      }

      if (theme && ['theme-clay', 'theme-pixel', 'theme-notion', 'theme-cyber'].includes(theme)) {
        this.currentTheme = theme;
      }

      // 内置个人精简预设：骑行 X 公里 + 俯卧撑 X 个 + 放纵餐 + 联动里程碑
      if ((presetName === 'personal' || presetName === 'my') && !Array.isArray(tasks)) {
        this.taskList = [
          {
            'task-id': 't-personal-bike',
            title: '骑行',
            'base-score': 10,
            icon: 'bike',
            'streak-days': 0,
            'last-record-time': null,
            'is-quick': true,
            unit: '公里',
            'step-amount': 1,
            'allow-custom-qty': true,
            'total-quantity': 0
          },
          {
            'task-id': 't-personal-pushup',
            title: '俯卧撑',
            'base-score': 10,
            icon: 'dumbbell',
            'streak-days': 0,
            'last-record-time': null,
            'is-quick': true,
            unit: '个',
            'step-amount': 20,
            'allow-custom-qty': true,
            'total-quantity': 0
          }
        ];
        this.rewardList = [
          {
            'reward-id': 'r-personal-feast',
            title: '放纵餐',
            'base-cost': 150,
            icon: 'burger',
            'redeem-count': 0,
            'last-redeem-time': null
          }
        ];
        this.milestoneList = [
          {
            'milestone-id': 'm-personal-bike-100',
            title: '累计骑行 100 公里',
            subtitle: '迎风出发，解锁百公里骑行勋章',
            icon: 'bike',
            'linked-task-id': 't-personal-bike',
            'current-value': 0,
            'target-value': 100,
            unit: '公里',
            'step-amount': 5,
            'completed-at': null
          },
          {
            'milestone-id': 'm-personal-pushup-1000',
            title: '累计俯卧撑 1,000 个',
            subtitle: '雕刻核心上肢力量',
            icon: 'dumbbell',
            'linked-task-id': 't-personal-pushup',
            'current-value': 0,
            'target-value': 1000,
            unit: '个',
            'step-amount': 20,
            'completed-at': null
          }
        ];
        this.saveToLocal(true);
        return;
      }

      if (Array.isArray(tasks) && tasks.length > 0) {
        const now = Date.now();
        this.taskList = tasks.map((item, idx) => {
          if (Array.isArray(item)) {
            return {
              'task-id': `t-init-${now}-${idx}`,
              title: String(item[0] || '充能任务').trim(),
              'base-score': Math.max(1, Math.round(Number(item[1]) || 10)),
              icon: String(item[2] || 'bolt'),
              'is-quick': item[3] !== 0 && item[3] !== false,
              'step-amount': Math.max(0.1, Number(item[4]) || 1),
              unit: String(item[5] || '次'),
              'allow-custom-qty': Boolean(item[6]),
              'streak-days': 0,
              'last-record-time': null,
              'total-quantity': 0
            };
          }
          return Object.assign(
            {
              'task-id': `t-init-${now}-${idx}`,
              title: '充能任务',
              'base-score': 10,
              icon: 'bolt',
              'is-quick': true,
              'step-amount': 1,
              unit: '次',
              'streak-days': 0,
              'last-record-time': null,
              'total-quantity': 0
            },
            item
          );
        });
      }

      if (Array.isArray(rewards) && rewards.length > 0) {
        const now = Date.now();
        this.rewardList = rewards.map((item, idx) => {
          if (Array.isArray(item)) {
            return {
              'reward-id': `r-init-${now}-${idx}`,
              title: String(item[0] || '心愿奖励').trim(),
              'base-cost': Math.max(1, Math.round(Number(item[1]) || 60)),
              icon: String(item[2] || 'gift'),
              'redeem-count': 0,
              'last-redeem-time': null
            };
          }
          return Object.assign(
            {
              'reward-id': `r-init-${now}-${idx}`,
              title: '心愿奖励',
              'base-cost': 60,
              icon: 'gift',
              'redeem-count': 0,
              'last-redeem-time': null
            },
            item
          );
        });
      }

      if (Array.isArray(milestones)) {
        const now = Date.now();
        this.milestoneList = milestones.map((item, idx) => {
          if (Array.isArray(item)) {
            return {
              'milestone-id': `m-init-${now}-${idx}`,
              title: String(item[0] || '累计目标').trim(),
              'target-value': Math.max(1, Math.round(Number(item[1]) || 100)),
              unit: String(item[2] || '次'),
              icon: String(item[3] || 'trophy'),
              subtitle: String(item[4] || ''),
              'step-amount': Math.max(1, Math.round(Number(item[5]) || 1)),
              'linked-task-id': null,
              'current-value': 0,
              'completed-at': null
            };
          }
          return Object.assign(
            {
              'milestone-id': `m-init-${now}-${idx}`,
              title: '累计目标',
              subtitle: '',
              icon: 'trophy',
              'linked-task-id': null,
              'current-value': 0,
              'target-value': 100,
              unit: '次',
              'step-amount': 1,
              'completed-at': null
            },
            item
          );
        });
      }

      this.saveToLocal(true);
    }

    /** 恢复内置演示数据 */
    resetAllData() {
      const snap = this.createSnapshot();
      Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
      this.loadFromLocal();
      this.lastUndoSnapshot = snap;
      this.notify();
    }
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.store = new CoreStore();
})(window);
