(function (global) {
  'use strict';

  /**
   * 能量罐头 (Energy Can) 统一矢量图标设计系统 (Single Source of Truth)
   * 规范遵循 Apple HIG 与现代双色图标最佳实践：
   * - 统一 24x24 光学网格，20x20 安全活区（四周 2px 留白）
   * - 统一 2px 描边粗细、圆头圆角（stroke-linecap/join="round"）
   * - 统一双层结构：柔和半透明底色层 (.ic-tone) + 清晰主线条层 (.ic-stroke)
   * - 自动适配三套主题（汽水拟物 / 复古像素 / Notion 极简），彻底告别系统 Emoji 割裂感
   */

  const ICON_DEFS = {
    // --- 品牌与导航 ---
    can: {
      tone: '#FF6B35',
      svg: '<rect class="ic-tone" x="6" y="6" width="12" height="15" rx="3.5"/><path class="ic-stroke" d="M8 3h8"/><rect class="ic-stroke" x="6" y="6" width="12" height="15" rx="3.5"/><path class="ic-stroke" d="M13 10.2l-3 3.8h2.5L11 17.8l3.2-4h-2.4z"/>'
    },
    bolt: {
      tone: '#FF6B35',
      svg: '<path class="ic-tone" d="M13 2.5L4.5 13h6.5l-1.2 8.5L19.5 11H13z"/><path class="ic-stroke" d="M13 2.5L4.5 13h6.5l-1.2 8.5L19.5 11H13z"/>'
    },
    gift: {
      tone: '#EC4899',
      svg: '<rect class="ic-tone" x="4" y="10" width="16" height="10" rx="2"/><rect class="ic-stroke" x="3.5" y="7" width="17" height="4" rx="1.2"/><path class="ic-stroke" d="M5 11v7.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V11M12 7v13M12 7H8.8a2 2 0 110-4c2.1 0 3.2 4 3.2 4zm0 0h3.2a2 2 0 100-4C13.1 3 12 7 12 7z"/>'
    },
    chart: {
      tone: '#0EA5E9',
      svg: '<rect class="ic-tone" x="4" y="13" width="4" height="7" rx="1.2"/><rect class="ic-tone" x="10" y="9" width="4" height="11" rx="1.2"/><rect class="ic-tone" x="16" y="5" width="4" height="15" rx="1.2"/><path class="ic-stroke" d="M4 20h16M6 20v-7M12 20V9M18 20V5"/>'
    },
    trophy: {
      tone: '#F59E0B',
      svg: '<path class="ic-tone" d="M7 4h10v5a5 5 0 01-10 0V4z"/><path class="ic-stroke" d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H4.5a1.5 1.5 0 000 3H7M17 6h2.5a1.5 1.5 0 010 3H17M12 14v4M8.5 20h7"/>'
    },
    settings: {
      tone: '#64748B',
      svg: '<circle class="ic-tone" cx="12" cy="12" r="3.5"/><circle class="ic-stroke" cx="12" cy="12" r="3"/><path class="ic-stroke" d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 010 4h-.09c-.66 0-1.25.4-1.51 1z"/>'
    },

    // --- 主题图标 ---
    'theme-clay': {
      tone: '#00C2D1',
      svg: '<circle class="ic-tone" cx="10.5" cy="13.5" r="5.5"/><circle class="ic-stroke" cx="10.5" cy="13.5" r="5.5"/><circle class="ic-tone" cx="17.5" cy="7.5" r="2.8"/><circle class="ic-stroke" cx="17.5" cy="7.5" r="2.8"/><path class="ic-stroke" d="M8.5 11.8a2.2 2.2 0 012-1.3"/>'
    },
    'theme-pixel': {
      tone: '#22C55E',
      svg: '<rect class="ic-tone" x="4" y="7" width="16" height="10" rx="2"/><rect class="ic-stroke" x="4" y="7" width="16" height="10" rx="2"/><path class="ic-stroke" d="M8 12h4M10 10v4M15.5 11h.01M17.5 13h.01"/>'
    },
    'theme-notion': {
      tone: '#6B7280',
      svg: '<rect class="ic-tone" x="5" y="3.5" width="14" height="17" rx="2"/><rect class="ic-stroke" x="5" y="3.5" width="14" height="17" rx="2"/><path class="ic-stroke" d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h4.5"/>'
    },
    'theme-cyber': {
      tone: '#00F5D4',
      svg: '<path class="ic-tone" d="M17.5 14.5A6.5 6.5 0 019.5 6.5a6.5 6.5 0 108 8z"/><path class="ic-stroke" d="M17.5 14.5A6.5 6.5 0 019.5 6.5a6.5 6.5 0 108 8zM16 4.5v3M14.5 6h3"/>'
    },

    // --- 状态与系统微图标 ---
    flame: {
      tone: '#F97316',
      svg: '<path class="ic-tone" d="M12 3c.5 3.2-3 4.8-3 8.2a4.5 4.5 0 009 0c0-2.6-1.6-4.7-3-6.2-.2 1.4-1.1 2.2-2 2.5.4-1.6-.2-3.4-1-4.5z"/><path class="ic-stroke" d="M12 3c.5 3.2-3 4.8-3 8.2a4.5 4.5 0 009 0c0-2.6-1.6-4.7-3-6.2-.2 1.4-1.1 2.2-2 2.5.4-1.6-.2-3.4-1-4.5z"/>'
    },
    'trend-up': {
      tone: '#EF4444',
      svg: '<path class="ic-tone" d="M3.5 17l5.5-5.5 4 4L20.5 8v10.5h-17z"/><path class="ic-stroke" d="M3.5 17l5.5-5.5 4 4L20.5 8M15.5 8h5v5"/>'
    },
    'check-circle': {
      tone: '#10B981',
      svg: '<circle class="ic-tone" cx="12" cy="12" r="8.5"/><circle class="ic-stroke" cx="12" cy="12" r="8.5"/><path class="ic-stroke" d="M8.5 12.3l2.3 2.3 4.8-5"/>'
    },
    alert: {
      tone: '#E63946',
      svg: '<path class="ic-tone" d="M12 3.8L20.2 19H3.8L12 3.8z"/><path class="ic-stroke" d="M10.4 4.8L3.4 17.2A1.8 1.8 0 005 20h14a1.8 1.8 0 001.6-2.8L13.6 4.8a1.8 1.8 0 00-3.2 0zM12 9.5v4M12 16.5h.01"/>'
    },
    sparkles: {
      tone: '#F59E0B',
      svg: '<path class="ic-tone" d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path class="ic-stroke" d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'
    },
    crown: {
      tone: '#EAB308',
      svg: '<path class="ic-tone" d="M3.5 17.5L5 7.5l4.5 4 2.5-5 2.5 5 4.5-4 1.5 10z"/><path class="ic-stroke" d="M3.5 17.5L5 7.5l4.5 4 2.5-5 2.5 5 4.5-4 1.5 10zM4 20h16"/>'
    },
    battery: {
      tone: '#10B981',
      svg: '<rect class="ic-tone" x="3.5" y="7" width="15" height="10" rx="2"/><rect class="ic-stroke" x="3.5" y="7" width="15" height="10" rx="2"/><path class="ic-stroke" d="M20.5 10v4M7.5 10.5v3M11 10.5v3M14.5 10.5v3"/>'
    },
    'zap-burst': {
      tone: '#FF6B35',
      svg: '<circle class="ic-tone" cx="12" cy="12" r="8.5"/><path class="ic-stroke" d="M12.8 5.5L8 12.5h4l-.8 6 4.8-7h-4z"/>'
    },
    star: {
      tone: '#F59E0B',
      svg: '<path class="ic-tone" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.2 5.9-.9z"/><path class="ic-stroke" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.2 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.2 5.9-.9z"/>'
    },
    'shield-check': {
      tone: '#10B981',
      svg: '<path class="ic-tone" d="M12 3l7 3v5.5c0 4.6-3 7.8-7 9.5-4-1.7-7-4.9-7-9.5V6l7-3z"/><path class="ic-stroke" d="M12 3l7 3v5.5c0 4.6-3 7.8-7 9.5-4-1.7-7-4.9-7-9.5V6l7-3zM9 12l2 2 4-4"/>'
    },
    palette: {
      tone: '#8B5CF6',
      svg: '<path class="ic-tone" d="M12 3.5a8.5 8.5 0 100 17 1.8 1.8 0 001.5-2.8 1.7 1.7 0 011.4-2.7h2.1A3.5 3.5 0 0020.5 11.5 8.5 8.5 0 0012 3.5z"/><path class="ic-stroke" d="M12 3.5a8.5 8.5 0 100 17 1.8 1.8 0 001.5-2.8 1.7 1.7 0 011.4-2.7h2.1A3.5 3.5 0 0020.5 11.5 8.5 8.5 0 0012 3.5zM8 10.5h.01M11.5 8h.01M15.5 9.5h.01M8.5 14.5h.01"/>'
    },
    volume: {
      tone: '#0EA5E9',
      svg: '<path class="ic-tone" d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5z"/><path class="ic-stroke" d="M4.5 9.5H8l4.5-3.8v12.6L8 14.5H4.5a1 1 0 01-1-1v-3a1 1 0 011-1zM16 9.2a4 4 0 010 5.6M18.6 6.8a7.4 7.4 0 010 10.4"/>'
    },
    vibrate: {
      tone: '#6366F1',
      svg: '<rect class="ic-tone" x="7.5" y="4.5" width="9" height="15" rx="2"/><rect class="ic-stroke" x="7.5" y="4.5" width="9" height="15" rx="2"/><path class="ic-stroke" d="M4.5 8.5v7M19.5 8.5v7M11 16.5h2"/>'
    },
    upload: {
      tone: '#0EA5E9',
      svg: '<path class="ic-tone" d="M5 15h14v4H5z"/><path class="ic-stroke" d="M12 15V4.5M8 8.5l4-4 4 4M4.5 15.5v2.5a1.5 1.5 0 001.5 1.5h12a1.5 1.5 0 001.5-1.5v-2.5"/>'
    },
    download: {
      tone: '#10B981',
      svg: '<path class="ic-tone" d="M5 15h14v4H5z"/><path class="ic-stroke" d="M12 4.5V15M8 11l4 4 4-4M4.5 15.5v2.5a1.5 1.5 0 001.5 1.5h12a1.5 1.5 0 001.5-1.5v-2.5"/>'
    },
    phone: {
      tone: '#FF6B35',
      svg: '<rect class="ic-tone" x="6.5" y="3" width="11" height="18" rx="2.5"/><rect class="ic-stroke" x="6.5" y="3" width="11" height="18" rx="2.5"/><path class="ic-stroke" d="M10.5 6h3M11.5 18h1"/>'
    },
    sprout: {
      tone: '#10B981',
      svg: '<path class="ic-tone" d="M12 14c0-4.5 3-7 7-7 0 4-2.5 7-7 7zm0 0c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6z"/><path class="ic-stroke" d="M12 20v-9M12 14c0-4.5 3-7 7-7 0 4-2.5 7-7 7zm0 0c0-3.5-2.5-6-6-6 0 3.5 2.5 6 6 6z"/>'
    },
    ledger: {
      tone: '#6366F1',
      svg: '<rect class="ic-tone" x="5" y="3.5" width="14" height="17" rx="2.2"/><rect class="ic-stroke" x="5" y="3.5" width="14" height="17" rx="2.2"/><path class="ic-stroke" d="M8.5 8h7M8.5 12h7M8.5 16h4"/>'
    },

    // --- 12 个充能任务专属图标 ---
    stairs: {
      tone: '#0EA5E9',
      svg: '<path class="ic-tone" d="M4 20v-4h4v-4h4V8h4V4h4v16z"/><path class="ic-stroke" d="M4 19h4v-4h4v-4h4V7h4"/>'
    },
    target: {
      tone: '#FF6B35',
      svg: '<circle class="ic-tone" cx="12" cy="12" r="8"/><circle class="ic-stroke" cx="12" cy="12" r="8"/><circle class="ic-stroke" cx="12" cy="12" r="4"/><circle class="ic-stroke" cx="12" cy="12" r="1"/>'
    },
    droplet: {
      tone: '#06B6D4',
      svg: '<path class="ic-tone" d="M12 3.5S6 10 6 14.2a6 6 0 0012 0C18 10 12 3.5 12 3.5z"/><path class="ic-stroke" d="M12 3.5S6 10 6 14.2a6 6 0 0012 0C18 10 12 3.5 12 3.5zM9.5 14.5a2.6 2.6 0 002.5 2.5"/>'
    },
    bike: {
      tone: '#0EA5E9',
      svg: '<circle class="ic-tone" cx="6.5" cy="16.5" r="3.5"/><circle class="ic-tone" cx="17.5" cy="16.5" r="3.5"/><circle class="ic-stroke" cx="6.5" cy="16.5" r="3.5"/><circle class="ic-stroke" cx="17.5" cy="16.5" r="3.5"/><path class="ic-stroke" d="M6.5 16.5L10 9.5h4.5l3 7M10 9.5L8 6.5h2.2M12 16.5l-2-4.5h5.2"/>'
    },
    run: {
      tone: '#10B981',
      svg: '<circle class="ic-tone" cx="15" cy="5.5" r="2"/><circle class="ic-stroke" cx="15" cy="5.5" r="2"/><path class="ic-stroke" d="M7 10.5l3.5-1.5 3.5 2 3-1.5M12 11l-2 4.5 3.5 2.5-1 3M10 15.5l-4 2"/>'
    },
    book: {
      tone: '#6366F1',
      svg: '<path class="ic-tone" d="M4 6a2.5 2.5 0 012.5-2.5H12v16H6.5A2.5 2.5 0 014 17V6zm16 0a2.5 2.5 0 00-2.5-2.5H12v16h5.5A2.5 2.5 0 0020 17V6z"/><path class="ic-stroke" d="M4 6a2.5 2.5 0 012.5-2.5H12v16H6.5A2.5 2.5 0 014 17V6zm16 0a2.5 2.5 0 00-2.5-2.5H12v16h5.5A2.5 2.5 0 0020 17V6z"/>'
    },
    sunrise: {
      tone: '#F59E0B',
      svg: '<path class="ic-tone" d="M7.5 16a4.5 4.5 0 019 0z"/><path class="ic-stroke" d="M3.5 16h17M7.5 16a4.5 4.5 0 019 0M12 5v3M5.8 9.2l2 2M18.2 9.2l-2 2M6 19.5h12"/>'
    },
    meditate: {
      tone: '#8B5CF6',
      svg: '<circle class="ic-tone" cx="12" cy="6" r="2.2"/><path class="ic-tone" d="M6 17c1.5-2.5 3.5-4 6-4s4.5 1.5 6 4z"/><circle class="ic-stroke" cx="12" cy="6" r="2.2"/><path class="ic-stroke" d="M12 10v4M7.5 13l4.5-2 4.5 2M5.5 18.5c2-1.5 4.2-2 6.5-2s4.5.5 6.5 2"/>'
    },
    dumbbell: {
      tone: '#EF4444',
      svg: '<rect class="ic-tone" x="4" y="8" width="3" height="8" rx="1"/><rect class="ic-tone" x="17" y="8" width="3" height="8" rx="1"/><path class="ic-stroke" d="M7 12h10M4.5 8.5h2.5v7H4.5a1 1 0 01-1-1v-5a1 1 0 011-1zm12.5 0h2.5a1 1 0 011 1v5a1 1 0 01-1 1H17v-7z"/>'
    },
    salad: {
      tone: '#22C55E',
      svg: '<path class="ic-tone" d="M4.5 12h15a7.5 7.5 0 01-15 0z"/><path class="ic-stroke" d="M4.5 12h15a7.5 7.5 0 01-15 0zM8 12c0-2.5 1.8-4.5 4-4.5s4 2 4 4.5M12 7.5V5M9 19.5h6"/>'
    },
    laptop: {
      tone: '#3B82F6',
      svg: '<rect class="ic-tone" x="5" y="5.5" width="14" height="10" rx="1.8"/><rect class="ic-stroke" x="5" y="5.5" width="14" height="10" rx="1.8"/><path class="ic-stroke" d="M3 18.5h18"/>'
    },
    broom: {
      tone: '#14B8A6',
      svg: '<path class="ic-tone" d="M6 15l5-3 6 4-3.5 4.5-7.5-1.5z"/><path class="ic-stroke" d="M15.5 4.5l-4.5 7.5M6 15l5-3 6 4-3.5 4.5-7.5-1.5z"/>'
    },
    music: {
      tone: '#EC4899',
      svg: '<circle class="ic-tone" cx="7.5" cy="17.5" r="2.5"/><circle class="ic-tone" cx="16.5" cy="15.5" r="2.5"/><path class="ic-stroke" d="M10 17.5V6.5l9-2v11M10 10.5l9-2"/><circle class="ic-stroke" cx="7.5" cy="17.5" r="2.5"/><circle class="ic-stroke" cx="16.5" cy="15.5" r="2.5"/>'
    },

    // --- 12 个心愿奖励专属图标 ---
    boba: {
      tone: '#F59E0B',
      svg: '<path class="ic-tone" d="M7 9h10l-1.2 10.5a1.5 1.5 0 01-1.5 1.3H9.7a1.5 1.5 0 01-1.5-1.3L7 9z"/><path class="ic-stroke" d="M6 9h12M7.2 9l1.1 10.2a1.5 1.5 0 001.5 1.3h4.4a1.5 1.5 0 001.5-1.3L16.8 9M12 9l1.5-5.5M10 16.5h.01M13 17.5h.01M14.5 15h.01"/>'
    },
    gamepad: {
      tone: '#8B5CF6',
      svg: '<path class="ic-tone" d="M6.5 8h11a4 4 0 013.9 4.8l-.6 2.8a2.5 2.5 0 01-4.3 1.1L14.5 15h-5l-2 1.7a2.5 2.5 0 01-4.3-1.1l-.6-2.8A4 4 0 016.5 8z"/><path class="ic-stroke" d="M6.5 8h11a4 4 0 013.9 4.8l-.6 2.8a2.5 2.5 0 01-4.3 1.1L14.5 15h-5l-2 1.7a2.5 2.5 0 01-4.3-1.1l-.6-2.8A4 4 0 016.5 8zM7.5 11.5h3M9 10v3M15.5 11h.01M17 12.5h.01"/>'
    },
    pizza: {
      tone: '#FF6B35',
      svg: '<path class="ic-tone" d="M12 4L4.5 19.5c4.5 1.3 10.5 1.3 15 0L12 4z"/><path class="ic-stroke" d="M12 4L4.5 19.5c4.5 1.3 10.5 1.3 15 0L12 4zM11 11.5h.01M13.8 14.8h.01M9.6 15.8h.01"/>'
    },
    'moon-bed': {
      tone: '#6366F1',
      svg: '<path class="ic-tone" d="M16.5 15.5A6.5 6.5 0 018.5 7.5a6.5 6.5 0 108 8z"/><path class="ic-stroke" d="M17.5 14.5A6.5 6.5 0 019.5 6.5a6.5 6.5 0 108 8zM15.5 5.5h3l-3 3h3"/>'
    },
    bag: {
      tone: '#EC4899',
      svg: '<path class="ic-tone" d="M5.5 8.5h13l1 10.5a1.5 1.5 0 01-1.5 1.5H6a1.5 1.5 0 01-1.5-1.5l1-10.5z"/><path class="ic-stroke" d="M5.5 8.5h13l1 10.5a1.5 1.5 0 01-1.5 1.5H6a1.5 1.5 0 01-1.5-1.5l1-10.5zM9 8.5V6.5a3 3 0 016 0v2"/>'
    },
    cake: {
      tone: '#F43F5E',
      svg: '<rect class="ic-tone" x="4.5" y="11" width="15" height="9" rx="2"/><path class="ic-stroke" d="M4.5 11h15v7a2 2 0 01-2 2h-11a2 2 0 01-2-2v-7zM4.5 14.5c2 1.2 3.5-1.2 5 0s3.5-1.2 5 0 3.5-1.2 5 0M12 11V7.5M12 4.5c.8 1 .8 2 0 2.5-.8-.5-.8-1.5 0-2.5z"/>'
    },
    film: {
      tone: '#0EA5E9',
      svg: '<rect class="ic-tone" x="4" y="5" width="16" height="14" rx="2.2"/><rect class="ic-stroke" x="4" y="5" width="16" height="14" rx="2.2"/><path class="ic-stroke" d="M8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4"/>'
    },
    burger: {
      tone: '#F97316',
      svg: '<path class="ic-tone" d="M4.5 11a7.5 6 0 0115 0z"/><rect class="ic-tone" x="4.5" y="15.5" width="15" height="3.5" rx="1.5"/><path class="ic-stroke" d="M4.5 11a7.5 6 0 0115 0H4.5zM3.5 14h17M5 17h14a1.5 1.5 0 01-1.5 2h-11A1.5 1.5 0 015 17z"/>'
    },
    coffee: {
      tone: '#B45309',
      svg: '<path class="ic-tone" d="M5 9h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4V9z"/><path class="ic-stroke" d="M5 9h11v6a4 4 0 01-4 4H9a4 4 0 01-4-4V9zM16 10h2a2.2 2.2 0 010 4.4h-2M8 5.5v1.2M12 4.5v2.2"/>'
    },
    headphones: {
      tone: '#6366F1',
      svg: '<rect class="ic-tone" x="4" y="13" width="4" height="6.5" rx="1.8"/><rect class="ic-tone" x="16" y="13" width="4" height="6.5" rx="1.8"/><path class="ic-stroke" d="M4 15v-3a8 8 0 0116 0v3M4 14.5A1.5 1.5 0 015.5 13H7a1 1 0 011 1v4.5a1 1 0 01-1 1H5.5A1.5 1.5 0 014 18v-3.5zm12-.5a1 1 0 011-1h1.5a1.5 1.5 0 011.5 1.5V18a1.5 1.5 0 01-1.5 1.5H17a1 1 0 01-1-1V14z"/>'
    },
    plane: {
      tone: '#0EA5E9',
      svg: '<path class="ic-tone" d="M20 4L3.5 10.5l6.5 2.8 2.8 6.5L20 4z"/><path class="ic-stroke" d="M20 4L3.5 10.5l6.5 2.8 2.8 6.5L20 4zM10 13.3L19.5 4.5"/>'
    },
    icecream: {
      tone: '#EC4899',
      svg: '<path class="ic-tone" d="M8 10a4 4 0 118 0z"/><path class="ic-stroke" d="M8 10.5a4 4 0 118 0M7.5 10.5h9l-4.5 10-4.5-10z"/>'
    }
  };

  // 兼容旧版 LocalStorage 中可能残留的 Emoji，自动无缝映射为新矢量图标 ID
  const EMOJI_FALLBACK_MAP = {
    '🚶‍♂️': 'stairs',
    '🎯': 'target',
    '💧': 'droplet',
    '🏃‍♀️': 'run',
    '📖': 'book',
    '🌅': 'sunrise',
    '🧘‍♂️': 'meditate',
    '💪': 'dumbbell',
    '🥗': 'salad',
    '💻': 'laptop',
    '🧹': 'broom',
    '🎹': 'music',
    '🧋': 'boba',
    '🎮': 'gamepad',
    '🍕': 'pizza',
    '🛌': 'moon-bed',
    '🛍️': 'bag',
    '🍰': 'cake',
    '🎬': 'film',
    '🍔': 'burger',
    '☕': 'coffee',
    '🎧': 'headphones',
    '✈️': 'plane',
    '🍦': 'icecream',
    '⚡': 'bolt',
    '🎁': 'gift',
    '🥫': 'can',
    '🔥': 'flame',
    '🏆': 'trophy',
    '👑': 'crown',
    '🔋': 'battery',
    '💥': 'zap-burst',
    '🌟': 'star',
    '🛡️': 'shield-check',
    '📈': 'trend-up',
    '🎨': 'palette'
  };

  const TASK_ICON_IDS = [
    'bike', 'dumbbell', 'stairs', 'target', 'droplet', 'run',
    'book', 'sunrise', 'meditate', 'salad', 'laptop', 'broom', 'music'
  ];

  const REWARD_ICON_IDS = [
    'boba', 'gamepad', 'pizza', 'moon-bed', 'bag', 'cake',
    'film', 'burger', 'coffee', 'headphones', 'plane', 'icecream'
  ];

  function resolveIconId(raw, fallback) {
    if (raw && ICON_DEFS[raw]) return raw;
    if (raw && EMOJI_FALLBACK_MAP[raw]) return EMOJI_FALLBACK_MAP[raw];
    return fallback || 'bolt';
  }

  /**
   * 渲染统一矢量图标
   * @param {string} name 图标 ID 或兼容旧 Emoji
   * @param {object} [opts] { size, className, colored }
   */
  function renderIcon(name, opts) {
    const options = opts || {};
    const id = resolveIconId(name, options.fallback);
    const def = ICON_DEFS[id] || ICON_DEFS.bolt;
    const size = options.size || 22;
    const cls = ['ui-icon', options.colored ? 'is-colored' : '', options.className || '']
      .filter(Boolean)
      .join(' ');
    const style = options.colored ? `style="--ic-color:${def.tone};"` : '';
    return `<svg class="${cls}" ${style} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${def.svg}</svg>`;
  }

  global.EnergyCan = global.EnergyCan || {};
  global.EnergyCan.IconKit = {
    ICON_DEFS,
    TASK_ICON_IDS,
    REWARD_ICON_IDS,
    resolveIconId,
    renderIcon
  };
})(window);
