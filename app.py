import os, json, uuid
from functools import wraps
import requests
from flask import Flask, request, jsonify

app = Flask(__name__, static_folder="static", static_url_path="")

class ApiError(Exception):
    pass

def call(payload):
    payload["secret"] = os.environ["SCRIPT_SECRET"]
    r = requests.post(os.environ["SCRIPT_URL"], data=json.dumps(payload),
                      headers={"Content-Type": "text/plain"}, timeout=30)
    r.raise_for_status()
    try:
        d = r.json()
    except ValueError:
        raise ApiError("Sheet script did not answer correctly. Check the deployment access is 'Anyone'.")
    if d.get("error"):
        raise ApiError(d["error"])
    return d

@app.errorhandler(Exception)
def fail(e):
    return jsonify(error=str(e)), 400

def need_pin(f):
    @wraps(f)
    def w(*a, **k):
        if request.headers.get("X-PIN") != os.environ.get("APP_PIN", ""):
            return jsonify(error="Wrong PIN"), 401
        return f(*a, **k)
    return w

def num(d, k):
    try: return float(d.get(k) or 0)
    except ValueError: return 0.0

def build(d, tid=None):
    s, e = num(d, "start_odo"), num(d, "end_odo")
    dist = max(e - s, 0)
    lit, price, other = num(d, "fuel_l"), num(d, "price_l"), num(d, "other")
    fuel = round(lit * price, 2)
    full = bool(d.get("full_tank"))
    mileage = round(dist / lit, 2) if (lit and full and dist) else ""
    return [tid or "t" + uuid.uuid4().hex[:8], d.get("date", ""), d.get("name", ""), s, e, dist,
            lit, price, fuel, other, round(fuel + other, 2), mileage,
            "Yes" if full else "No", d.get("notes", "")]

def to_dict(r):
    r = list(r) + [""] * (14 - len(r))
    keys = ["id", "date", "name", "start_odo", "end_odo", "distance", "fuel_l", "price_l",
            "fuel_cost", "other", "total", "mileage", "full_tank", "notes"]
    t = dict(zip(keys, r))
    t["full_tank"] = t["full_tank"] == "Yes"
    return t

@app.get("/api/trips")
@need_pin
def list_trips():
    rows = call({"action": "list"})["rows"]
    return jsonify([to_dict(r) for r in rows if r and r[0]])

@app.post("/api/trips")
@need_pin
def add_trip():
    call({"action": "add", "row": build(request.json)})
    return jsonify(ok=True)

@app.put("/api/trips/<tid>")
@need_pin
def edit_trip(tid):
    call({"action": "update", "id": tid, "row": build(request.json, tid)})
    return jsonify(ok=True)

@app.delete("/api/trips/<tid>")
@need_pin
def del_trip(tid):
    call({"action": "delete", "id": tid})
    return jsonify(ok=True)

@app.get("/")
def home():
    return app.send_static_file("index.html")

if __name__ == "__main__":
    app.run(debug=True)
