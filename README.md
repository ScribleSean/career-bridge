# Career Bridge

A short survey that asks Massachusetts workers and employers how AI is used at work, and publishes only the totals.

3rd place, Human Edge Studio by SG+I, October 24, 2026. Team The Communicators.

**Try it:** [scriblesean.github.io/career-bridge](https://scriblesean.github.io/career-bridge/)

<img src="docs/img/demo.gif" width="860" alt="A worker marks which activities AI helps with and submits. Their own totals stay hidden because fewer than 10 people answered. The labelled sample results then show the totals and where workers and employers differ.">

All survey results in the demo are sample data, made up to show how the totals would read.

## What we found

About 526,000 Massachusetts workers are in jobs where AI overlaps with much of the work, yet under 1% of job ads for those jobs mention AI skills. These jobs score above 50 on the Lightcast AI Exposure Index, and under 1% of their 2025 Massachusetts job ads ask for any AI skill. Worker counts come from BLS OEWS May 2025.

Ads show what employers ask for. They don't show what people in those jobs do with AI. Maybe the jobs don't need AI skills, or maybe people already use AI and nobody is asking. Asking people tells the difference.

## The survey

- Workers take about five minutes. They say which work activities they do in a typical week and whether AI helps with each, which AI tools they use, whether they were trained, and what would help.
- Employers take about three minutes. They say what the role needs, what is becoming more important, whether their job ads mention AI, and whether they train people on AI.
- The questions use the work activities O\*NET lists for each job, so answers compare with O\*NET and Lightcast data for the same job. The survey adds three AI activities O\*NET doesn't track yet: using AI assistants, checking AI output, and automating routine tasks.
- It starts with three jobs: administrative assistants, customer service representatives and retail salespeople.

## The results

The results page shows only totals by job and region. It hides any group with fewer than 10 responses, and the survey doesn't ask for names or company names. The page also shows where workers and employers differ, for example AI activities that employers say are becoming more important but few workers do yet. Those workers are the ones who could use AI training, such as the state's free courses.

## For career counselors

Look up any job to see its pay, growth, training, and how much AI is already used on the work (Anthropic Economic Index). The page lists what to do more of, what AI can speed up, and jobs with similar skills. Nearby jobs come from O\*NET related occupations, and the skills to build are ones the nearby job rates as important.

<img src="docs/img/nearby-jobs.png" width="860" alt="Jobs with similar skills for administrative assistants: each nearby job with its median pay, Massachusetts workers, skills in common and skills to build">

## This month

A monthly page lists new things AI products can do in a handful of jobs. An item counts only if the vendor's own page, dated inside that issue's window, says the product does it. Each job also gets one skill to learn next, taken from the skills O\*NET rates for that job. The job page shows the same items.

<img src="docs/img/pulse.png" width="860" alt="The November 2026 page: one card per job with any confirmed AI feature, its source and date, and a skill to learn next">

## Proposed pilot

The pilot would run for one quarter in one region, with that region's MassHire workforce board, on the three survey jobs. The goal is about 100 worker and 25 employer responses per job, collected through channels people already use. The board would get a short report it can use to target AI training, and a question set it can repeat every year.

## Status

Career Bridge is a working prototype. What you answer stays in your browser. It is an independent student project and is not affiliated with MassHire, Lightcast or the Commonwealth of Massachusetts.

## Run it locally

You need Python 3.9+ with pandas, and the Human Edge Studio event dataset (BLS OEWS and Anthropic Economic Index extracts), which is not in this repo. Put it at `./sgi_dataset` or point `SGI_DATA` at it.

```sh
python3 -m venv .venv && . .venv/bin/activate
pip install pandas
python pipeline/atlas.py        # writes data/atlas.json and data/titles.json from open data
./demo.sh                       # serves the app at http://localhost:8000
```

The live demo is the static build. To make it, run `./build-site.sh`, then `python3 -m http.server 8090 --directory site`.

If the licensed Lightcast files are in the dataset folder, `./demo.sh` also runs `pipeline/build.py` to add the Lightcast data (`data/careerbridge.json`). [`CONTRACT.md`](CONTRACT.md) describes the data files, the rules behind them and the server API.

## Contributing

Before you open a pull request:

- Run `python -m unittest discover -s tests` and `node --test tests/*.test.mjs`.
- Load the app, open the overview, the survey, the results, a job, This month and About, and check that the console shows no errors.
- Don't commit anything under `data/` or `sgi_dataset/`. Lightcast data is licensed, and `build-site.sh` fails if `site/` would contain it.

To draft the monthly page, run `node tools/pulse-draft.mjs`. It writes `drafts/pulse-<date>.js` with dated posts from vendor feeds and a list of newsrooms to check by hand. A person picks the items and writes each description before it goes into `web/js/pulse.js`. Then run `node tools/freshness.mjs`, which checks that O\*NET hasn't released a newer database and that every source still says what the page quotes. A weekly workflow runs the same check.

To reach the server by another DNS name, pass `--allowed-host <name>` to `server.py`. Repeat the flag for more names.
