(function (global) {
  'use strict';

  const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

  /**
   * 计算放纵项的动态价格（通货膨胀机制）
   * 规则：一周内每多兑换一次，价格上浮 20%；超过一周未兑换，价格重置回落
   */
  function calculateDynamicCost(baseCost, redeemCount, lastRedeemTime, nowTs) {
    if (!redeemCount || redeemCount <= 0 || !lastRedeemTime) {
      return baseCost;
    }
    const now = nowTs || Date.now();
    if (now - lastRedeemTime < ONE_WEEK_MS) {
      const inflationRate = 1 + 0.2 * redeemCount;
      return Math.floor(baseCost * inflationRate);
    }
    return baseCost;
  }

  /**
   * 获取通胀详情（供 UI 展示涨价百分比与回落倒计时）
   */
  function getInflationInfo(baseCost, redeemCount, lastRedeemTime, nowTs) {
    const now = nowTs || Date.now();
    const cost = calculateDynamicCost(baseCost, redeemCount, lastRedeemTime, now);
    const isInflated = cost > baseCost;
    const ratePercent = isInflated ? Math.round(((cost - baseCost) / baseCost) * 100) : 0;
    const remainingMs = isInflated ? Math.max(0, ONE_WEEK_MS - (now - lastRedeemTime)) : 0;
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    return {
      cost,
      baseCost,
      isInflated,
      ratePercent,
      remainingDays
    };
  }

  /**
   * 计算任务的连胜加成
   * 规则：连续打卡满 3 天及以上，获得的能量额外增加 10%（低分任务至少 +1，确保每次连胜都有正反馈）
   */
  function calculateStreakBonus(baseScore, streakDays) {
    if (streakDays >= 3) {
      return Math.max(baseScore + 1, Math.ceil(baseScore * 1.1));
    }
    return baseScore;
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.DynamicPricing = {
    ONE_WEEK_MS,
    calculateDynamicCost,
    getInflationInfo,
    calculateStreakBonus
  };
})(window);
