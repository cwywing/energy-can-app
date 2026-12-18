(function (global) {
  'use strict';

  /**
   * 成就徽章定义（全部使用统一矢量图标 ID，风格 100% 一致）
   */
  const BADGE_DEFINITIONS = [
    {
      id: 'first-spark',
      icon: 'bolt',
      name: '初次充能',
      desc: '完成第 1 次能量打卡',
      target: 1,
      progress: (ctx) => Math.min(1, ctx.earnCount)
    },
    {
      id: 'streak-3',
      icon: 'flame',
      name: '三日连击',
      desc: '任意任务连续打卡 3 天（激活 +10% 加成）',
      target: 3,
      progress: (ctx) => Math.min(3, ctx.bestStreak)
    },
    {
      id: 'streak-7',
      icon: 'trophy',
      name: '一周常胜',
      desc: '任意任务连续打卡达到 7 天',
      target: 7,
      progress: (ctx) => Math.min(7, ctx.bestStreak)
    },
    {
      id: 'streak-21',
      icon: 'crown',
      name: '习惯大师',
      desc: '任意任务连续打卡达到 21 天',
      target: 21,
      progress: (ctx) => Math.min(21, ctx.bestStreak)
    },
    {
      id: 'energy-100',
      icon: 'battery',
      name: '百点蓄能',
      desc: '历史累计赚取达到 100 能量',
      target: 100,
      progress: (ctx) => Math.min(100, ctx.historyEarned)
    },
    {
      id: 'energy-500',
      icon: 'zap-burst',
      name: '高能满格',
      desc: '历史累计赚取达到 500 能量',
      target: 500,
      progress: (ctx) => Math.min(500, ctx.historyEarned)
    },
    {
      id: 'energy-2000',
      icon: 'star',
      name: '超级电站',
      desc: '历史累计赚取达到 2000 能量',
      target: 2000,
      progress: (ctx) => Math.min(2000, ctx.historyEarned)
    },
    {
      id: 'first-treat',
      icon: 'pizza',
      name: '犒劳自己',
      desc: '首次兑换 1 次放纵心愿',
      target: 1,
      progress: (ctx) => Math.min(1, ctx.spendCount)
    },
    {
      id: 'debt-free',
      icon: 'shield-check',
      name: '东山再起',
      desc: '从透支负债状态成功还清能量回到正数',
      target: 1,
      progress: (ctx) => (ctx.hasClearedDebt ? 1 : 0)
    },
    {
      id: 'inflation-fighter',
      icon: 'trend-up',
      name: '通胀猎手',
      desc: '在心愿触发通胀涨价时完成 1 次兑换',
      target: 1,
      progress: (ctx) => (ctx.hasRedeemedInflated ? 1 : 0)
    },
    {
      id: 'theme-explorer',
      icon: 'palette',
      name: '风格玩家',
      desc: '体验切换过全部 4 套主题风格',
      target: 4,
      progress: (ctx) => Math.min(4, ctx.visitedThemesCount)
    },
    {
      id: 'can-collector',
      icon: 'can',
      name: '封罐收藏家',
      desc: '蓄满能量并首次封存 1 罐满格能量罐头',
      target: 1,
      progress: (ctx) => Math.min(1, ctx.sealedCans)
    }
  ];

  function buildContext(state) {
    const flow = state.transactionFlow || [];
    const earnCount = flow.filter((f) => f.type === 'earn').length;
    const spendCount = flow.filter((f) => f.type === 'spend').length;
    const bestStreak = (state.taskList || []).reduce((max, t) => {
      return Math.max(max, Number(t['streak-days']) || 0);
    }, 0);
    const meta = state.badgeMeta || {};
    return {
      earnCount,
      spendCount,
      bestStreak,
      historyEarned: Number(state.userAssets['history-earned']) || 0,
      sealedCans: Number(state.userAssets['sealed-cans']) || 0,
      hasClearedDebt: Boolean(meta['has-cleared-debt']),
      hasRedeemedInflated: Boolean(meta['has-redeemed-inflated']),
      visitedThemesCount: (meta['visited-themes'] || ['theme-clay']).length
    };
  }

  function evaluateAchievements(state) {
    const ctx = buildContext(state);
    const unlockedMap = state.unlockedBadges || {};
    const newlyUnlocked = [];

    BADGE_DEFINITIONS.forEach((badge) => {
      if (unlockedMap[badge.id]) return;
      const current = badge.progress(ctx);
      if (current >= badge.target) {
        unlockedMap[badge.id] = Date.now();
        newlyUnlocked.push(badge);
      }
    });

    return newlyUnlocked;
  }

  function getBadgeDisplayList(state) {
    const ctx = buildContext(state);
    const unlockedMap = state.unlockedBadges || {};
    return BADGE_DEFINITIONS.map((badge) => {
      const unlockedAt = unlockedMap[badge.id] || null;
      const current = unlockedAt ? badge.target : badge.progress(ctx);
      return {
        ...badge,
        unlocked: Boolean(unlockedAt),
        unlockedAt,
        current,
        percent: Math.min(100, Math.round((current / badge.target) * 100))
      };
    });
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.Achievements = {
    BADGE_DEFINITIONS,
    evaluateAchievements,
    getBadgeDisplayList
  };
})(window);
