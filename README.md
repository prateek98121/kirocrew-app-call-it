# Call It

A prediction league for a Slack channel, as a Kiro Crew app.

The commissioner posts a question with a measurable answer. Players reply in the Slack thread with their calls. Call It locks predictions on time, the commissioner enters the answer, and Call It posts scores and season standings in the thread.

Points only. Questions about money, bets or prizes, and questions about people (promotions, departures, reviews, pay, personal lives), are refused.

## How a question works

1. Create a question on the Call It page: yes / no, pick one, or a number with a tolerance. Set when predictions lock.
2. Call It posts it in the league's channel with how to answer.
3. Players reply in the thread, for example `B`, `Team Blue 2x` or `4`. Each player's latest readable reply before the lock counts.
4. At the lock time, Call It reads the thread once, records every call, and posts "Locked" with anyone whose reply it could not read.
5. Call It finds the answer itself for weather and GitHub questions, or you enter it on the page. Then it scores every call and posts the results and season standings.

## Automatic answers

- **Weather**, from [Open-Meteo](https://open-meteo.com/), free with no key: days with rain or snow, total rain or snowfall, or the highest or lowest temperature for a place and a date range. Call It checks after the range ends, and again every 3 hours until Open-Meteo has every day. A yes / no question says the value that makes it Yes.
- **GitHub**, from the public GitHub API, public repositories only: whether a release matching a tag pattern ships by a deadline, whether a pull request merges by a deadline, or the star count at a time. A release or merge that happens before the deadline answers Yes as soon as predictions are locked.
- Predictions must lock before the date range starts or the deadline.
- If no answer arrives within 7 days of the due date, the question asks you for it. You can enter or correct any answer by hand, and the page shows every change.

## Scoring

- **Number:** `100 × (1 − error / tolerance)`, never below 0.
- **Pick one and yes / no:** a correct call scores `100 × players / correct callers`, capped at 400. A wrong call scores 0.
- **2x or 3x:** multiplies the points. A call at 2x or 3x that scores 0 loses 25 or 50 points.

## How it uses Slack

- **Reading.** Call It reads each question's thread through your `slack-mcp` server, at lock time only. It starts `slack-mcp` itself (as `slack-mcp`, or `aim mcp start-server slack-mcp`) and calls `get_thread` for that one thread. Replies are matched by plain code against the grammar above. No model reads them, so a reply can only ever be a prediction.
- **Posting.** If Kiro Crew's own Slack connection can post in the league's channel, posts show as the Kiro Crew bot. Add the channel in Settings, Messaging Channels, Slack. Otherwise Call It posts through `slack-mcp`, and posts show as you. The setup card says which applies.
- Players need nothing beyond Slack. They get no access to Kiro Crew.

## Data

Everything lives in the app's data folder on your machine, in `callit.json`: the league settings, questions, each player's Slack ID, display name and calls, and scores.

## Status

Milestones 1 and 2 of the [spec](SPEC.md): questions, posting, locking, reading replies, manual answers, and automatic answers from weather and GitHub. The web-page answer source and written commentary come next.

## Development

```bash
python -m pip install pytest pytest-asyncio aiohttp flake8
python -m pytest -q tests
python -m flake8 --max-line-length 120 backend tests
cd ui && npm ci && npm run build
```
