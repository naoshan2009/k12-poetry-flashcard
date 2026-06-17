// ==================== SRS ENGINE ====================
// 间隔重复算法 - SM-2实现

const SRS = {
  // 默认ease factor
  DEFAULT_EASE: 2.5,

  // 最小ease factor
  MIN_EASE: 1.3,

  // 间隔单位：分钟（用于内部计算）
  // 实际显示时转换为天/小时/分钟
  MINUTE: 1,
  HOUR: 60,
  DAY: 1440,
  WEEK: 10080,

  // 计算下一次复习
  calculateNextReview(quality, currentState) {
    const { interval, repetitions, easeFactor } = currentState;

    // quality: 0=again, 1=hard, 2=good, 3=easy
    let newInterval, newRepetitions, newEase;

    if (quality === 0) {
      // 生疏：重置，立即重新学习
      newInterval = 0;
      newRepetitions = 0;
      newEase = Math.max(this.MIN_EASE, easeFactor - 0.2);
    } else if (quality === 1) {
      // 困难：保持当前间隔，降低ease
      newEase = Math.max(this.MIN_EASE, easeFactor - 0.15);
      if (repetitions === 0) {
        newInterval = 1; // 1分钟后
      } else if (repetitions === 1) {
        newInterval = 10; // 10分钟后
      } else {
        newInterval = Math.round(interval * 1.2);
      }
      newRepetitions = repetitions;
    } else if (quality === 2) {
      // 熟悉：正常增加间隔
      newEase = easeFactor;
      if (repetitions === 0) {
        newInterval = this.DAY; // 1天
      } else if (repetitions === 1) {
        newInterval = 6 * this.DAY; // 6天
      } else {
        newInterval = Math.round(interval * easeFactor);
      }
      newRepetitions = repetitions + 1;
    } else {
      // easy：大幅增加间隔
      newEase = easeFactor + 0.15;
      if (repetitions === 0) {
        newInterval = 4 * this.DAY; // 4天
      } else if (repetitions === 1) {
        newInterval = 10 * this.DAY; // 10天
      } else {
        newInterval = Math.round(interval * easeFactor * 1.3);
      }
      newRepetitions = repetitions + 1;
    }

    // 计算下次复习时间戳
    const now = Date.now();
    const nextReview = quality === 0 ? now : now + newInterval * 60 * 1000;

    return {
      interval: newInterval,
      repetitions: newRepetitions,
      easeFactor: newEase,
      nextReview
    };
  },

  // 获取间隔的友好显示
  formatInterval(interval) {
    if (interval === 0) return '立即';

    const minutes = Math.round(interval);
    if (minutes < 60) return `${minutes}分钟`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}小时`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}天`;

    const weeks = Math.floor(days / 7);
    return `${weeks}周`;
  },

  // 判断诗文是否需要复习
  needsReview(poem) {
    const state = getPoemSRSState(poem);
    return Date.now() >= state.nextReview;
  },

  // 队列重排策略 — 批量读取SRS状态，避免重复查询
  sortQueueBySRS(queue) {
    const now = Date.now();
    const states = loadSRSStates();

    const immediate = [];
    const overdue = [];
    const fresh = [];

    for (const poem of queue) {
      const key = `${poem.t}|${poem.a}`;
      const state = states[key] || { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 };
      if (state.interval === 0) {
        immediate.push(poem);
      } else if (now >= state.nextReview) {
        overdue.push(poem);
      } else {
        fresh.push(poem);
      }
    }

    overdue.sort((a, b) => {
      const keyA = `${a.t}|${a.a}`;
      const keyB = `${b.t}|${b.a}`;
      const sA = states[keyA] || { nextReview: 0 };
      const sB = states[keyB] || { nextReview: 0 };
      return sA.nextReview - sB.nextReview;
    });

    return [...immediate, ...overdue, ...fresh];
  },

  // 更新诗文的SRS状态并重新排序队列
  processRating(queue, currentIndex, quality) {
    if (!queue.length || currentIndex >= queue.length) return queue;

    const poem = queue[currentIndex];
    const currentState = getPoemSRSState(poem);
    const newState = this.calculateNextReview(quality, currentState);

    // 保存新状态
    savePoemSRSState(poem, newState);

    // 根据quality决定如何处理队列
    const newQueue = [...queue];
    newQueue.splice(currentIndex, 1);

    if (quality === 0) {
      // again：放回当前位置+1
      newQueue.splice(currentIndex + 1, 0, poem);
    } else if (quality === 1) {
      // hard：插入到剩余部分的1/3位置
      const third = currentIndex + Math.floor((newQueue.length - currentIndex) / 3) + 1;
      newQueue.splice(third, 0, poem);
    } else if (quality === 2) {
      // good：移到队尾
      newQueue.push(poem);
    }
    // easy：不放回队列（已掌握）

    return newQueue;
  },

  // 获取诗文的SRS状态摘要
  getPoemStatus(poem) {
    const state = getPoemSRSState(poem);
    const now = Date.now();

    if (state.interval === 0) {
      return { status: 'new', label: '新学', color: '#4a6fa5' };
    }

    if (now >= state.nextReview) {
      return { status: 'overdue', label: '待复习', color: '#c0392b' };
    }

    if (state.repetitions >= 5) {
      return { status: 'mastered', label: '已掌握', color: '#4a8c5c' };
    }

    return { status: 'learning', label: '学习中', color: '#d4a017' };
  }
};
