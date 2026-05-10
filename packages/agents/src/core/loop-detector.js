export const DEFAULT_LOOP_CONFIG = Object.freeze({
  enabled: true,
  checkInterval: 50,
  windowSize: 2000,
  patternMinLength: 100,
  patternMaxLength: 500,
  threshold: 3,
});

const SUBSTR_LEN = 30;
const SUBSTR_THRESHOLD = 5;
const SUBSTR_WINDOW = 3000;
const MIN_CONTENT_LENGTH = 500;

export class LoopDetector {
  constructor(config = {}) {
    this.config = { ...DEFAULT_LOOP_CONFIG, ...config };
    this.chunkCount = 0;
    this.detected = false;
  }

  feed(fullContent) {
    this.chunkCount++;
    if (this.detected) return { looping: true, truncateAt: 0, pattern: '' };
    if (this.chunkCount % this.config.checkInterval !== 0) return { looping: false };
    if (fullContent.length < MIN_CONTENT_LENGTH) return { looping: false };

    const exact = this._checkExactRepetition(fullContent);
    if (exact.looping) {
      this.detected = true;
      return exact;
    }

    const substr = this._checkSubstringOverlap(fullContent);
    if (substr.looping) {
      this.detected = true;
      return substr;
    }

    return { looping: false };
  }

  _checkExactRepetition(fullContent) {
    const { windowSize, patternMinLength, patternMaxLength, threshold } = this.config;
    const window = fullContent.length > windowSize
      ? fullContent.slice(-windowSize)
      : fullContent;

    for (let len = patternMinLength; len <= patternMaxLength; len += 50) {
      if (len > window.length) break;
      const candidate = window.slice(-len);
      let count = 0;
      let searchFrom = 0;
      while (true) {
        const idx = window.indexOf(candidate, searchFrom);
        if (idx === -1) break;
        count++;
        if (count >= threshold) {
          const truncateAt = fullContent.indexOf(candidate);
          return {
            looping: true,
            truncateAt: truncateAt > 0 ? truncateAt : 0,
            pattern: candidate,
          };
        }
        searchFrom = idx + 1;
      }
    }
    return { looping: false };
  }

  _checkSubstringOverlap(fullContent) {
    const window = fullContent.length > SUBSTR_WINDOW
      ? fullContent.slice(-SUBSTR_WINDOW)
      : fullContent;
    if (window.length < SUBSTR_LEN * 2) return { looping: false };

    const counts = new Map();
    for (let i = 0; i <= window.length - SUBSTR_LEN; i += SUBSTR_LEN) {
      const sub = window.slice(i, i + SUBSTR_LEN);
      counts.set(sub, (counts.get(sub) || 0) + 1);
    }

    for (const [sub, count] of counts) {
      if (count >= SUBSTR_THRESHOLD) {
        let totalRepeated = 0;
        for (const [, c] of counts) {
          if (c >= 2) totalRepeated += c * SUBSTR_LEN;
        }
        if (totalRepeated > 100) {
          const truncateAt = fullContent.indexOf(sub, fullContent.length - SUBSTR_WINDOW);
          return {
            looping: true,
            truncateAt: truncateAt > 0 ? truncateAt : 0,
            pattern: sub,
          };
        }
      }
    }
    return { looping: false };
  }
}
