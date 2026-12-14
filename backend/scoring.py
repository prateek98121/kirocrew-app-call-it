"""Scoring rules from the spec, section 4."""

from __future__ import annotations

from typing import Any

PICK_CAP = 400
MISS_PENALTY = {1: 0, 2: -25, 3: -50}


def base_points(kind: str, value: Any, answer: Any, *, tolerance: float | None,
                players: int, correct_pickers: int) -> int:
    if kind == "number":
        tol = float(tolerance or 0)
        error = abs(float(value) - float(answer))
        if tol <= 0:
            return 100 if error == 0 else 0
        return round(100 * max(0.0, 1 - error / tol))
    if int(value) != int(answer):
        return 0
    return min(PICK_CAP, round(100 * players / max(1, correct_pickers)))


def score_entries(question: dict[str, Any], answer: Any) -> list[dict[str, Any]]:
    """Return one result per entry: {user_id, name, value, multiplier, base, points}."""
    entries = question.get("entries") or []
    kind = question["kind"]
    players = len(entries)
    correct = 0 if kind == "number" else sum(1 for e in entries if int(e["value"]) == int(answer))
    results = []
    for e in entries:
        mult = int(e.get("multiplier") or 1)
        base = base_points(kind, e["value"], answer, tolerance=question.get("tolerance"),
                           players=players, correct_pickers=correct)
        points = base * mult if base > 0 else MISS_PENALTY.get(mult, 0)
        results.append({"user_id": e["user_id"], "name": e["name"], "value": e["value"],
                        "multiplier": mult, "base": base, "points": points})
    results.sort(key=lambda r: (-r["points"], r["name"].lower()))
    return results


def standings(questions: list[dict[str, Any]], season_id: str) -> list[dict[str, Any]]:
    table: dict[str, dict[str, Any]] = {}
    for q in questions:
        if q.get("season") != season_id or q.get("state") != "scored":
            continue
        for r in q.get("results") or []:
            row = table.setdefault(r["user_id"], {"user_id": r["user_id"], "name": r["name"],
                                                  "points": 0, "played": 0, "wins": 0})
            row["name"] = r["name"]
            row["points"] += r["points"]
            row["played"] += 1
            if r["base"] > 0 and r["points"] == max(x["points"] for x in q["results"]):
                row["wins"] += 1
    return sorted(table.values(), key=lambda r: (-r["points"], -r["wins"], r["name"].lower()))
