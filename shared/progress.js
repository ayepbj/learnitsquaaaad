// Shared progress tracking for the family learning site.
// Storage key shape: learn:<learner-code>:<subject>:<item-id>
// Promotion rule: New -> Practicing on first attempt (right or wrong).
// Practicing -> Confident on 3 correct in a row (a miss resets the streak,
// but never demotes out of Confident once reached).

(function (global) {
  function getLearnerCode() {
    try {
      const parts = location.pathname.split('/').filter(Boolean);
      const idx = parts.indexOf('lessons');
      if (idx > 0) return parts[idx - 1];
      if (parts.length >= 2) return parts[parts.length - 2];
    } catch (e) {}
    return 'unknown';
  }

  function storageKey(learner, subject, item) {
    return `learn:${learner}:${subject}:${item}`;
  }

  function getItem(learner, subject, item) {
    try {
      const raw = localStorage.getItem(storageKey(learner, subject, item));
      if (!raw) return { state: 'New', correctStreak: 0, lastSeen: null };
      const parsed = JSON.parse(raw);
      return {
        state: parsed.state || 'New',
        correctStreak: parsed.correctStreak || 0,
        lastSeen: parsed.lastSeen || null,
      };
    } catch (e) {
      return { state: 'New', correctStreak: 0, lastSeen: null };
    }
  }

  function setItem(learner, subject, item, data) {
    try {
      localStorage.setItem(storageKey(learner, subject, item), JSON.stringify(data));
    } catch (e) {
      // storage unavailable — fail silently, nothing to track this session
    }
  }

  // Call when an item has a right/wrong quiz check.
  function recordAttempt(subject, item, correct) {
    const learner = getLearnerCode();
    const data = getItem(learner, subject, item);
    data.lastSeen = new Date().toISOString();
    if (data.state === 'New') data.state = 'Practicing';
    if (correct) {
      data.correctStreak = (data.correctStreak || 0) + 1;
      if (data.state !== 'Confident' && data.correctStreak >= 3) {
        data.state = 'Confident';
      }
    } else {
      data.correctStreak = 0;
      // no demotion out of Confident
    }
    setItem(learner, subject, item, data);
    return data;
  }

  // Call when an item was shown/read but not quizzed (e.g. a phrase card
  // or a video the learner watched). Moves New -> Practicing only.
  function markSeen(subject, item) {
    const learner = getLearnerCode();
    const data = getItem(learner, subject, item);
    data.lastSeen = new Date().toISOString();
    if (data.state === 'New') data.state = 'Practicing';
    setItem(learner, subject, item, data);
    return data;
  }

  async function loadManifest() {
    try {
      const res = await fetch('manifest.json');
      return await res.json();
    } catch (e) {
      return { learner: getLearnerCode(), pages: [] };
    }
  }

  function summarize(manifest, learner) {
    const bySubject = {};
    manifest.pages.forEach((page) => {
      page.items.forEach((itemId) => {
        const [subject, name] = itemId.split(':');
        if (!bySubject[subject]) bySubject[subject] = { confident: 0, practicing: 0, newCount: 0 };
        const st = getItem(learner, subject, name).state;
        if (st === 'Confident') bySubject[subject].confident++;
        else if (st === 'Practicing') bySubject[subject].practicing++;
        else bySubject[subject].newCount++;
      });
    });
    return bySubject;
  }

  global.LearnProgress = {
    getLearnerCode,
    storageKey,
    getItem,
    setItem,
    recordAttempt,
    markSeen,
    loadManifest,
    summarize,
  };
})(window);
