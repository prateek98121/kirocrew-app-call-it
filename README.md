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

## Answering in Slack

The organizer answers in the question's own thread, after it locks:

- `answer 12`, `answer B` or `answer yes` scores the question. Sent again on a scored question, it corrects the answer and re-scores.
- `confirm` accepts an answer Call It found on a web page, and `reject` turns it down so Call It checks again later.

Only the organizer's replies count as commands, and only after the lock (before it, the organizer plays like everyone else). Call It reads them within about two minutes. The organizer is the Slack account Call It posts as, recorded the first time a question locks. The Call It page can still do all of this too.

## Automatic answers

- **Weather**, from [Open-Meteo](https://open-meteo.com/), free with no key: days with rain or snow, total rain or snowfall, or the highest or lowest temperature for a place and a date range. Call It checks after the range ends, and again every 3 hours until Open-Meteo has every day. A yes / no question says the value that makes it Yes.
- **GitHub**, from the public GitHub API, public repositories only: whether a release matching a tag pattern ships by a deadline, whether a pull request merges by a deadline, or the star count at a time. A release or merge that happens before the deadline answers Yes as soon as predictions are locked.
- **A web page** you choose, for anything else, such as a game score. At the time you set, Call It loads the page (https only, public addresses only) and asks a tool-less model to find the answer and quote the words that show it. Call It keeps the answer only if those words really are on the page, then shows it to you with the quote and a link. Nothing is scored until you click **Confirm and score**.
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

## Trash talk and the question check

With agent turns approved on the app's page, a tool-less model writes one or two lines of trash talk for each results post, aimed at the calls and never the people, and checks each new question for anything about a named person. The keyword check always runs as well. Without agent turns, Call It uses its built-in lines and the keyword check only.

## Data

Everything lives in the app's data folder on your machine, in `callit.json`: the league settings, questions, each player's Slack ID, display name and calls, and scores.

## Status

Milestones 1 to 3 of the [spec](SPEC.md): questions, posting, locking, reading replies, manual answers, automatic answers from weather and GitHub, confirmed answers from a web page, written trash talk and the question check. Milestone 4 is the App Store listing.

## Development

```bash
python -m pip install pytest pytest-asyncio aiohttp flake8
python -m pytest -q tests
python -m flake8 --max-line-length 120 backend tests
cd ui && npm ci && npm run build
```
