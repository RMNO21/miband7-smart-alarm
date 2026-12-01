(() => {
var __$$app$$__ = __$$hmAppManager$$__.currentApp;
var __$$module$$__ = __$$app$$__.current;

__$$module$$__.module = DeviceRuntimeCore.Page({
  onInit() {},

  build() {
    let msgTimer = null;
    const slots = [];
    let alarms = [];
    let statusText = null;
    let sleepBtn = null;
    let lastSleepLabel = '';
    let lastStatusLabel = '';
    let lastClickMs = 0;

    function canClick() {
      const nowMs = Date.now();
      if (nowMs - lastClickMs < 300) return false;
      lastClickMs = nowMs;
      return true;
    }

    function getAppCtx() {
      if (__$$app$$__ && __$$app$$__._smartAlarmCtx) return __$$app$$__._smartAlarmCtx;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app.globalData) return __$$app$$__.app.globalData;
      if (__$$app$$__ && __$$app$$__.app && __$$app$$__.app._options) return __$$app$$__.app._options.globalData;
      return null;
    }

    function refreshList() {
      const ctx = getAppCtx();
      const manager = ctx && ctx.alarmManager;
      if (!manager) return;

      const core = ctx.AlarmCore;
      const settings = manager.loadSettings();
      const sleepTxt = '+' + core.formatSleepHours(settings.idealSleepHours) + ' Sleep';
      if (sleepBtn && sleepTxt !== lastSleepLabel) {
        lastSleepLabel = sleepTxt;
        sleepBtn.setProperty(hmUI.prop.MORE, {
          x: 12, y: 62, w: 168, h: 46, text: sleepTxt
        });
      }

      const list = manager.loadAlarms();
      alarms = list;

      const nextInfo = manager.getNextAlarm();
      const statusTxt = nextInfo
        ? ('Next: ' + core.formatTime(nextInfo.alarm.hour, nextInfo.alarm.minute) + ' (' + core.formatCountdown(nextInfo.delaySec) + ')')
        : (list.length === 0 ? 'No alarms set' : 'All alarms OFF');

      if (statusText && statusTxt !== lastStatusLabel) {
        lastStatusLabel = statusTxt;
        statusText.setProperty(hmUI.prop.MORE, { text: statusTxt });
      }

      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (i < list.length) {
          const a = list[i];
          const rep = core.formatRepeatSummary(a.mode, a.repeatDays);
          const cd = a.enabled ? ('In ' + core.formatCountdown(manager.getAlarmCountdownSec(a))) : 'OFF';
          const info = cd + ' | ' + core.formatSnooze(a.snoozeSec) + ' | ' + rep;
          const timeStr = core.formatTime(a.hour, a.minute);
          const rowKey = timeStr + '|' + info + '|' + (a.enabled ? '1' : '0');

          if (!slot.visible) {
            slot.visible = true;
            slot.bg.setProperty(hmUI.prop.VISIBLE, true);
            slot.editBtn.setProperty(hmUI.prop.VISIBLE, true);
            slot.info.setProperty(hmUI.prop.VISIBLE, true);
            slot.togBtn.setProperty(hmUI.prop.VISIBLE, true);
            slot.delBtn.setProperty(hmUI.prop.VISIBLE, true);
          }

          if (slot.lastKey !== rowKey) {
            slot.lastKey = rowKey;
            slot.editBtn.setProperty(hmUI.prop.MORE, {
              x: 12, y: slot.rowY + 4, w: 92, h: 28,
              text: timeStr,
              color: a.enabled ? 0xffffff : 0x6e6e73
            });
            slot.info.setProperty(hmUI.prop.MORE, { text: info });
            slot.togBtn.setProperty(hmUI.prop.MORE, {
              x: 106, y: slot.rowY + 10, w: 38, h: 36,
              text: a.enabled ? 'ON' : 'OFF',
              color: a.enabled ? 0xffffff : 0xaeaeb2,
              normal_color: a.enabled ? 0x28a745 : 0x3a3a3c,
              press_color: a.enabled ? 0x1e7e34 : 0x48484a
            });
          }
        } else if (slot.visible) {
          slot.visible = false;
          slot.lastKey = '';
          slot.bg.setProperty(hmUI.prop.VISIBLE, false);
          slot.editBtn.setProperty(hmUI.prop.VISIBLE, false);
          slot.info.setProperty(hmUI.prop.VISIBLE, false);
          slot.togBtn.setProperty(hmUI.prop.VISIBLE, false);
          slot.delBtn.setProperty(hmUI.prop.VISIBLE, false);
        }
      }
    }

    function showToast(msg) {
      if (!statusText) return;
      lastStatusLabel = msg;
      statusText.setProperty(hmUI.prop.MORE, { text: msg });
      if (msgTimer) {
        try { timer.stopTimer(msgTimer); } catch (e) {}
        msgTimer = null;
      }
      msgTimer = timer.createTimer(2200, 2200, function () {
        if (msgTimer) {
          try { timer.stopTimer(msgTimer); } catch (e) {}
          msgTimer = null;
        }
        refreshList();
      });
    }

    function navigateTo(url, param) {
      if (msgTimer) {
        try { timer.stopTimer(msgTimer); } catch (e) {}
        msgTimer = null;
      }
      try {
        hmApp.reloadPage(param ? { url: url, param: param } : { url: url });
      } catch (e) {
        try { hmApp.gotoPage(param ? { url: url, param: param } : { url: url }); } catch (e2) {}
      }
    }

    this._cleanup = function () {
      if (msgTimer) {
        try { timer.stopTimer(msgTimer); } catch (e) {}
        msgTimer = null;
      }
    };
    this._refresh = refreshList;

    try {
      try { hmUI.setLayerScrolling(false); } catch (e) {}
      try {
        hmApp.registerGestureEvent(function (event) {
          if (event === hmApp.gesture.RIGHT) {
            try { hmApp.exit(); } catch (e) {}
            return true;
          }
          return false;
        });
      } catch (e) {}

      hmUI.createWidget(hmUI.widget.FILL_RECT, {
        x: 0, y: 0, w: 192, h: 490, color: 0x000000
      });

      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 24, y: 22, w: 144, h: 32,
        color: 0xffffff, text_size: 20,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: 'Smart Alarm'
      });

      sleepBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 62, w: 168, h: 46,
        text: '+8h Sleep', color: 0xffffff, text_size: 19,
        normal_color: 0x0a84ff, press_color: 0x005bb5, radius: 15,
        click_func: function () {
          if (!canClick()) return;
          const ctx = getAppCtx();
          if (!ctx || !ctx.alarmManager) {
            showToast('Ctx err');
            return;
          }
          const res = ctx.alarmManager.addQuickSleepAlarm();
          if (res.ok) {
            const cd = ctx.AlarmCore.formatCountdown(ctx.alarmManager.getAlarmCountdownSec(res.alarm));
            refreshList();
            showToast('In ' + cd + ' (' + ctx.AlarmCore.formatTime(res.alarm.hour, res.alarm.minute) + ')');
          } else {
            showToast(res.error === 'MAX_ALARMS' ? 'Max 3 alarms' : 'Failed');
          }
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 12, y: 116, w: 110, h: 42,
        text: '+ Alarm', color: 0xffffff, text_size: 17,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 14,
        click_func: function () {
          if (!canClick()) return;
          navigateTo('page/add');
        }
      });

      hmUI.createWidget(hmUI.widget.BUTTON, {
        x: 128, y: 116, w: 52, h: 42,
        text: 'Set', color: 0xffffff, text_size: 15,
        normal_color: 0x2c2c2e, press_color: 0x48484a, radius: 14,
        click_func: function () {
          if (!canClick()) return;
          navigateTo('page/settings');
        }
      });

      statusText = hmUI.createWidget(hmUI.widget.TEXT, {
        x: 10, y: 166, w: 172, h: 22,
        color: 0x30d158, text_size: 13,
        align_h: hmUI.align.CENTER_H, align_v: hmUI.align.CENTER_V,
        text: 'No alarms set'
      });

      // 3 clean slots to keep native widget count minimal (<= 21 widgets)
      const startY = 196;
      const rowStep = 68;
      for (let i = 0; i < 3; i++) {
        const rowY = startY + i * rowStep;
        const idx = i;

        const bg = hmUI.createWidget(hmUI.widget.FILL_RECT, {
          x: 8, y: rowY, w: 176, h: 60, color: 0x1c1c1e, radius: 14
        });

        const editBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
          x: 12, y: rowY + 4, w: 92, h: 30,
          text: '00:00', color: 0xffffff, text_size: 22,
          normal_color: 0x1c1c1e, press_color: 0x2c2c2e, radius: 8,
          click_func: function () {
            if (!canClick()) return;
            if (idx < alarms.length && alarms[idx]) {
              navigateTo('page/add', alarms[idx].id);
            }
          }
        });

        const infoW = hmUI.createWidget(hmUI.widget.TEXT, {
          x: 14, y: rowY + 36, w: 90, h: 18,
          color: 0x8e8e93, text_size: 11,
          align_h: hmUI.align.LEFT, align_v: hmUI.align.CENTER_V,
          text: 'In 8h | 1m | Tmp'
        });

        const togBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
          x: 106, y: rowY + 12, w: 38, h: 36,
          text: 'ON', color: 0xffffff, text_size: 13,
          normal_color: 0x28a745, press_color: 0x1e7e34, radius: 10,
          click_func: function () {
            if (!canClick()) return;
            if (idx < alarms.length && alarms[idx]) {
              const ctx = getAppCtx();
              ctx.alarmManager.toggleAlarm(alarms[idx].id);
              refreshList();
            }
          }
        });

        const delBtn = hmUI.createWidget(hmUI.widget.BUTTON, {
          x: 148, y: rowY + 12, w: 30, h: 36,
          text: 'X', color: 0xffffff, text_size: 14,
          normal_color: 0x8e2424, press_color: 0xc62828, radius: 10,
          click_func: function () {
            if (!canClick()) return;
            if (idx < alarms.length && alarms[idx]) {
              const ctx = getAppCtx();
              ctx.alarmManager.removeAlarm(alarms[idx].id);
              refreshList();
            }
          }
        });

        bg.setProperty(hmUI.prop.VISIBLE, false);
        editBtn.setProperty(hmUI.prop.VISIBLE, false);
        infoW.setProperty(hmUI.prop.VISIBLE, false);
        togBtn.setProperty(hmUI.prop.VISIBLE, false);
        delBtn.setProperty(hmUI.prop.VISIBLE, false);

        slots.push({
          rowY: rowY,
          visible: false,
          lastKey: '',
          bg: bg,
          editBtn: editBtn,
          info: infoW,
          togBtn: togBtn,
          delBtn: delBtn
        });
      }

      refreshList();
    } catch (err) {
      hmUI.createWidget(hmUI.widget.TEXT, {
        x: 10, y: 80, w: 172, h: 200, color: 0xff453a, text_size: 16,
        text_style: hmUI.text_style.WRAP, text: 'UI err: ' + String(err)
      });
    }
  },

  onShow() {
    if (this._refresh) {
      try { this._refresh(); } catch (e) {}
    }
  },

  onDestroy() {
    if (this._cleanup) {
      try { this._cleanup(); } catch (e) {}
    }
  }
});
})();
