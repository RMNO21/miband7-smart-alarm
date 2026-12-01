(() => {
var __$$app$$__ = __$$hmAppManager$$__.currentApp;
var __$$module$$__ = __$$app$$__.current;

__$$module$$__.module = DeviceRuntimeCore.Page({
  onInit() {},

  build() {
    let lastClickMs = 0;

    function canClick() {
      const nowMs = Date.now();
      if (nowMs - lastClickMs < 200) return false;
      lastClickMs = nowMs;
      return true;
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
            try { hmApp.reloadPage({ url: 'page/index' }); } catch (e) {
              try { hmApp.goBack(); } catch (e2) {}
            }
            return true;
          }
          return false;
        });
      } catch (e) {}

      const ctx = getAppCtx();
      const core = ctx.AlarmCore;
      const manager = ctx.alarmManager;
      const cur = manager.loadSettings();

      let idealSleepHours = cur.idealSleepHours;
      let defaultSnoozeSec = cur.defaultSnoozeSec;
      let defaultRequireSteps = cur.defaultRequireSteps;
      let defaultTargetSteps = cur.defaultTargetSteps;

      hmUI.createWidget(hmUI.widget.FILL_RECT, {
        x: 0, y: 0, w: 192, h: 490, color: 0x000000
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 24, y: 24, w: 144, h: 28, color: 0xffffff, text_size: 20,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, text: 'Settings'
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 12, y: 60, w: 168, h: 22, color: 0xa0a0a5, text_size: 14,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V, text: 'Ideal Sleep Duration'
      });

      let sleepText = null;
      let snoozeBtn = null;
      let walkBtn = null;
      let stepsGoalBtn = null;

      function updateUI() {
        if (sleepText) {
          sleepText.setProperty(hmUI.prop.MORE, { text: core.formatSleepHours(idealSleepHours) });
        }
        if (snoozeBtn) {
          snoozeBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 154, w: 168, h: 42,
            text: 'Def Snooze: ' + core.formatSnooze(defaultSnoozeSec)
          });
        }
        if (walkBtn) {
          walkBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 206, w: 168, h: 42,
            text: defaultRequireSteps ? 'Def Walk: ON' : 'Def Walk: OFF',
            normal_color: defaultRequireSteps ? 0x1e4620 : 0x2c2c2e,
            press_color: defaultRequireSteps ? 0x2e6b31 : 0x48484a
          });
        }
        if (stepsGoalBtn) {
          stepsGoalBtn.setProperty(hmUI.prop.MORE, {
            x: 12, y: 258, w: 168, h: 42,
            text: 'Walk Goal: ' + defaultTargetSteps + ' stp'
          });
        }
      }

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 16, y: 90, w: 46, h: 44, text: '-', color: 0xffffff, text_size: 24,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 12,
        click_func: function () {
          idealSleepHours = Math.max(4, Math.round((idealSleepHours - 0.5) * 10) / 10);
          updateUI();
        }
      });

      sleepText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 66, y: 90, w: 60, h: 44, color: 0xffffff, text_size: 24,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: core.formatSleepHours(idealSleepHours)
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 130, y: 90, w: 46, h: 44, text: '+', color: 0xffffff, text_size: 24,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 12,
        click_func: function () {
          idealSleepHours = Math.min(12, Math.round((idealSleepHours + 0.5) * 10) / 10);
          updateUI();
        }
      });

      snoozeBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 154, w: 168, h: 42,
        text: 'Def Snooze: ' + core.formatSnooze(defaultSnoozeSec),
        color: 0xffffff, text_size: 16,
        normal_color: 0x1c1c1e, press_color: 0x3a3a3c, radius: 12,
        click_func: function () {
          defaultSnoozeSec = core.nextSnoozePreset(defaultSnoozeSec);
          updateUI();
        }
      });

      walkBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 206, w: 168, h: 42,
        text: defaultRequireSteps ? 'Def Walk: ON' : 'Def Walk: OFF',
        color: 0xffffff, text_size: 16,
        normal_color: defaultRequireSteps ? 0x1e4620 : 0x2c2c2e,
        press_color: defaultRequireSteps ? 0x2e6b31 : 0x48484a, radius: 12,
        click_func: function () {
          defaultRequireSteps = !defaultRequireSteps;
          updateUI();
        }
      });

      stepsGoalBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 258, w: 168, h: 42,
        text: 'Walk Goal: ' + defaultTargetSteps + ' stp',
        color: 0xffffff, text_size: 16,
        normal_color: 0x1c1c1e, press_color: 0x3a3a3c, radius: 12,
        click_func: function () {
          defaultTargetSteps = core.nextStepPreset(defaultTargetSteps);
          updateUI();
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 340, w: 168, h: 48, text: 'Save Settings', color: 0xffffff, text_size: 17,
        normal_color: 0x28a745, press_color: 0x1e7e34, radius: 14,
        click_func: function () {
          if (!canClick()) return;
          manager.saveSettings({
            idealSleepHours: idealSleepHours,
            defaultSnoozeSec: defaultSnoozeSec,
            defaultRequireSteps: defaultRequireSteps,
            defaultTargetSteps: defaultTargetSteps
          });
          try { hmApp.reloadPage({ url: 'page/index' }); } catch (e) {
            try { hmApp.goBack(); } catch (e2) {}
          }
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 398, w: 168, h: 40, text: 'Back', color: 0xcccccc, text_size: 15,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 12,
        click_func: function () {
          try { hmApp.reloadPage({ url: 'page/index' }); } catch (e) {
            try { hmApp.goBack(); } catch (e2) {}
          }
        }
      });
    } catch (err) {
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 10, y: 80, w: 172, h: 200, color: 0xff453a, text_size: 16,
        text_style: hmUI.text_style.WRAP, text: 'Set err: ' + String(err)
      });
    }
  },

  onDestroy() {}
});
})();
