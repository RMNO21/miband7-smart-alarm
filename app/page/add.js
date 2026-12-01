(() => {
var __$$app$$__ = __$$hmAppManager$$__.currentApp;
var __$$module$$__ = __$$app$$__.current;

__$$module$$__.module = DeviceRuntimeCore.Page({
  onInit(param) {
    this._editId = typeof param === 'string' && param.length > 0 ? param : '';
  },

  build() {
    const editId = this._editId || '';
    let lastClickMs = 0;

    function canClick() {
      const nowMs = Date.now();
      if (nowMs - lastClickMs < 250) return false;
      lastClickMs = nowMs;
      return true;
    }

    function goHome() {
      try {
        hmApp.reloadPage({ url: 'page/index' });
      } catch (e) {
        try { hmApp.goBack(); } catch (e2) {}
      }
    }

    function getAppCtx() {
      if (__$$app$$__ && __$$app$$__._smartAlarmCtx) return __$$app$$__._smartAlarmCtx;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app.globalData) return __$$app$$__.app.globalData;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app._options) return __$$app$$__.app._options.globalData;
      return null;
    }

    try {
      try { hmUI.setLayerScrolling(false); } catch (e) {}
      try {
        hmApp.registerGestureEvent(function (event) {
          if (event === hmApp.gesture.RIGHT) {
            goHome();
            return true;
          }
          return false;
        });
      } catch (e) {}

      const ctx = getAppCtx();
      const core = ctx.AlarmCore;
      const manager = ctx.alarmManager;
      const settings = manager.loadSettings();
      const existing = editId ? manager.getAlarm(editId) : null;

      let now = { hour: 7, minute: 0, second: 0, week: 1 };
      try {
        const t = hmSensor.createSensor(hmSensor.id.TIME);
        now = { hour: t.hour, minute: t.minute, second: t.second, week: t.week || 1 };
      } catch (e) {}

      const DAY_PRESETS = [
        { label: 'Days: Mon-Fri', days: [1, 2, 3, 4, 5] },
        { label: 'Days: Daily', days: [1, 2, 3, 4, 5, 6, 7] },
        { label: 'Days: Sat-Sun', days: [6, 7] },
        { label: 'Days: Mon/Wed/Fri', days: [1, 3, 5] },
        { label: 'Days: Tue/Thu', days: [2, 4] }
      ];

      let hour = existing ? existing.hour : now.hour;
      let minute = existing ? existing.minute : now.minute;
      let snoozeSec = existing ? existing.snoozeSec : settings.defaultSnoozeSec;
      let requireSteps = existing ? existing.requireSteps : settings.defaultRequireSteps;
      const targetSteps = existing ? existing.targetSteps : settings.defaultTargetSteps;
      let mode = existing ? existing.mode : 'temp';
      let dayPresetIdx = 0;

      if (existing && Array.isArray(existing.repeatDays) && existing.repeatDays.length > 0) {
        const key = existing.repeatDays.join(',');
        for (let p = 0; p < DAY_PRESETS.length; p++) {
          if (DAY_PRESETS[p].days.join(',') === key) {
            dayPresetIdx = p;
            break;
          }
        }
      }

      hmUI.createWidget(hmUI.widget.FILL_RECT, {
        x: 0, y: 0, w: 192, h: 490, color: 0x000000
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 20, w: 168, h: 24,
        color: 0xffffff, text_size: 18,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: existing ? 'Edit Alarm' : 'New Alarm'
      });

      let hourText = null;
      let minText = null;
      let countdownText = null;
      let snoozeBtn = null;
      let stepsBtn = null;
      let modeBtn = null;
      let daysBtn = null;

      function modeLabel() {
        if (mode === 'temp') return 'Mode: Temp (Del)';
        if (mode === 'once') return 'Mode: Once (Keep)';
        return 'Mode: Repeat';
      }

      function readNow() {
        try {
          const t = hmSensor.createSensor(hmSensor.id.TIME);
          return { hour: t.hour, minute: t.minute, second: t.second, week: t.week || 1 };
        } catch (e) {
          return now;
        }
      }

      function updateLabels() {
        if (hourText) hourText.setProperty(hmUI.prop.MORE, { text: core.pad2(hour) });
        if (minText) minText.setProperty(hmUI.prop.MORE, { text: core.pad2(minute) });

        if (countdownText) {
          const curNow = readNow();
          const days = mode === 'repeat' ? DAY_PRESETS[dayPresetIdx].days : [];
          const delaySec = core.computeDelaySeconds(curNow, hour, minute, days);
          countdownText.setProperty(hmUI.prop.MORE, {
            text: 'Rings in ' + core.formatCountdown(delaySec)
          });
        }

        if (snoozeBtn) {
          snoozeBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 206, w: 168, h: 34,
            text: 'Snooze: ' + core.formatSnooze(snoozeSec)
          });
        }

        if (stepsBtn) {
          stepsBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 244, w: 168, h: 34,
            text: requireSteps ? ('Walk: ON (' + targetSteps + ' stp)') : 'Walk: OFF (Tap)',
            normal_color: requireSteps ? 0x1e4620 : 0x2c2c2e,
            press_color: requireSteps ? 0x2e6b31 : 0x48484a
          });
        }

        if (modeBtn) {
          modeBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 282, w: 168, h: 34,
            text: modeLabel(),
            normal_color: mode === 'repeat' ? 0x0a4f8f : 0x1c1c1e,
            press_color: mode === 'repeat' ? 0x0d68bd : 0x3a3a3c
          });
        }

        if (daysBtn) {
          const showDays = mode === 'repeat';
          daysBtn.setProperty(hmUI.prop.VISIBLE, showDays);
          if (showDays) {
            daysBtn.setProperty(hmUI.prop.MORE, {
              x: 12, y: 320, w: 168, h: 32,
              text: DAY_PRESETS[dayPresetIdx].label
            });
          }
        }
      }

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 16, y: 46, w: 160, h: 30,
        text: 'Fill +' + core.formatSleepHours(settings.idealSleepHours),
        color: 0xffffff, text_size: 14,
        normal_color: 0x0a84ff, press_color: 0x005bb5, radius: 10,
        click_func: function () {
          const cur = readNow();
          const target = core.computeHoursFromNow(cur, settings.idealSleepHours);
          hour = target.hour;
          minute = target.minute;
          updateLabels();
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 24, y: 80, w: 60, h: 28, text: '+', color: 0xffffff, text_size: 20,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 8,
        click_func: function () { hour = (hour + 1) % 24; updateLabels(); }
      });

      hourText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 24, y: 110, w: 60, h: 38, color: 0xffffff, text_size: 30,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, text: core.pad2(hour)
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 24, y: 150, w: 60, h: 28, text: '-', color: 0xffffff, text_size: 20,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 8,
        click_func: function () { hour = (hour + 23) % 24; updateLabels(); }
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 84, y: 110, w: 24, h: 38, color: 0x8e8e93, text_size: 28,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, text: ':'
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 108, y: 80, w: 60, h: 28, text: '+', color: 0xffffff, text_size: 20,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 8,
        click_func: function () { minute = (minute + 1) % 60; updateLabels(); }
      });

      minText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 108, y: 110, w: 60, h: 38, color: 0xffffff, text_size: 30,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, text: core.pad2(minute)
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 108, y: 150, w: 60, h: 28, text: '-', color: 0xffffff, text_size: 20,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 8,
        click_func: function () { minute = (minute + 59) % 60; updateLabels(); }
      });

      countdownText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 182, w: 168, h: 20, color: 0x30d158, text_size: 14,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: 'Rings in 0m'
      });

      snoozeBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 206, w: 168, h: 34,
        text: 'Snooze: ' + core.formatSnooze(snoozeSec),
        color: 0xffffff, text_size: 15,
        normal_color: 0x1c1c1e, press_color: 0x3a3a3c, radius: 10,
        click_func: function () {
          snoozeSec = core.nextSnoozePreset(snoozeSec);
          updateLabels();
        }
      });

      stepsBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 244, w: 168, h: 34,
        text: requireSteps ? ('Walk: ON (' + targetSteps + ' stp)') : 'Walk: OFF (Tap)',
        color: 0xffffff, text_size: 15,
        normal_color: requireSteps ? 0x1e4620 : 0x2c2c2e,
        press_color: requireSteps ? 0x2e6b31 : 0x48484a, radius: 10,
        click_func: function () {
          requireSteps = !requireSteps;
          updateLabels();
        }
      });

      modeBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 282, w: 168, h: 34,
        text: modeLabel(),
        color: 0xffffff, text_size: 15,
        normal_color: 0x1c1c1e, press_color: 0x3a3a3c, radius: 10,
        click_func: function () {
          if (mode === 'temp') mode = 'once';
          else if (mode === 'once') mode = 'repeat';
          else mode = 'temp';
          updateLabels();
        }
      });

      daysBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 320, w: 168, h: 32,
        text: DAY_PRESETS[dayPresetIdx].label,
        color: 0xffffff, text_size: 14,
        normal_color: 0x0a84ff, press_color: 0x005bb5, radius: 9,
        click_func: function () {
          dayPresetIdx = (dayPresetIdx + 1) % DAY_PRESETS.length;
          updateLabels();
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 360, w: 168, h: 44, text: 'Save Alarm', color: 0xffffff, text_size: 17,
        normal_color: 0x28a745, press_color: 0x1e7e34, radius: 13,
        click_func: function () {
          if (!canClick()) return;
          const payload = {
            hour: hour,
            minute: minute,
            snoozeSec: snoozeSec,
            requireSteps: requireSteps,
            targetSteps: targetSteps,
            mode: mode,
            repeatDays: mode === 'repeat' ? DAY_PRESETS[dayPresetIdx].days : [],
            enabled: true
          };
          if (existing) {
            manager.updateAlarm(existing.id, payload);
          } else {
            manager.addAlarm(payload);
          }
          goHome();
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 412, w: 168, h: 36, text: 'Cancel', color: 0xcccccc, text_size: 15,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 11,
        click_func: function () {
          if (!canClick()) return;
          goHome();
        }
      });

      updateLabels();
    } catch (err) {
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 10, y: 80, w: 172, h: 200, color: 0xff453a, text_size: 16,
        text_style: hmUI.text_style.WRAP, text: 'Add err: ' + String(err)
      });
    }
  },

  onDestroy() {}
});
})();
