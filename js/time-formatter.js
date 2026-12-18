(function (global) {
  'use strict';

  const DAY_MS = 24 * 60 * 60 * 1000;

  /**
   * 获取指定时间戳所在本地自然日 00:00:00 的时间戳
   */
  function getStartOfDay(ts) {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }

  /**
   * 计算两个时间戳相差的自然天数（tsB - tsA）
   */
  function getCalendarDayDiff(tsA, tsB) {
    return Math.round((getStartOfDay(tsB) - getStartOfDay(tsA)) / DAY_MS);
  }

  /**
   * 自然日连续打卡天数更新算法：
   * - 首次打卡：streak = 1
   * - 同一天重复打卡：保持当前 streak 不变（依然正常给分）
   * - 昨天打过卡：streak + 1
   * - 中断超过 1 天：重置为 1
   */
  function computeNextStreak(currentStreak, lastRecordTime, nowTs) {
    const now = nowTs || Date.now();
    if (!lastRecordTime) return 1;
    const diff = getCalendarDayDiff(lastRecordTime, now);
    if (diff <= 0) return Math.max(1, currentStreak || 1);
    if (diff === 1) return (currentStreak || 0) + 1;
    return 1;
  }

  /**
   * 获取当前仍然有效的展示连胜天数（如果超过 1 天未打卡则显示 0）
   */
  function getEffectiveStreak(currentStreak, lastRecordTime, nowTs) {
    if (!lastRecordTime || !currentStreak) return 0;
    const diff = getCalendarDayDiff(lastRecordTime, nowTs || Date.now());
    return diff <= 1 ? currentStreak : 0;
  }

  /**
   * 判断时间戳是否为今天
   */
  function isToday(ts) {
    if (!ts) return false;
    return getCalendarDayDiff(ts, Date.now()) === 0;
  }

  /**
   * 格式化时间 HH:MM
   */
  function formatClock(ts) {
    const d = new Date(ts);
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  /**
   * 格式化日期分组标题（今天 / 昨天 / MM月DD日）
   */
  function formatDateGroup(ts) {
    const diff = getCalendarDayDiff(ts, Date.now());
    if (diff === 0) return '今天';
    if (diff === 1) return '昨天';
    const d = new Date(ts);
    const year = d.getFullYear();
    const nowYear = new Date().getFullYear();
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    return year === nowYear ? md : `${year}年${md}`;
  }

  /**
   * 格式化相对时间（刚刚 / X分钟前 / 今天 HH:MM）
   */
  function formatRelative(ts) {
    if (!ts) return '尚未打卡';
    const diffMs = Date.now() - ts;
    if (diffMs < 60 * 1000) return '刚刚';
    if (diffMs < 60 * 60 * 1000) return `${Math.floor(diffMs / 60000)} 分钟前`;
    if (isToday(ts)) return `今天 ${formatClock(ts)}`;
    const dayDiff = getCalendarDayDiff(ts, Date.now());
    if (dayDiff === 1) return `昨天 ${formatClock(ts)}`;
    return `${formatDateGroup(ts)} ${formatClock(ts)}`;
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.TimeFormatter = {
    DAY_MS,
    getStartOfDay,
    getCalendarDayDiff,
    computeNextStreak,
    getEffectiveStreak,
    isToday,
    formatClock,
    formatDateGroup,
    formatRelative
  };
})(window);
