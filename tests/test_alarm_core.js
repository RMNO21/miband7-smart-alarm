// Unit & Zepp OS 1.0 lifecycle tests for Smart Alarm (runs on GJS / SpiderMonkey)
'use strict';

function readFile(path) {
  const GLib = imports.gi.GLib;
  const [ok, bytes] = GLib.file_get_contents(path);
  if (!ok) throw new Error('Cannot read ' + path);
  return imports.byteArray.toString(bytes);
}

function loadCore() {
  const code = readFile('src/alarm_core.js');
  const scope = {};
  const fn = new Function('globalThis', 'module', code);
  const mod = { exports: {} };
  fn(scope, mod);
  return mod.exports;
}

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed++;
    print('FAIL: ' + msg);
  } else {
    passed++;
  }
}

function assertEq(actual, expected, msg) {
  if (actual !== expected) {
    failed++;
    print('FAIL: ' + msg + ' (expected ' + expected + ', got ' + actual + ')');
  } else {
    passed++;
  }
}

const AlarmCore = loadCore();

// 1. Formatting & Presets (1m -> 3m -> 5m -> 10m; 3s removed)
assertEq(AlarmCore.formatTime(7, 5), '07:05', 'formatTime pads single digits');
assertEq(AlarmCore.DEFAULT_SNOOZE_SEC, 60, 'Default snooze is 60s (1m)');
assertEq(AlarmCore.formatSnooze(60), '1m', 'formatSnooze 60s -> 1m');
assertEq(AlarmCore.nextSnoozePreset(60), 180, '1m -> 3m');
assertEq(AlarmCore.nextSnoozePreset(180), 300, '3m -> 5m');
assertEq(AlarmCore.nextSnoozePreset(300), 600, '5m -> 10m');
assertEq(AlarmCore.nextSnoozePreset(600), 60, '10m -> 1m');
assertEq(AlarmCore.nextStepPreset(20), 30, 'Step preset 20 -> 30');
assertEq(AlarmCore.nextStepPreset(50), 10, 'Step preset 50 -> 10');
assertEq(AlarmCore.formatSleepHours(6), '6h', 'formatSleepHours 6h');
assertEq(AlarmCore.formatSleepHours(7.5), '7.5h', 'formatSleepHours 7.5h');
assertEq(AlarmCore.formatCountdown(45), '1m', 'formatCountdown 45s -> 1m');
assertEq(AlarmCore.formatCountdown(3600), '1h', 'formatCountdown 3600s -> 1h');
assertEq(AlarmCore.formatCountdown(28740), '7h 59m', 'formatCountdown 28740s -> 7h 59m');

// 2. +8h and +6h Sleep Calculation
const eightH = AlarmCore.computeHoursFromNow({ hour: 23, minute: 30, second: 0 }, 8);
assertEq(eightH.hour, 7, '+8h from 23:30 -> 07:30');
assertEq(eightH.minute, 30, '+8h minute');

const sixH = AlarmCore.computeHoursFromNow({ hour: 23, minute: 0, second: 0 }, 6);
assertEq(sixH.hour, 5, '+6h from 23:00 -> 05:00');

// 3. Weekly Repeat Delay Calculation (week: 1=Mon .. 7=Sun)
// Now is Monday (1) 10:00:00, alarm is 08:00 on Wed (3) -> 1d 22h = 165600s
const repDelay = AlarmCore.computeDelaySeconds(
  { hour: 10, minute: 0, second: 0, week: 1 },
  8, 0, [3, 5]
);
assertEq(repDelay, 165600, 'Weekly repeat Mon 10:00 -> Wed 08:00');

// 4. Manager: Settings, Temp, Once, Repeat, Toggle ON/OFF
const memStore = {};
const scheduled = {};
let nextSysId = 100;
const mockNow = { hour: 22, minute: 0, second: 0, week: 1, utc: 1700000000000 };

const manager = AlarmCore.createManager({
  storage: {
    readText: function (k) { return memStore[k] || ''; },
    writeText: function (k, v) { memStore[k] = v; }
  },
  alarmApi: {
    alarmNew: function (opts) {
      const id = nextSysId++;
      scheduled[id] = opts;
      return id;
    },
    alarmCancel: function (id) {
      delete scheduled[id];
    }
  },
  timeApi: {
    now: function () { return mockNow; }
  }
});

// Change ideal sleep to 6h in settings
manager.saveSettings({ idealSleepHours: 6, defaultSnoozeSec: 60, defaultRequireSteps: true });
const q6 = manager.addQuickSleepAlarm();
assert(q6.ok, 'addQuickSleepAlarm succeeds');
assertEq(q6.alarm.hour, 4, '22:00 + 6h = 04:00');
assertEq(q6.alarm.snoozeSec, 60, 'Uses saved defaultSnoozeSec (60s)');
assertEq(q6.alarm.mode, 'temp', 'Quick sleep is temp mode');
manager.dismissAlarm(q6.alarm.id);
assertEq(manager.loadAlarms().length, 0, 'Temp alarm auto-deletes on dismiss');

// Once mode: stays in list with enabled = false after dismiss
const onceRes = manager.addAlarm({ hour: 7, minute: 0, mode: 'once', snoozeSec: 180, requireSteps: false });
assert(onceRes.ok, 'Once alarm added');
manager.dismissAlarm(onceRes.alarm.id);
const afterOnce = manager.getAlarm(onceRes.alarm.id);
assert(afterOnce !== null && afterOnce.enabled === false, 'Once alarm stays in list disabled');

// Toggle ON/OFF
const togOn = manager.toggleAlarm(onceRes.alarm.id);
assert(togOn.ok && togOn.alarm.enabled === true, 'toggleAlarm turns alarm back ON');
const togOff = manager.toggleAlarm(onceRes.alarm.id);
assert(togOff.ok && togOff.alarm.enabled === false, 'toggleAlarm turns alarm OFF');
manager.removeAlarm(onceRes.alarm.id);

// Snooze lock (>5 manual snoozes -> 30s lock) and Force Stop lock (60s lock)
const lockUnder5 = AlarmCore.getRingLocks({ manualSnoozeCount: 4 }, 0);
assert(lockUnder5.snoozeUnlocked === true, 'Snooze unlocked at 0s when <5 snoozes');
assert(lockUnder5.forceUnlocked === false && lockUnder5.forceRemainSec === 60, 'Force Stop locked for 60s');

const lockOver5_t10 = AlarmCore.getRingLocks({ manualSnoozeCount: 5 }, 10);
assert(lockOver5_t10.snoozeUnlocked === false && lockOver5_t10.snoozeRemainSec === 20, 'Snooze locked for 30s after 5 snoozes');
assert(lockOver5_t10.forceUnlocked === false && lockOver5_t10.forceRemainSec === 50, 'Force Stop 50s left at t=10s');

const lockOver5_t30 = AlarmCore.getRingLocks({ manualSnoozeCount: 5 }, 30);
assert(lockOver5_t30.snoozeUnlocked === true, 'Snooze unlocks at 30s');

const lock_t60 = AlarmCore.getRingLocks({ manualSnoozeCount: 5 }, 60);
assert(lock_t60.forceUnlocked === true, 'Force Stop unlocks at 60s');

// Snooze countdown shows 1m instead of 24h
const snzAlarm = manager.addAlarm({ hour: 22, minute: 0, snoozeSec: 60, mode: 'temp' });
assert(snzAlarm.ok, 'Alarm for snooze countdown added');
const snzRes = manager.snoozeAlarm(snzAlarm.alarm.id, false);
assert(snzRes.ok, 'Snooze succeeds');
assertEq(manager.getAlarmCountdownSec(snzRes.alarm), 60, 'Snoozed alarm countdown is 60s (not 24h)');
assertEq(AlarmCore.formatCountdown(manager.getAlarmCountdownSec(snzRes.alarm)), '1m', 'Formats snooze countdown as 1m');
manager.removeAlarm(snzAlarm.alarm.id);

// Repeat mode: reschedules on dismiss
const repRes = manager.addAlarm({ hour: 6, minute: 30, mode: 'repeat', repeatDays: [1, 3, 5] });
assert(repRes.ok, 'Repeat alarm added');
const oldSysId = repRes.alarm.sysId;
manager.dismissAlarm(repRes.alarm.id);
const afterRep = manager.getAlarm(repRes.alarm.id);
assert(afterRep !== null && afterRep.enabled === true && afterRep.sysId !== oldSysId, 'Repeat alarm reschedules on dismiss');
manager.removeAlarm(repRes.alarm.id);

// 5. Zepp OS 1.0 Runtime Mock Integration Test (with CLICK_UP + step CHANGE event)
const mockFsFiles = {};
const mockTimers = {};
let mockTimerSeq = 1;
const mockWidgetsCreated = [];
let mockSteps = 500;
let mockStepListeners = [];
let mockExited = false;
let mockBack = false;
let mockSysAlarms = {};
let mockSysAlarmId = 1;

const zeppEnv = {
  __$$hmAppManager$$__: { currentApp: { current: {} } },
  DeviceRuntimeCore: {
    App: function (opts) { return opts; },
    Page: function (opts) { return opts; }
  },
  hmUI: {
    widget: { TEXT: 1, BUTTON: 2, FILL_RECT: 3 },
    align: { CENTER_H: 1, CENTER_V: 2, LEFT: 3 },
    text_style: { WRAP: 1 },
    prop: { MORE: 1, VISIBLE: 2 },
    event: { CLICK_UP: 1 },
    setLayerScrolling: function () {},
    createWidget: function (type, props) {
      const w = { type: type, props: Object.assign({}, props), visible: true, listeners: {} };
      w.setProperty = function (prop, val) {
        if (prop === 2) w.visible = val;
        if (prop === 1 && typeof val === 'object') Object.assign(w.props, val);
      };
      w.addEventListener = function (ev, cb) { w.listeners[ev] = cb; };
      mockWidgetsCreated.push(w);
      return w;
    }
  },
  hmFS: {
    O_RDONLY: 1, O_RDWR: 2, O_CREAT: 4, O_TRUNC: 8,
    stat: function (fn) {
      if (mockFsFiles[fn] !== undefined) return [{ size: mockFsFiles[fn].byteLength }, 0];
      return [null, -1];
    },
    open: function (fn, flags) {
      if ((flags & 8) || !mockFsFiles[fn]) mockFsFiles[fn] = new ArrayBuffer(0);
      return fn;
    },
    write: function (fd, buf) { mockFsFiles[fd] = buf; },
    read: function (fd, buf) { new Uint8Array(buf).set(new Uint8Array(mockFsFiles[fd])); },
    close: function () {}
  },
  hmSensor: {
    id: { TIME: 1, STEP: 2, VIBRATE: 3 },
    event: { CHANGE: 1 },
    createSensor: function (id) {
      if (id === 1) return { hour: 23, minute: 0, second: 0, week: 1, utc: 1700000000000 };
      if (id === 2) return {
        get current() { return mockSteps; },
        addEventListener: function (ev, cb) { mockStepListeners.push(cb); },
        removeEventListener: function () { mockStepListeners = []; }
      };
      if (id === 3) return { scene: 0, start: function () {}, stop: function () {} };
      return {};
    }
  },
  hmApp: {
    gesture: { RIGHT: 1, LEFT: 2, UP: 3, DOWN: 4 },
    alarmNew: function (opts) {
      const id = mockSysAlarmId++;
      mockSysAlarms[id] = opts;
      return id;
    },
    alarmCancel: function (id) { delete mockSysAlarms[id]; },
    gotoPage: function () {},
    reloadPage: function () { mockBack = true; },
    goBack: function () { mockBack = true; },
    exit: function () { mockExited = true; },
    registerGestureEvent: function () {}
  },
  hmSetting: {
    setBrightScreen: function () {},
    setBrightScreenCancel: function () {}
  },
  timer: {
    createTimer: function (delay, repeat, cb) {
      const id = mockTimerSeq++;
      mockTimers[id] = cb;
      return id;
    },
    stopTimer: function (id) { delete mockTimers[id]; }
  }
};

function runInZeppMock(file) {
  const src = readFile(file);
  const keys = Object.keys(zeppEnv);
  const vals = keys.map(function (k) { return zeppEnv[k]; });
  const fn = new Function(keys.join(','), src);
  fn.apply(null, vals);
}

runInZeppMock('app/app.js');

// Test settings.js
runInZeppMock('app/page/settings.js');
const setPage = zeppEnv.__$$hmAppManager$$__.currentApp.current.module;
setPage.onInit();
setPage.build();
assert(mockWidgetsCreated.length > 5, 'settings.js builds widgets');

// Test add.js Snooze + Walk + Mode toggles
mockWidgetsCreated.length = 0;
runInZeppMock('app/page/add.js');
const addPage = zeppEnv.__$$hmAppManager$$__.currentApp.current.module;
addPage.onInit();
addPage.build();

const snoozeW = mockWidgetsCreated.find(function (w) { return w.props && String(w.props.text).indexOf('Snooze:') === 0; });
assert(snoozeW !== undefined, 'add.js has Snooze widget');
snoozeW.props.click_func();
assertEq(snoozeW.props.text, 'Snooze: 3m', 'Clicking Snooze updates label to 3m');
snoozeW.props.click_func();
assertEq(snoozeW.props.text, 'Snooze: 5m', 'Clicking Snooze updates label to 5m');

const walkW = mockWidgetsCreated.find(function (w) { return w.props && String(w.props.text).indexOf('Walk:') === 0; });
assert(walkW !== undefined, 'add.js has Walk widget');
walkW.props.click_func();
assertEq(walkW.props.text, 'Walk: OFF (Tap)', 'Clicking Walk turns it OFF');
walkW.props.click_func();
assertEq(walkW.props.text, 'Walk: ON (20 stp)', 'Clicking Walk turns it ON');

const saveBtn = mockWidgetsCreated.find(function (w) { return w.props && w.props.text === 'Save Alarm'; });
saveBtn.props.click_func();
assert(mockBack, 'Save Alarm calls goBack');

// Test index.js
mockWidgetsCreated.length = 0;
runInZeppMock('app/page/index.js');
const idxPage = zeppEnv.__$$hmAppManager$$__.currentApp.current.module;
idxPage.onInit();
idxPage.build();
const alarms = zeppEnv.__$$hmAppManager$$__.currentApp._smartAlarmCtx.alarmManager.loadAlarms();
assertEq(alarms.length, 1, '1 alarm visible in index');

// Test ring.js: 20 steps -> enters 30s final STOP confirmation -> tapping STOP or 30s auto-dismisses
mockWidgetsCreated.length = 0;
Object.keys(mockTimers).forEach(function (k) { delete mockTimers[k]; });
mockExited = false;
runInZeppMock('app/page/ring.js');
const ringPage = zeppEnv.__$$hmAppManager$$__.currentApp.current.module;
ringPage.onInit(alarms[0].id);
ringPage.build();
const ringTimerId = Object.keys(mockTimers)[0];
assert(ringTimerId !== undefined, 'ring.js starts 1000ms step poll timer');
mockSteps = 515;
mockTimers[ringTimerId]();
assert(!mockExited, '15 steps does not trigger final STOP');
mockSteps = 520;
mockTimers[ringTimerId]();
assert(!mockExited, '20 steps enters final STOP confirmation without immediate exit');
const stopBtn = mockWidgetsCreated.find(function (w) { return w.props && String(w.props.text).indexOf('STOP') === 0; });
assert(stopBtn !== undefined, 'STOP button is shown in final confirmation');
stopBtn.props.click_func();
assert(mockExited, 'Tapping STOP dismisses alarm and exits');
ringPage.onDestroy();

print('Tests passed: ' + passed + ', failed: ' + failed);
if (failed > 0) {
  imports.system.exit(1);
}
