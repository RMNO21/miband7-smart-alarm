(() => {
var __$$app$$__ = __$$hmAppManager$$__.currentApp;
var __$$module$$__ = __$$app$$__.current;

__$$module$$__.module = DeviceRuntimeCore.Page({
  onInit(param) {
    if (typeof param === 'string') {
      this._alarmId = param;
    } else if (param && typeof param.param === 'string') {
      this._alarmId = param.param;
    } else {
      this._alarmId = '';
    }
  },

  build() {
    const alarmId = this._alarmId || '';
    let alarm = null;
    let vibrate = null;
    let stepSensor = null;
    let startSteps = 0;
    let pollTimer = null;
    let elapsedSec = 0;
    let finalConfirm = false;
    let finalElapsedSec = 0;
    let forceTaps = 0;
    let finished = false;
    let hwStopped = false;
    let sensorBroken = false;

    let progressText = null;
    let rawStepText = null;
    let snoozeBtn = null;
    let dismissBtn = null;
    let forceBtn = null;
    let lastWalked = -1;
    let lastCurSteps = -1;
    let lastLockKey = '';

    function getAppCtx() {
      if (__$$app$$__ && __$$app$$__._smartAlarmCtx) return __$$app$$__._smartAlarmCtx;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app.globalData) return __$$app$$__.app.globalData;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app._options) return __$$app$$__.app._options.globalData;
      return null;
    }

    function stopVibration() {
      if (vibrate) {
        try { vibrate.stop(); } catch (e) {}
      }
    }

    function triggerVibration() {
      if (!vibrate || finished) return;
      try {
        vibrate.stop();
        vibrate.scene = 5;
        vibrate.start();
      } catch (e) {}
    }

    function stopHardware() {
      if (hwStopped) return;
      hwStopped = true;
      if (pollTimer) {
        try { timer.stopTimer(pollTimer); } catch (e) {}
        pollTimer = null;
      }
      stopVibration();
      try { hmSetting.setBrightScreenCancel(); } catch (e) {}
    }

    this._cleanup = stopHardware;

    function safeExit() {
      finished = true;
      stopHardware();
      try { hmApp.exit(); } catch (e) {}
    }

    function dismissAndExit() {
      if (finished) return;
      finished = true;
      stopHardware();
      try { getAppCtx().alarmManager.dismissAlarm(alarmId); } catch (e) {}
      try { hmApp.exit(); } catch (e) {}
    }

    function snoozeAndExit(isAuto) {
      if (finished) return;
      finished = true;
      stopHardware();
      try { getAppCtx().alarmManager.snoozeAlarm(alarmId, Boolean(isAuto)); } catch (e) {}
      try { hmApp.exit(); } catch (e) {}
    }

    function enterFinalConfirm() {
      if (finalConfirm || finished) return;
      finalConfirm = true;
      finalElapsedSec = 0;

      if (snoozeBtn) {
        snoozeBtn.setProperty(hmUI.prop.VISIBLE, false);
      }
      if (forceBtn) {
        forceBtn.setProperty(hmUI.prop.VISIBLE, false);
      }
      if (progressText) {
        progressText.setProperty(hmUI.prop.MORE, {
          text: 'Goal Reached!',
          color: 0x30d158
        });
      }
      if (dismissBtn) {
        dismissBtn.setProperty(hmUI.prop.MORE, {
          x: 14, y: 200, w: 164, h: 90,
          text: 'STOP (30s)',
          color: 0xffffff,
          normal_color: 0x28a745,
          press_color: 0x1e7e34
        });
      }
      triggerVibration();
    }

    function updateFinalConfirmUI() {
      const rem = Math.max(0, 30 - finalElapsedSec);
      if (dismissBtn) {
        dismissBtn.setProperty(hmUI.prop.MORE, {
          x: 14, y: 200, w: 164, h: 90,
          text: 'STOP (' + rem + 's)',
          color: 0xffffff,
          normal_color: 0x28a745,
          press_color: 0x1e7e34
        });
      }
    }

    function updateLockButtons() {
      if (finished || !alarm || finalConfirm) return;
      const core = getAppCtx().AlarmCore;
      const locks = core.getRingLocks(alarm, elapsedSec);
      const lockKey = (locks.snoozeUnlocked ? '1' : locks.snoozeRemainSec) + '|' +
                      (locks.forceUnlocked ? '1' : locks.forceRemainSec);
      if (lockKey === lastLockKey) return;
      lastLockKey = lockKey;

      if (snoozeBtn) {
        snoozeBtn.setProperty(hmUI.prop.MORE, {
          x: 14, y: 156, w: 164, h: 70,
          text: locks.snoozeUnlocked
            ? ('Snooze (' + core.formatSnooze(alarm.snoozeSec) + ')')
            : ('Snooze (' + locks.snoozeRemainSec + 's)'),
          normal_color: locks.snoozeUnlocked ? 0xff9500 : 0x3a2a0a,
          press_color: locks.snoozeUnlocked ? 0xcc7700 : 0x3a2a0a,
          color: locks.snoozeUnlocked ? 0xffffff : 0xaeaeb2
        });
      }

      if (forceBtn) {
        forceBtn.setProperty(hmUI.prop.MORE, {
          x: 24, y: 352, w: 144, h: 44,
          text: locks.forceUnlocked
            ? ('Force Stop (' + forceTaps + '/5)')
            : ('Force (' + locks.forceRemainSec + 's)'),
          normal_color: locks.forceUnlocked ? 0x5c1a1a : 0x241414,
          press_color: locks.forceUnlocked ? 0x8e2424 : 0x241414,
          color: locks.forceUnlocked ? 0xff6b6b : 0x6e6e73
        });
      }
    }

    function checkSteps() {
      if (finished || !alarm || !alarm.requireSteps || sensorBroken || finalConfirm) return;
      if (!stepSensor) {
        sensorBroken = true;
        if (rawStepText) rawStepText.setProperty(hmUI.prop.MORE, { text: 'Sensor N/A - Unlocked' });
        if (dismissBtn) {
          dismissBtn.setProperty(hmUI.prop.MORE, {
            x: 14, y: 242, w: 164, h: 64,
            text: 'Dismiss', color: 0xffffff, normal_color: 0x28a745, press_color: 0x1e7e34
          });
        }
        return;
      }
      try {
        const ctx = getAppCtx();
        const core = ctx.AlarmCore;
        const rawVal = stepSensor.current;
        if (rawVal === undefined || rawVal === null || isNaN(Number(rawVal))) {
          sensorBroken = true;
          if (rawStepText) rawStepText.setProperty(hmUI.prop.MORE, { text: 'Sensor N/A - Unlocked' });
          if (dismissBtn) {
            dismissBtn.setProperty(hmUI.prop.MORE, {
              x: 14, y: 242, w: 164, h: 64,
              text: 'Dismiss', color: 0xffffff, normal_color: 0x28a745, press_color: 0x1e7e34
            });
          }
          return;
        }

        const curSteps = Number(rawVal);
        const prog = core.computeStepProgress(startSteps, curSteps, alarm.targetSteps);
        if (prog.newStartSteps !== startSteps) {
          startSteps = prog.newStartSteps;
          ctx.alarmManager.setAlarmStartSteps(alarmId, startSteps);
        }

        if (prog.walked !== lastWalked) {
          lastWalked = prog.walked;
          if (progressText) {
            progressText.setProperty(hmUI.prop.MORE, {
              text: 'Walk: ' + prog.walked + ' / ' + alarm.targetSteps
            });
          }
          if (dismissBtn) {
            dismissBtn.setProperty(hmUI.prop.MORE, {
              x: 14, y: 242, w: 164, h: 64,
              text: 'Locked (' + prog.walked + '/' + alarm.targetSteps + ')'
            });
          }
        }
        if (curSteps !== lastCurSteps) {
          lastCurSteps = curSteps;
          if (rawStepText) {
            rawStepText.setProperty(hmUI.prop.MORE, { text: 'Band steps: ' + curSteps });
          }
        }

        if (prog.done) {
          enterFinalConfirm();
        }
      } catch (e) {}
    }

    try {
      try { hmUI.setLayerScrolling(false); } catch (e) {}

      const ctx = getAppCtx();
      if (!ctx || !ctx.alarmManager) {
        pollTimer = timer.createTimer(200, 200, function () { safeExit(); });
        return;
      }

      alarm = ctx.alarmManager.getAlarm(alarmId);
      if (!alarm) {
        pollTimer = timer.createTimer(200, 200, function () { safeExit(); });
        return;
      }

      try { hmSetting.setBrightScreen(340); } catch (e) {}

      try {
        stepSensor = hmSensor.createSensor(hmSensor.id.STEP);
        const initialCur = Number(stepSensor.current) || 0;
        if (typeof alarm.startSteps === 'number' && alarm.startSteps >= 0) {
          startSteps = alarm.startSteps;
        } else {
          startSteps = ctx.alarmManager.setAlarmStartSteps(alarmId, initialCur);
        }
      } catch (e) {
        stepSensor = null;
      }

      try {
        hmApp.registerGestureEvent(function (event) {
          if (event === hmApp.gesture.RIGHT) {
            if (finalConfirm) {
              dismissAndExit();
              return true;
            }
            if (alarm && alarm.requireSteps && !sensorBroken && !finished) {
              return true;
            }
          }
          return false;
        });
      } catch (e) {}

      try {
        vibrate = hmSensor.createSensor(hmSensor.id.VIBRATE);
      } catch (e) {
        vibrate = null;
      }
      triggerVibration();

      const core = ctx.AlarmCore;

      hmUI.createWidget(hmUI.widget.FILL_RECT, {
        x: 0, y: 0, w: 192, h: 490, color: 0x000000
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 28, w: 168, h: 44, color: 0xffffff, text_size: 38,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: core.formatTime(alarm.hour, alarm.minute)
      });

      progressText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 78, w: 168, h: 36,
        color: alarm.requireSteps ? 0xffd60a : 0x30d158,
        text_size: 20, align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: alarm.requireSteps ? ('Walk: 0 / ' + alarm.targetSteps) : 'Alarm Ringing!'
      });

      rawStepText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 116, w: 168, h: 24,
        color: 0x8e8e93, text_size: 13,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: alarm.requireSteps ? ('Band steps: ' + (stepSensor ? Number(stepSensor.current) || 0 : 'N/A')) : ''
      });

      snoozeBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 14, y: 156, w: 164, h: 70,
        text: 'Snooze (' + core.formatSnooze(alarm.snoozeSec) + ')',
        color: 0xffffff, text_size: 19,
        normal_color: 0xff9500, press_color: 0xcc7700, radius: 18,
        click_func: function () {
          if (finalConfirm) return;
          const locks = core.getRingLocks(alarm, elapsedSec);
          if (locks.snoozeUnlocked) {
            snoozeAndExit(false);
          }
        }
      });

      dismissBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 14, y: 242, w: 164, h: 64,
        text: alarm.requireSteps ? ('Locked (0/' + alarm.targetSteps + ')') : 'Dismiss',
        color: alarm.requireSteps ? 0x8e8e93 : 0xffffff, text_size: 18,
        normal_color: alarm.requireSteps ? 0x1c1c1e : 0x28a745,
        press_color: alarm.requireSteps ? 0x1c1c1e : 0x1e7e34, radius: 16,
        click_func: function () {
          if (finalConfirm || !alarm.requireSteps || sensorBroken) {
            dismissAndExit();
          }
        }
      });

      forceBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 24, y: 352, w: 144, h: 44,
        text: 'Force (60s)', color: 0x6e6e73, text_size: 14,
        normal_color: 0x241414, press_color: 0x241414, radius: 12,
        click_func: function () {
          if (finalConfirm) return;
          const locks = core.getRingLocks(alarm, elapsedSec);
          if (!locks.forceUnlocked) return;
          forceTaps += 1;
          if (forceTaps >= 5) {
            dismissAndExit();
          } else if (forceBtn) {
            forceBtn.setProperty(hmUI.prop.MORE, {
              x: 24, y: 352, w: 144, h: 44,
              text: 'Force Stop (' + forceTaps + '/5)'
            });
          }
        }
      });

      checkSteps();
      updateLockButtons();

      // 1000ms timer: re-triggers vibration every 2s so it never goes quiet,
      // checks steps, updates locks, and handles 30s final STOP auto-dismiss.
      pollTimer = timer.createTimer(1000, 1000, function () {
        if (finished) return;

        if (finalConfirm) {
          finalElapsedSec += 1;
          if (finalElapsedSec % 2 === 0) {
            triggerVibration();
          }
          updateFinalConfirmUI();
          if (finalElapsedSec >= 30) {
            dismissAndExit();
          }
          return;
        }

        elapsedSec += 1;
        if (elapsedSec % 2 === 0) {
          triggerVibration();
        }

        checkSteps();
        updateLockButtons();

        if (!finalConfirm && elapsedSec >= core.RING_TIMEOUT_SEC) {
          snoozeAndExit(true);
        }
      });
    } catch (err) {
      stopHardware();
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 10, y: 80, w: 172, h: 200, color: 0xff453a, text_size: 16,
        text_style: hmUI.text_style.WRAP, text: 'Ring err: ' + String(err)
      });
    }
  },

  onDestroy() {
    if (this._cleanup) {
      try { this._cleanup(); } catch (e) {}
    }
  }
});
})();
