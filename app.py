from flask import Flask, render_template, request, jsonify
from datetime import datetime
from collections import deque

app = Flask(__name__)

# الحالة الافتراضية للنظام
system_state = {
    "water_level": 45,          # نسبة المياه %
    "flow_rate": 0.0,           # معدل التدفق لتر/دقيقة
    "total_liters": 124.5,      # إجمالي الاستهلاك
    "leak_detected": False,     # حالة التسريب
    "pump_state": False,        # حالة المضخة الحالية (True = ON)
    "mode": "AUTO",             # AUTO أو MANUAL
    "manual_pump": False,       # أمر المضخة في الوضع اليدوي
    "min_level": 20,            # الحد الأدنى للتشغيل التلقائي
    "max_level": 90,            # الحد الأقصى للإيقاف التلقائي
    "last_seen": "في انتظار الاتصال..."
}

# سجل القراءات للرسم البياني وسجل الأحداث
history_labels = deque(maxlen=20)
history_levels = deque(maxlen=20)
history_flows = deque(maxlen=20)
event_logs = deque(maxlen=15)

def add_log(message, level="info"):
    now = datetime.now().strftime("%H:%M:%S")
    if not event_logs or event_logs[0]["message"] != message:
        event_logs.appendleft({"time": now, "message": message, "level": level})

add_log("تم تشغيل خادم مراقبة الخزان الذكي بنجاح", "info")

@app.route("/")
def index():
    return render_template("index.html")

# 1. Endpoint يستقبل قراءات الحساسات من الـ ESP (أو وضع المحاكاة)
@app.route("/api/data", methods=["POST"])
def receive_data():
    data = request.get_json(silent=True) or {}
    now = datetime.now().strftime("%H:%M:%S")

    prev_leak = system_state["leak_detected"]
    prev_pump = system_state["pump_state"]

    system_state["water_level"] = max(0, min(100, int(data.get("water_level", system_state["water_level"]))))
    system_state["flow_rate"] = round(float(data.get("flow_rate", system_state["flow_rate"])), 2)
    if "total_liters" in data:
        system_state["total_liters"] = round(float(data["total_liters"]), 2)
    else:
        system_state["total_liters"] = round(system_state["total_liters"] + (system_state["flow_rate"] / 30.0), 2)

    system_state["leak_detected"] = bool(data.get("leak_detected", system_state["leak_detected"]))
    system_state["last_seen"] = now

    # منطق التحكم الذكي
    if system_state["leak_detected"]:
        system_state["pump_state"] = False
    elif system_state["mode"] == "MANUAL":
        system_state["pump_state"] = system_state["manual_pump"]
    else:
        if system_state["water_level"] <= system_state["min_level"]:
            system_state["pump_state"] = True
        elif system_state["water_level"] >= system_state["max_level"]:
            system_state["pump_state"] = False
        elif "pump_state" in data:
            system_state["pump_state"] = bool(data["pump_state"])

    # تسجيل الأحداث المهمة
    if system_state["leak_detected"] and not prev_leak:
        add_log("تحذير طارئ: تم اكتشاف تسريب مياه وإيقاف المضخة!", "danger")
    elif not system_state["leak_detected"] and prev_leak:
        add_log("تم حل مشكلة التسريب وعودة النظام للوضع الطبيعي", "success")

    if system_state["pump_state"] and not prev_pump:
        add_log(f"بدء تشغيل المضخة ({system_state['mode']})", "info")
    elif not system_state["pump_state"] and prev_pump:
        add_log("تم إيقاف المضخة", "info")

    history_labels.append(now)
    history_levels.append(system_state["water_level"])
    history_flows.append(system_state["flow_rate"])

    return jsonify({"status": "ok", "pump_state": system_state["pump_state"]})

# 2. Endpoint يبعت الأوامر للـ ESP
@app.route("/api/control", methods=["GET", "POST"])
def control():
    if request.method == "POST":
        data = request.get_json(silent=True) or {}
        if "mode" in data and data["mode"] in ["AUTO", "MANUAL"]:
            system_state["mode"] = data["mode"]
            add_log(f"تم تغيير وضع التشغيل إلى {system_state['mode']}", "info")
        if "manual_pump" in data:
            system_state["manual_pump"] = bool(data["manual_pump"])
            if system_state["mode"] == "MANUAL" and not system_state["leak_detected"]:
                system_state["pump_state"] = system_state["manual_pump"]
                add_log(f"تحكم يدوي: المضخة {'تعمل' if system_state['pump_state'] else 'متوقفة'}", "info")
        if "min_level" in data and "max_level" in data:
            min_v = int(data["min_level"])
            max_v = int(data["max_level"])
            if 0 <= min_v < max_v <= 100:
                system_state["min_level"] = min_v
                system_state["max_level"] = max_v
                add_log(f"تحديث حدود التشغيل التلقائي: من {min_v}% إلى {max_v}%", "success")
        return jsonify({"status": "updated", "state": system_state})

    return jsonify({
        "mode": system_state["mode"],
        "manual_pump": system_state["manual_pump"],
        "pump_state": system_state["pump_state"],
        "min_level": system_state["min_level"],
        "max_level": system_state["max_level"],
        "leak_detected": system_state["leak_detected"]
    })

# 3. Endpoint لتحديث واجهة الويب كل ثانيتين
@app.route("/api/status", methods=["GET"])
def status():
    return jsonify({
        "state": system_state,
        "history": {
            "labels": list(history_labels),
            "levels": list(history_levels),
            "flows": list(history_flows)
        },
        "logs": list(event_logs)
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)