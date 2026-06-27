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

  calculateNextReview(quality, currentState) {
    const { interval, repetitions, easeFactor } = currentState;
    let newInterval, newRepetitions, newEase;

    if (quality === 0) {
      newInterval = 0;
      newRepetitions = 0;
      newEase = Math.max(this.MIN_EASE, easeFactor - 0.2);
    } else if (quality === 1) {
      newEase = Math.max(this.MIN_EASE, easeFactor - 0.15);
      newRepetitions = repetitions;
      if (repetitions === 0) newInterval = 1;
      else if (repetitions === 1) newInterval = 10;
      else newInterval = Math.round(interval * 1.2);
    } else if (quality === 2) {
      newEase = easeFactor;
      newRepetitions = repetitions + 1;
      if (repetitions === 0) newInterval = this.DAY;
      else if (repetitions === 1) newInterval = 6 * this.DAY;
      else newInterval = Math.round(interval * easeFactor);
    } else {
      newEase = easeFactor + 0.15;
      newRepetitions = repetitions + 1;
      if (repetitions === 0) newInterval = 4 * this.DAY;
      else if (repetitions === 1) newInterval = 10 * this.DAY;
      else newInterval = Math.round(interval * easeFactor * 1.3);
    }

    const now = Date.now();
    return {
      interval: newInterval,
      repetitions: newRepetitions,
      easeFactor: newEase,
      nextReview: quality === 0 ? now : now + newInterval * 60000
    };
  },

  DEFAULT_STATE: { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0 },

  sortQueueBySRS(queue) {
    const now = Date.now();
    const states = Store.loadSRSStates();
    const def = this.DEFAULT_STATE;

    const immediate = [];
    const overdue = [];
    const fresh = [];

    for (let i = 0, len = queue.length; i < len; i++) {
      const poem = queue[i];
      const key = Store.getPoemSRSKey(poem);
      const state = states[key] || def;
      if (state.interval === 0) {
        immediate.push(poem);
      } else if (now >= state.nextReview) {
        overdue.push(poem);
      } else {
        fresh.push(poem);
      }
    }

    if (overdue.length > 1) {
      const statesMap = states;
      overdue.sort((a, b) => {
        const sA = statesMap[Store.getPoemSRSKey(a)] || def;
        const sB = statesMap[Store.getPoemSRSKey(b)] || def;
        return sA.nextReview - sB.nextReview;
      });
    }

    return [...immediate, ...overdue, ...fresh];
  },

  processRating(queue, currentIndex, quality) {
    if (!queue.length || currentIndex >= queue.length) return queue;

    const poem = queue[currentIndex];
    const currentState = Store.getPoemSRSState(poem);
    const newState = this.calculateNextReview(quality, currentState);
    Store.savePoemSRSState(poem, newState);

    const newQueue = queue.slice();
    newQueue.splice(currentIndex, 1);

    if (quality === 0) {
      newQueue.splice(currentIndex, 0, poem);
    } else if (quality === 1) {
      const third = currentIndex + Math.floor((newQueue.length - currentIndex) / 3);
      newQueue.splice(third, 0, poem);
    } else if (quality === 2) {
      newQueue.push(poem);
    }

    return newQueue;
  },

  STATUS_NEW: { status: 'new', label: '新学', color: '#4a6fa5' },
  STATUS_OVERDUE: { status: 'overdue', label: '待复习', color: '#c0392b' },
  STATUS_MASTERED: { status: 'mastered', label: '已掌握', color: '#4a8c5c' },
  STATUS_LEARNING: { status: 'learning', label: '学习中', color: '#d4a017' },

  getPoemStatus(poem) {
    const state = Store.getPoemSRSState(poem);
    if (state.interval === 0) return this.STATUS_NEW;
    if (Date.now() >= state.nextReview) return this.STATUS_OVERDUE;
    if (state.repetitions >= 5) return this.STATUS_MASTERED;
    return this.STATUS_LEARNING;
  }
};
