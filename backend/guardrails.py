"""Question checks from the spec, section 8.

Milestone 1 ships the keyword check. The agent check for questions about named
colleagues arrives in milestone 3; until then the commissioner is the only one
who can create questions and the keyword list covers the common cases.
"""

from __future__ import annotations

import re

_MONEY = [
    r"\$\s?\d", r"\bdollars?\b", r"\bbucks\b", r"\bcash\b", r"\bmoney\b", r"\bgift ?cards?\b",
    r"\bprizes?\b", r"\bwager\b", r"\bbets?\b", r"\bbetting\b", r"\bstakes?\b", r"\bpayout\b", r"\bvenmo\b",
]
_PEOPLE = [
    r"\bpromot(?:ed|ion|ions|e)\b", r"\bfired\b", r"\blaid off\b", r"\blayoffs?\b", r"\bquits?\b",
    r"\bquitting\b", r"\bresign(?:s|ed|ation)?\b", r"\bleaves? the (?:team|company)\b", r"\bpip\b",
    r"\bperformance review\b", r"\bperf review\b", r"\bcompensation\b", r"\bsalary\b",
    r"\bgets? a raise\b", r"\bdating\b", r"\bbreak ?up\b", r"\bpregnan", r"\bdivorce\b",
    r"\bnext to (?:go|leave)\b",
]


def check_question(text: str, options: list[str] | None = None) -> str | None:
    """Return a plain reason when the question breaks a guardrail, else None."""
    blob = " ".join([text or "", *(options or [])]).lower()
    for pat in _MONEY:
        if re.search(pat, blob):
            return "Call It is points only. Leave out money, bets, gift cards and prizes."
    for pat in _PEOPLE:
        if re.search(pat, blob):
            return ("Call It asks about events, not people. Questions about promotions, departures, "
                    "reviews, pay or anyone's personal life are not allowed.")
    return None
