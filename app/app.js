(() => {
  var __$$app$$__ = __$$hmAppManager$$__.currentApp;
  var globalScope = {};

  (function (globalThis, module) {
/**
 * Core alarm logic for Mi Band 7 Smart Alarm (Zepp OS 1.0).
 * Pure ES5/ES6-compatible JS with zero external dependencies so it runs
 * identically in JerryScript (Mi Band 7) and GJS (unit test suite).
 */
(function (root) {
  'use strict';

  var APP_ID = 247819;
  var STORAGE_FILE = 'smart_alarms_v2.json';
  var SETTINGS_FILE = 'smart_alarm_settings_v1.json';
  var MAX_ALARMS = 3; // Matches 3 visible UI slots (zero hidden/orphaned alarms)
  var DEFAULT_SNOOZE_SEC = 60;         // 1 minute default (3s removed)
  var DEFAULT_TARGET_STEPS = 20;
  var DEFAULT_SLEEP_HOURS = 8;
  var MAX_AUTO_SNOOZES = 12;           // 13 cycles x 5m = ~77m+ total with 1m snooze
  var RING_TIMEOUT_SEC = 300;          // 5 minutes continuous ring per cycle
  var SNOOZE_LOCK_AFTER_COUNT = 5;     // After 5 manual snoozes, lock Snooze for 30s
  var SNOOZE_LOCK_SEC = 30;
  var FORCE_STOP_UNLOCK_SEC = 60;      // Force Stop unlocks after 60s of ringing
  var SNOOZE_PRESETS = [60, 180, 300, 600]; // 1m, 3m, 5m, 10m
  var STEP_PRESETS = [10, 20, 30, 50];
  var DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']; // 1=Mon .. 7=Sun

  function pad2(n) {
    n = Math.floor(Number(n) || 0);
    return n < 10 ? '0' + n : '' + n;
  }

  function formatTime(hour, minute) {
    var h = ((Math.floor(hour) % 24) + 24) % 24;
    var m = ((Math.floor(minute) % 60) + 60) % 60;
    return pad2(h) + ':' + pad2(m);
  }

  function formatSnooze(sec) {
    sec = Math.max(60, Math.floor(Number(sec) || DEFAULT_SNOOZE_SEC));
    return Math.floor(sec / 60) + 'm';
  }

  function formatSleepHours(hours) {
    var h = Number(hours) || DEFAULT_SLEEP_HOURS;
    return (Math.round(h * 10) / 10) + 'h';
  }

  function formatCountdown(delaySec) {
    var sec = Math.max(0, Math.floor(Number(delaySec) || 0));
    var totalMin = Math.ceil(sec / 60);
    if (totalMin < 1) return '<1m';
    var h = Math.floor(totalMin / 60);
    var m = totalMin % 60;
    if (h === 0) return m + 'm';
    if (m === 0) return h + 'h';
    return h + 'h ' + m + 'm';
  }

  function nextPreset(presets, currentVal) {
    for (var i = 0; i < presets.length; i++) {
      if (presets[i] === currentVal) {
        return presets[(i + 1) % presets.length];
      }
    }
    return presets[0];
  }

  function nextSnoozePreset(currentSec) {
    return nextPreset(SNOOZE_PRESETS, currentSec);
  }

  function nextStepPreset(currentSteps) {
    return nextPreset(STEP_PRESETS, currentSteps);
  }

  function formatRepeatSummary(mode, repeatDays) {
    if (mode === 'temp') return 'Tmp';
    if (mode === 'once' || !repeatDays || repeatDays.length === 0) return '1x';
    if (repeatDays.length === 7) return 'Daily';
    var out = '';
    for (var i = 0; i < repeatDays.length; i++) {
      var d = repeatDays[i];
      if (d >= 1 && d <= 7) {
        out += DAY_LABELS[d - 1];
      }
    }
    return out || '1x';
  }

  function computeHoursFromNow(nowTime, hours) {
    var hNow = Math.floor(Number(nowTime.hour) || 0);
    var mNow = Math.floor(Number(nowTime.minute) || 0);
    var sNow = Math.floor(Number(nowTime.second) || 0);
    var addSec = Math.max(60, Math.round(Number(hours) * 3600));
    var totalMin = (hNow * 60 + mNow + Math.floor((sNow + addSec) / 60)) % (24 * 60);
    return {
      hour: Math.floor(totalMin / 60),
      minute: totalMin % 60,
      delaySec: addSec
    };
  }

  function computeDelaySeconds(nowTime, targetHour, targetMinute, repeatDays) {
    var hNow = ((Math.floor(Number(nowTime.hour) || 0) % 24) + 24) % 24;
    var mNow = ((Math.floor(Number(nowTime.minute) || 0) % 60) + 60) % 60;
    var sNow = ((Math.floor(Number(nowTime.second) || 0) % 60) + 60) % 60;
    var wNow = Number(nowTime.week) || 1;

    var nowTotalSec = hNow * 3600 + mNow * 60 + sNow;
    var targetTotalSec = ((Math.floor(targetHour) % 24) + 24) % 24 * 3600 +
                         ((Math.floor(targetMinute) % 60) + 60) % 60 * 60;

    if (repeatDays && repeatDays.length > 0) {
      var bestDiff = null;
      for (var dOffset = 0; dOffset <= 7; dOffset++) {
        var candidateDay = ((wNow - 1 + dOffset) % 7) + 1;
        var hasDay = false;
        for (var j = 0; j < repeatDays.length; j++) {
          if (repeatDays[j] === candidateDay) {
            hasDay = true;
            break;
          }
        }
        if (!hasDay) continue;

        var diffDay = dOffset * 86400 + (targetTotalSec - nowTotalSec);
        if (diffDay > 0 && (bestDiff === null || diffDay < bestDiff)) {
          bestDiff = diffDay;
        }
      }
      if (bestDiff !== null) {
        return Math.max(5, bestDiff);
      }
    }

    var diff = targetTotalSec - nowTotalSec;
    if (diff <= 0) {
      diff += 24 * 3600;
    }
    return Math.max(5, diff);
  }

  function strToBuffer(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    var buf = new ArrayBuffer(bytes.length);
    var view = new Uint8Array(buf);
    for (var j = 0; j < bytes.length; j++) {
      view[j] = bytes[j];
    }
    return buf;
  }

  function bufferToStr(buf) {
    var view = new Uint8Array(buf);
    var out = '';
    var i = 0;
    while (i < view.length) {
      var c = view[i++];
      if (c < 0x80) {
        out += String.fromCharCode(c);
      } else if (c < 0xe0 && i < view.length) {
        out += String.fromCharCode(((c & 0x1f) << 6) | (view[i++] & 0x3f));
      } else if (i + 1 < view.length) {
        out += String.fromCharCode(
          ((c & 0x0f) << 12) | ((view[i++] & 0x3f) << 6) | (view[i++] & 0x3f)
        );
      }
    }
    return out;
  }

  function normalizeRepeatDays(days) {
    if (!Array.isArray(days)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < days.length; i++) {
      var d = Math.floor(Number(days[i]));
      if (d >= 1 && d <= 7 && !seen[d]) {
        seen[d] = true;
        out.push(d);
      }
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function createManager(deps) {
    var storage = deps.storage;
    var alarmApi = deps.alarmApi;
    var timeApi = deps.timeApi;
    var appId = deps.appId || APP_ID;

    function loadSettings() {
      var defaults = {
        idealSleepHours: DEFAULT_SLEEP_HOURS,
        defaultSnoozeSec: DEFAULT_SNOOZE_SEC,
        defaultRequireSteps: true,
        defaultTargetSteps: DEFAULT_TARGET_STEPS
      };
      try {
        var raw = storage.readText(SETTINGS_FILE);
        if (!raw) return defaults;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return defaults;
        return {
          idealSleepHours: Math.min(12, Math.max(4, Number(parsed.idealSleepHours) || DEFAULT_SLEEP_HOURS)),
          defaultSnoozeSec: Math.max(60, Math.floor(Number(parsed.defaultSnoozeSec) || DEFAULT_SNOOZE_SEC)),
          defaultRequireSteps: parsed.defaultRequireSteps !== undefined ? Boolean(parsed.defaultRequireSteps) : true,
          defaultTargetSteps: Math.max(10, Math.floor(Number(parsed.defaultTargetSteps) || DEFAULT_TARGET_STEPS))
        };
      } catch (e) {
        return defaults;
      }
    }

    function saveSettings(settings) {
      var clean = {
        idealSleepHours: Math.min(12, Math.max(4, Number(settings.idealSleepHours) || DEFAULT_SLEEP_HOURS)),
        defaultSnoozeSec: Math.max(60, Math.floor(Number(settings.defaultSnoozeSec) || DEFAULT_SNOOZE_SEC)),
        defaultRequireSteps: settings.defaultRequireSteps !== undefined ? Boolean(settings.defaultRequireSteps) : true,
        defaultTargetSteps: Math.max(10, Math.floor(Number(settings.defaultTargetSteps) || DEFAULT_TARGET_STEPS))
      };
      try {
        storage.writeText(SETTINGS_FILE, JSON.stringify(clean));
        return clean;
      } catch (e) {
        return clean;
      }
    }

    function loadAlarms() {
      try {
        var raw = storage.readText(STORAGE_FILE);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(function (a) {
          return a && typeof a.id === 'string' && typeof a.hour === 'number' && typeof a.minute === 'number';
        });
      } catch (e) {
        return [];
      }
    }

    function saveAlarms(list) {
      try {
        storage.writeText(STORAGE_FILE, JSON.stringify(list));
        return true;
      } catch (e) {
        return false;
      }
    }

    function scheduleSystemAlarm(alarm, overrideDelaySec) {
      var now = timeApi.now();
      var days = alarm.mode === 'repeat' ? alarm.repeatDays : [];
      var delaySec = overrideDelaySec
        ? Math.max(5, Math.floor(Number(overrideDelaySec)))
        : computeDelaySeconds(now, alarm.hour, alarm.minute, days);

      return alarmApi.alarmNew({
        file: 'page/ring',
        appid: appId,
        delay: delaySec,
        param: alarm.id
      });
    }

    function cancelSystemAlarm(sysId) {
      if (sysId !== undefined && sysId !== null && sysId >= 0) {
        try {
          alarmApi.alarmCancel(sysId);
        } catch (e) {}
      }
    }

    function addAlarm(opts) {
      var list = loadAlarms();
      if (list.length >= MAX_ALARMS) {
        return { ok: false, error: 'MAX_ALARMS' };
      }

      var settings = loadSettings();
      var now = timeApi.now();
      var hour = ((Math.floor(Number(opts.hour) || 0) % 24) + 24) % 24;
      var minute = ((Math.floor(Number(opts.minute) || 0) % 60) + 60) % 60;
      var snoozeSec = Math.max(60, Math.floor(Number(opts.snoozeSec) || settings.defaultSnoozeSec));
      var requireSteps = opts.requireSteps !== undefined ? Boolean(opts.requireSteps) : settings.defaultRequireSteps;
      var targetSteps = Math.max(1, Math.floor(Number(opts.targetSteps) || settings.defaultTargetSteps));
      var repeatDays = normalizeRepeatDays(opts.repeatDays);
      var mode = opts.mode || (repeatDays.length > 0 ? 'repeat' : 'temp');
      if (mode === 'repeat' && repeatDays.length === 0) {
        mode = 'once';
      }
      var enabled = opts.enabled !== undefined ? Boolean(opts.enabled) : true;

      var id = 'a_' + (now.utc || Date.now()) + '_' + Math.floor(Math.random() * 10000);
      var alarm = {
        id: id,
        sysId: -1,
        hour: hour,
        minute: minute,
        enabled: enabled,
        snoozeSec: snoozeSec,
        requireSteps: requireSteps,
        targetSteps: targetSteps,
        mode: mode,
        repeatDays: repeatDays,
        autoSnoozeCount: 0,
        manualSnoozeCount: 0,
        startSteps: null,
        snoozeUntilUtc: null
      };

      if (enabled) {
        var sysId = scheduleSystemAlarm(alarm, opts.delaySec);
        if (sysId === undefined || sysId === null || sysId < 0) {
          return { ok: false, error: 'ALARM_API_FAILED' };
        }
        alarm.sysId = sysId;
      }

      list.push(alarm);
      saveAlarms(list);
      return { ok: true, alarm: alarm };
    }

    function updateAlarm(id, opts) {
      var list = loadAlarms();
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return { ok: false, error: 'NOT_FOUND' };

      var old = list[idx];
      cancelSystemAlarm(old.sysId);

      var repeatDays = opts.repeatDays !== undefined ? normalizeRepeatDays(opts.repeatDays) : (old.repeatDays || []);
      var mode = opts.mode !== undefined ? opts.mode : (old.mode || 'temp');
      if (mode === 'repeat' && repeatDays.length === 0) {
        mode = 'once';
      }

      var updated = {
        id: old.id,
        sysId: -1,
        hour: opts.hour !== undefined ? ((Math.floor(Number(opts.hour)) % 24) + 24) % 24 : old.hour,
        minute: opts.minute !== undefined ? ((Math.floor(Number(opts.minute)) % 60) + 60) % 60 : old.minute,
        enabled: opts.enabled !== undefined ? Boolean(opts.enabled) : old.enabled,
        snoozeSec: opts.snoozeSec !== undefined ? Math.max(60, Math.floor(Number(opts.snoozeSec))) : old.snoozeSec,
        requireSteps: opts.requireSteps !== undefined ? Boolean(opts.requireSteps) : old.requireSteps,
        targetSteps: opts.targetSteps !== undefined ? Math.max(1, Math.floor(Number(opts.targetSteps))) : old.targetSteps,
        mode: mode,
        repeatDays: repeatDays,
        autoSnoozeCount: 0,
        manualSnoozeCount: 0,
        startSteps: null,
        snoozeUntilUtc: null
      };

      if (updated.enabled) {
        var sysId = scheduleSystemAlarm(updated);
        if (sysId === undefined || sysId === null || sysId < 0) {
          return { ok: false, error: 'ALARM_API_FAILED' };
        }
        updated.sysId = sysId;
      }

      list[idx] = updated;
      saveAlarms(list);
      return { ok: true, alarm: updated };
    }

    function toggleAlarm(id) {
      var alarm = getAlarm(id);
      if (!alarm) return { ok: false, error: 'NOT_FOUND' };
      return updateAlarm(id, { enabled: !alarm.enabled });
    }

    function addQuickSleepAlarm() {
      var settings = loadSettings();
      var now = timeApi.now();
      var target = computeHoursFromNow(now, settings.idealSleepHours);
      return addAlarm({
        hour: target.hour,
        minute: target.minute,
        delaySec: target.delaySec,
        snoozeSec: settings.defaultSnoozeSec,
        requireSteps: settings.defaultRequireSteps,
        targetSteps: settings.defaultTargetSteps,
        mode: 'temp',
        repeatDays: [],
        enabled: true
      });
    }

    function getAlarm(id) {
      var list = loadAlarms();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    }

    function getAlarmCountdownSec(alarm) {
      if (!alarm || !alarm.enabled) return 0;
      var now = timeApi.now();
      if (alarm.snoozeUntilUtc && now.utc) {
        var remMs = alarm.snoozeUntilUtc - now.utc;
        if (remMs > 0) {
          return Math.max(1, Math.ceil(remMs / 1000));
        }
      }
      var days = alarm.mode === 'repeat' ? alarm.repeatDays : [];
      return computeDelaySeconds(now, alarm.hour, alarm.minute, days);
    }

    function getNextAlarm() {
      var list = loadAlarms();
      var best = null;
      var bestSec = null;
      for (var i = 0; i < list.length; i++) {
        if (!list[i].enabled) continue;
        var sec = getAlarmCountdownSec(list[i]);
        if (bestSec === null || sec < bestSec) {
          bestSec = sec;
          best = list[i];
        }
      }
      if (!best) return null;
      return { alarm: best, delaySec: bestSec };
    }

    function setAlarmStartSteps(id, stepsVal) {
      var list = loadAlarms();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          list[i].startSteps = Math.max(0, Math.floor(Number(stepsVal) || 0));
          saveAlarms(list);
          return list[i].startSteps;
        }
      }
      return Math.max(0, Math.floor(Number(stepsVal) || 0));
    }

    function removeAlarm(id) {
      var list = loadAlarms();
      var next = [];
      var removed = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          removed = list[i];
        } else {
          next.push(list[i]);
        }
      }
      if (removed) {
        cancelSystemAlarm(removed.sysId);
      }
      saveAlarms(next);
      return removed !== null;
    }

    function snoozeAlarm(id, isAuto) {
      var list = loadAlarms();
      var target = null;
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          target = list[i];
          idx = i;
          break;
        }
      }
      if (!target) return { ok: false, error: 'NOT_FOUND' };

      if (isAuto && (target.autoSnoozeCount || 0) >= MAX_AUTO_SNOOZES) {
        dismissAlarm(id);
        return { ok: false, error: 'MAX_AUTO_SNOOZES' };
      }

      cancelSystemAlarm(target.sysId);

      var delaySec = Math.max(60, Math.floor(Number(target.snoozeSec) || DEFAULT_SNOOZE_SEC));
      var newSysId = alarmApi.alarmNew({
        file: 'page/ring',
        appid: appId,
        delay: delaySec,
        param: target.id
      });

      if (newSysId === undefined || newSysId === null || newSysId < 0) {
        return { ok: false, error: 'ALARM_API_FAILED' };
      }

      var now = timeApi.now();
      list[idx].sysId = newSysId;
      list[idx].snoozeUntilUtc = (now.utc || Date.now()) + delaySec * 1000;
      if (isAuto) {
        list[idx].autoSnoozeCount = (target.autoSnoozeCount || 0) + 1;
      } else {
        list[idx].autoSnoozeCount = 0;
        list[idx].manualSnoozeCount = (target.manualSnoozeCount || 0) + 1;
      }
      saveAlarms(list);
      return { ok: true, alarm: list[idx], delaySec: delaySec };
    }

    function dismissAlarm(id) {
      var list = loadAlarms();
      var idx = -1;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return false;

      var alarm = list[idx];
      cancelSystemAlarm(alarm.sysId);

      if (alarm.mode === 'repeat' && alarm.repeatDays && alarm.repeatDays.length > 0 && alarm.enabled) {
        var nextSysId = scheduleSystemAlarm(alarm);
        list[idx].sysId = (nextSysId !== undefined && nextSysId !== null) ? nextSysId : -1;
        list[idx].autoSnoozeCount = 0;
        list[idx].manualSnoozeCount = 0;
        list[idx].startSteps = null;
        list[idx].snoozeUntilUtc = null;
        saveAlarms(list);
        return true;
      }

      if (alarm.mode === 'once') {
        list[idx].enabled = false;
        list[idx].sysId = -1;
        list[idx].autoSnoozeCount = 0;
        list[idx].manualSnoozeCount = 0;
        list[idx].startSteps = null;
        list[idx].snoozeUntilUtc = null;
        saveAlarms(list);
        return true;
      }

      return removeAlarm(id);
    }

    return {
      loadSettings: loadSettings,
      saveSettings: saveSettings,
      loadAlarms: loadAlarms,
      addAlarm: addAlarm,
      updateAlarm: updateAlarm,
      toggleAlarm: toggleAlarm,
      addQuickSleepAlarm: addQuickSleepAlarm,
      addQuick8hAlarm: addQuickSleepAlarm,
      getAlarm: getAlarm,
      getAlarmCountdownSec: getAlarmCountdownSec,
      getNextAlarm: getNextAlarm,
      setAlarmStartSteps: setAlarmStartSteps,
      removeAlarm: removeAlarm,
      snoozeAlarm: snoozeAlarm,
      dismissAlarm: dismissAlarm
    };
  }

  function computeStepProgress(startSteps, currentSteps, targetSteps) {
    startSteps = Math.max(0, Math.floor(Number(startSteps) || 0));
    currentSteps = Math.max(0, Math.floor(Number(currentSteps) || 0));
    targetSteps = Math.max(1, Math.floor(Number(targetSteps) || DEFAULT_TARGET_STEPS));

    if (currentSteps < startSteps) {
      return {
        newStartSteps: currentSteps,
        walked: 0,
        done: false
      };
    }

    var walked = currentSteps - startSteps;
    return {
      newStartSteps: startSteps,
      walked: walked,
      done: walked >= targetSteps
    };
  }

  /**
   * Compute ring screen lock states for Snooze (after 5 snoozes -> 30s lock)
   * and Force Stop (always locked for first 60s).
   */
  function getRingLocks(alarm, elapsedSec) {
    elapsedSec = Math.max(0, Math.floor(Number(elapsedSec) || 0));
    var manualCount = alarm ? (Number(alarm.manualSnoozeCount) || 0) : 0;

    var snoozeNeedLock = manualCount >= SNOOZE_LOCK_AFTER_COUNT;
    var snoozeRemain = snoozeNeedLock ? Math.max(0, SNOOZE_LOCK_SEC - elapsedSec) : 0;
    var snoozeUnlocked = snoozeRemain === 0;

    var forceRemain = Math.max(0, FORCE_STOP_UNLOCK_SEC - elapsedSec);
    var forceUnlocked = forceRemain === 0;

    return {
      snoozeUnlocked: snoozeUnlocked,
      snoozeRemainSec: snoozeRemain,
      forceUnlocked: forceUnlocked,
      forceRemainSec: forceRemain
    };
  }

  var exported = {
    APP_ID: APP_ID,
    MAX_ALARMS: MAX_ALARMS,
    DEFAULT_SNOOZE_SEC: DEFAULT_SNOOZE_SEC,
    DEFAULT_TARGET_STEPS: DEFAULT_TARGET_STEPS,
    DEFAULT_SLEEP_HOURS: DEFAULT_SLEEP_HOURS,
    MAX_AUTO_SNOOZES: MAX_AUTO_SNOOZES,
    RING_TIMEOUT_SEC: RING_TIMEOUT_SEC,
    SNOOZE_LOCK_AFTER_COUNT: SNOOZE_LOCK_AFTER_COUNT,
    SNOOZE_LOCK_SEC: SNOOZE_LOCK_SEC,
    FORCE_STOP_UNLOCK_SEC: FORCE_STOP_UNLOCK_SEC,
    SNOOZE_PRESETS: SNOOZE_PRESETS,
    STEP_PRESETS: STEP_PRESETS,
    DAY_LABELS: DAY_LABELS,
    pad2: pad2,
    formatTime: formatTime,
    formatSnooze: formatSnooze,
    formatSleepHours: formatSleepHours,
    formatCountdown: formatCountdown,
    nextSnoozePreset: nextSnoozePreset,
    nextStepPreset: nextStepPreset,
    formatRepeatSummary: formatRepeatSummary,
    computeHoursFromNow: computeHoursFromNow,
    computeDelaySeconds: computeDelaySeconds,
    strToBuffer: strToBuffer,
    bufferToStr: bufferToStr,
    createManager: createManager,
    computeStepProgress: computeStepProgress,
    getRingLocks: getRingLocks
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.AlarmCore = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

  })(globalScope, undefined);

  var AlarmCore = globalScope.AlarmCore;

  var hmFsStorage = {
    readText: function (filename) {
      var fd = -1;
      try {
        var statRes = hmFS.stat(filename);
        var fsStat = statRes[0];
        var err = statRes[1];
        if (err !== 0 || !fsStat || fsStat.size <= 0) return '';
        fd = hmFS.open(filename, hmFS.O_RDONLY);
        if (fd < 0) return '';
        var buf = new ArrayBuffer(fsStat.size);
        hmFS.read(fd, buf, 0, fsStat.size);
        return AlarmCore.bufferToStr(buf);
      } catch (e) {
        return '';
      } finally {
        if (fd >= 0) {
          try { hmFS.close(fd); } catch (e2) {}
        }
      }
    },
    writeText: function (filename, text) {
      var fd = -1;
      try {
        var buf = AlarmCore.strToBuffer(text);
        fd = hmFS.open(filename, hmFS.O_RDWR | hmFS.O_CREAT | hmFS.O_TRUNC);
        if (fd < 0) return false;
        hmFS.write(fd, buf, 0, buf.byteLength);
        return true;
      } catch (e) {
        return false;
      } finally {
        if (fd >= 0) {
          try { hmFS.close(fd); } catch (e2) {}
        }
      }
    }
  };

  var hmTimeAdapter = {
    now: function () {
      try {
        var t = hmSensor.createSensor(hmSensor.id.TIME);
        return { hour: t.hour, minute: t.minute, second: t.second, week: t.week || 1, utc: t.utc };
      } catch (e) {
        return { hour: 0, minute: 0, second: 0, week: 1, utc: 0 };
      }
    }
  };

  var hmAlarmAdapter = {
    alarmNew: function (opts) {
      return hmApp.alarmNew(opts);
    },
    alarmCancel: function (id) {
      return hmApp.alarmCancel(id);
    }
  };

  var alarmManager = AlarmCore.createManager({
    storage: hmFsStorage,
    alarmApi: hmAlarmAdapter,
    timeApi: hmTimeAdapter,
    appId: AlarmCore.APP_ID
  });

  var sharedCtx = {
    AlarmCore: AlarmCore,
    alarmManager: alarmManager
  };

  __$$app$$__._smartAlarmCtx = sharedCtx;
  __$$app$$__.app = DeviceRuntimeCore.App({
    globalData: sharedCtx,
    onCreate: function (options) {},
    onShow: function (options) {},
    onHide: function (options) {},
    onDestroy: function (options) {},
    onError: function (error) {},
    onPageNotFound: function (obj) {},
    onUnhandledRejection: function (obj) {}
  });
  if (__$$app$$__.app) {
    __$$app$$__.app.globalData = sharedCtx;
    __$$app$$__.app._options = __$$app$$__.app._options || { globalData: sharedCtx };
  }
})();
