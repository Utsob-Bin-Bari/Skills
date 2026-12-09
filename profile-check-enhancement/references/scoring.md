# Scoring

Score 0–100. Anchor on what a screener would conclude in 60 seconds, then adjust for depth.

| Source | Weight | What earns points |
|---|---|---|
| CV | 35% | Parses cleanly (ATS); title + years + domains in the first 3 lines; outcome-led bullets with numbers; shipped work with links; platform depth; no unexplained gaps |
| LinkedIn | 25% | Headline with title + stack; About with proof; roles match CV; Projects with links; Featured with real previews; focused skills; Open to work set to the right audience |
| GitHub | 20% | Profile complete and linked; pinned repos with READMEs that match the code; no leaks; no empty or off-target public repos |
| Portfolio | 20% | Content readable without JS; link previews; shipped work first; matches CV; working CV download |

Also report:
- **Consistency** (0–100): share of matrix cells that agree.
- **Per-role match** when a target is given: for each must-have in the job post, met / partly / missing, then a match score.
- Sub-scores for the CV: ATS, recruiter, engineer.

## Blind scoring agents

Run 2 in parallel, background, with no access to your findings:
1. **ATS + recruiter**: "You screen for <target>. Score this CV/profile 0–100 for ATS parse quality and recruiter shortlisting; list the 5 changes that would raise it most." Give file paths and URLs only.
2. **Engineer interviewer**: "You are a senior <stack> engineer at <target>. Score technical credibility 0–100; list claims you would probe and anything that looks unsupported."

Re-run the same briefs after fixes for a fair before → after.

## Output

One table per source:

| ✓ | Item | Finding | Fix |
|---|---|---|---|
| ✅ | … | fine | — |
| ⬜ | … | missing; user must act | steps |
| ⚠️ | … | problem or inconsistency | exact fix |

Most important rows first. Then a score line per source, overall, consistency, and (if targeted) the requirement match. Keep prose to a few lines; the tables carry it.
