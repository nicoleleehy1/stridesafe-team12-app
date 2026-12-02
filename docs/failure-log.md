# Failure log

The app keeps a live failure log on each device (Activity → Failure log). This file collects the entries worth presenting, plus the failure modes the design handles by construction.

| Model call | What can go wrong | How the UI handles it |
|---|---|---|
| Report merger (language) | Slow (> 4.5 s), errors, or invalid JSON | Falls back to deterministic 80 m clustering and a template explanation. The card says "AI-generated (fallback rules)". |
| Report merger | Wants a reroute for one unconfirmed report, or misses confirmed ones | The score gate overrides the decision and the disagreement is logged. |
| Report merger | Returns zones with unknown report ids or bad coordinates | Those zones are discarded and the rest are used. |
| Audio analyzer (audio input) | Calls ordinary noise a disturbance (false positive) | Nothing posts without the user's tap or a spoken "yes". Low confidence shows a warning. |
| Audio analyzer | Describes a person ("a man in a hoodie…") | The post-filter replaces the summary with a neutral placeholder, confidence is lowered, and the event is logged. |
| Audio analyzer | Timeout or network failure | The clip is discarded, listening continues, and a toast offers a manual report. |
| Vision analyzer (image) | Photo is too dark or blurry, or shows no hazard | Low confidence or "none" is flagged in the draft and the user picks the category. |
| Vision analyzer | Mentions people | Description replaced and the user is asked to describe the condition. |
| Vision analyzer | Fails | The photo is kept and "Describe it myself" opens the manual form with the photo attached. |
| Routing (not AI) | Valhalla is down | A straight-line route marked "approximate" is shown, and alerts still work. |

## Observed entries

_Add entries from user tests here: date, input, model output, what was wrong, how the UI handled it._
