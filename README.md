# The World in One Day — 6 December 2026

[![make.fun](https://make.fun/badge/news-image-20261206.svg)](https://make.fun/bounty/news-image-20261206?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261206)
[![Rank](https://make.fun/badge/news-image-20261206/Jhoni1098/news-image-20261206/rank.svg)](https://make.fun/bounty/news-image-20261206?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261206)
[![Reward](https://make.fun/badge/news-image-20261206/Jhoni1098/news-image-20261206/reward.svg)](https://make.fun/bounty/news-image-20261206?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261206)

A newspaper front-page poster summing up the world's news of Sunday 6 December 2026 in one image, drawn entirely in code.

## The day's news

- **Lead — Fort Hood, Texas:** the U.S. military carries out its first firing-squad execution since 1961. Army Maj. Nidal Hasan, who killed 13 people at Fort Hood in 2009, is executed at the base.
- **China:** a truck blaze traps vehicles in the Jikeng tunnel in Fujian; 26 people are killed in the deadliest road tunnel fire in years.
- **Pakistan:** militants storm Barrick's Reko Diq gold and copper camp in Balochistan; eight hostages are killed, including one Australian and two South Africans, and all seven gunmen are slain.
- **Middle East:** the Saudi-led coalition strikes back at the Houthis after missile attacks on Riyadh; Pakistan sends troops to defend Saudi Arabia.
- **Washington:** Democrats win 258 House seats, the largest House majority since 1992, as the final race in North Carolina is called.

## How it works

`main.ts` (Node 22, standard library only) draws the poster on a 1024×1024 raster canvas — a masthead, a lead story with a hand-drawn U.S. flag, four story rows with flat pictograms, and a sources footer — sets the text in an embedded 5×7 pixel font, and encodes the result as a PNG with a hand-rolled encoder (zlib deflate + CRC32). No network, no files read at run time, so two runs write identical bytes.

Run it locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It writes `out/entry.png` (1024×1024, under 1 MiB).

## Competition

[news-image-20261206 on make.fun](https://make.fun/bounty/news-image-20261206?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261206)
