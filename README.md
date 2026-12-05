# ResumeForge

Free resume analyzer that runs 100% in your browser. No signup, no API key, no server, no data upload.

Paste your resume and a job description to get:

- ATS match score (0-100) with a score breakdown
- Matched and missing keywords (skills dictionary plus terms from the job posting)
- Weak bullets detected and rewritten with strong verbs and `[X%]` placeholders for real metrics
- Cover letter draft built from your best-matching bullet
- Likely interview questions with answer tips, based on your gaps
- Mock interview: answer questions and get a 1-10 score, feedback and an answer outline
- Markdown export and local history (stored in your browser only)

## How it works

It uses rule-based text analysis (tokenizing, stemming, keyword weighting, bullet scoring), not a large language model. That is why it is instant, private and free. Suggestions are heuristics: always review them and only claim experience you really have.

## Run locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

## Deploy on GitHub Pages

Settings -> Pages -> Deploy from branch -> `main` / root.

## License

MIT
