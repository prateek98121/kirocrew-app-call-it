# Call It

A prediction league for a Slack channel, as a Kiro Crew app.

The commissioner posts a question with a measurable answer. Players reply in the Slack thread with their calls. Call It locks predictions on time, the commissioner enters the answer, and Call It posts scores and season standings in the thread.

Points only. Questions about money, bets or prizes, and questions about people (promotions, departures, reviews, pay, personal lives), are refused.

## How a question works

1. Create a question on the Call It page: yes / no, pick one, or a number with a tolerance. Set when predictions lock.
2. Call It posts it in the league's channel with how to answer.
3. Players reply in the thread, for example `B`, `Team Blue 2x` or `4`. Each player's latest readable reply before the lock counts.
4. At the lock time, Call It reads the thread once, records every call, and posts "Locked" with anyone whose reply it could not read.
5. Enter the real answer on the page. Call It scores every call and posts the results and season standings.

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

Milestone 1 of the [spec](SPEC.md): questions, posting, locking, reading replies and manual answers. Automatic answers from weather and GitHub, the web-page resolver and written commentary come next.

## Development

```bash
python -m pip install pytest pytest-asyncio aiohttp flake8
python -m pytest -q tests
python -m flake8 --max-line-length 120 backend tests
cd ui && npm ci && npm run build
```
