# Where the portfolio and GitHub reviewer gets its numbers

Everything the reviewer says about attention or about what employers look at traces to a source on this page.
If a source does not say it, the reviewer does not say it. Figures were read from the sources themselves (not from
summaries) in December 2026. "Checked" means a request or calculation was run, not that a page was read.

## 1. Where people look on a web page

These give the heat map its shape. They are about web pages in general (news, shopping, company, government sites
and search results), not about portfolios, and the reviewer says so on the page.

| Source | What it measured | Figures used |
| --- | --- | --- |
| [Nielsen Norman Group, Fessenden 2018, "Scrolling and Attention"](https://www.nngroup.com/articles/scrolling-and-attention/) | 130,000+ eye fixations from 120 participants on 1920x1080 screens, news, shopping, blog, FAQ and encyclopedia pages | 57% of viewing time above the fold; 17% in the second screenful (74% in the first two, to 2160 px); 81% in the first three; 26% spread thinly below the second screenful. Split by fifths of any page: more than 42% in the top fifth, more than 65% in the top two fifths. More than 65% of above-the-fold time in the top half of the screen |
| [Nielsen Norman Group, Fessenden 2017, "Horizontal Attention Leans Left"](https://www.nngroup.com/articles/horizontal-attention-leans-left/) | The same fixations, 120+ participants, 1920x1080, search results pages analysed apart | 80% of fixations on the left half of a general web page, 20% on the right (not reproduced on pages in general, see the rows below; it holds for search results). The leftmost 192 px drew only 6%, because left navigation is rarely looked at and wide screens centre content. Peak about 600 px from the left edge. Nobody scrolled sideways |
| [UEyes, Jiang et al., CHI 2023](https://doi.org/10.1145/3544548.3581096), data on [Zenodo](https://zenodo.org/records/8010312) (CC BY 4.0) | 62 viewers, 1,980 screenshots in four kinds; 495 are web pages. Each image looked at for 7 s on a 24-inch 1920x1200 screen with a 60 Hz Gazepoint GP3, free viewing, no task | Raw fixations with position, start and duration. Upper-left quadrant draws the most fixations for all four kinds. Used here to measure the attention curve for 1, 3 and 7 seconds; see section 5 |

Reach of a region (`content.py`): fitted on random regions of the held-out pages, with regions holding content (standardised edge density above 0.3) fitted separately from blank ones. Chance of looking within 1/3/7 s: 11/21/41% against 8/17/30% for blank regions; effective fixations k 2.0/5.2/13.7 against 1.5/3.7/9.5; held-out error 0.077/0.125/0.178 (0.063/0.112/0.155 for blank). The reviewer uses the content setting for headings, links and pictures, and judges each item against the best spot for a region of its size.

| Salem et al., "Students' Eye Movements During Generic Critical Online Task Solving on the Internet", [figshare, doi 10.6084/m9.figshare.35051584.v1](https://doi.org/10.6084/m9.figshare.35051584.v1), December 2026 (the record states no licence; the numbers here are our tabulation of it, the data is not redistributed) | 89 students, 155 recordings, 110 hours, 1.04 million fixations on a 1920x1080 Tobii Pro Fusion (120 Hz) while searching the open web and scrolling freely. Screen coordinates | The horizontal spread of a whole visit: by tenths of the screen's width, left to right, .03 .08 .19 .19 .18 .14 .11 .06 .01 .01 (67% on the left half, 3% on the leftmost 192 px, most in the content column). Stable by minute of the session. Tabulated in `research/datasets/gaze/` |
| Other eye-tracking sets measured the same way (`research/datasets/gaze/REPORT.md`) | UEyes 63.5% on the left half; FiWI (11 viewers, 149 pages) 66.1%; WebSaliency (41 viewers, 450 pages) 71.1%; ETTAC 2026 (121 participants, tasks then free browsing) 59 to 61%; AdSERP (47 viewers, Google result pages) 82.4% | NN/g's 80% on the left half is not reproduced on pages in general; only search results reach it. So the whole-visit map uses the students' spread, not NN/g's 80% and 6%. NN/g's depth shares are kept as published |

Limits, stated by the sources or evident from them: NN/g published percentages, not the data. UEyes is free viewing with
no job-seeking task, on one screen size, of screenshots that are one screenful rather than a whole scrolling page.
Neither studied portfolios or GitHub profiles, and no eye-tracking study of those that we could find is published.

### Looking for longer than 7 seconds

UEyes stops at 7 seconds. For 15 seconds to 2 minutes the page scrolls, so `attention.js` (`scrolled`, `pageDensity`) moves the one-screen map down the page
at the speed people scrolled and adds a map for each screenful reached, until the bottom. This is a model built from the sources below, not eye tracking of
portfolios, and the page says so. The score (First seconds) is never computed past 7 seconds.

| Source | What it measured | Used for |
| --- | --- | --- |
| [Milisavljevic et al., Frontiers in Psychology 2021, "Similarities and Differences Between Eye and Mouse Dynamics During Web Pages Exploration"](https://doi.org/10.3389/fpsyg.2021.554595) (Table 4, free viewing) | 139 people freely viewing 18 web pages 5,000 to 19,230 px tall for 60 s, 1920 px wide, on a 24.5 inch screen at 57 cm (35.2 px per degree); eyes, mouse and scrolling recorded | Scrolls per 5 s bin (1.50, 2.22, 2.26, 2.33) times page movement per scroll (5.88, 6.48, 6.46, 6.78 degrees) = about 310, 506, 514 and 556 px per bin, then 111 px a second. **Tried first and replaced**: against AdSERP's own gaze it put the looking 17 points too deep at 20 s and 25 at 30 s (table below). The raw data are not public (request via the company that ran it, Sublime Skinz); only the paper's tables were used. Mostly psychology students on French blogs and articles, not recruiters |
| [Presentum](https://www.presentum.com) and Vasilev, "Scientific hiring" (rockbee.com/scientific-hiring) | 16 hiring managers, 243 designer applications, 1,700 timed reviews | 55 s on average for a portfolio and cover letter; decisions under about 50 s; average manager 75% accurate against the majority. Designers, some read on phones |
| [UXfolio, Nov 2026](https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios) | 100+ hiring decision-makers | 65% spend under 4 minutes on the first pass, typically 1 to 2 minutes |
| Storyline Design survey, 2026 | Hiring managers for design portfolios | 71% spend 3 minutes or less deciding whether to continue |
| Contentsquare, Digital Experience Benchmark 2020 | Billions of sessions | Average 62 s on a page, all kinds of site |
| Chartbeat scroll research (Haile, Time, 2014) | Reader sessions on news pages | Most attention at about 550 px; half of readers reach 1,500 px; a check, not an input |
| MCFW-Gaze (Zenodo) | 15 people, 600 s of free web browsing | Looked at, not used: it records gaze on the display with no scroll position, so it cannot say how far down the page anyone got |

So the windows are 1, 3, 7, 15 s, 30 s (default), 1 min, 2 min and the whole page, on a slider whose ticks are the same distance apart.

### Scroll speed, and the skim scores

The open datasets collected in `research/datasets/` (another session's work; the reports are `gaze/REPORT.md`, `resumes/REPORT.md`, `portfolio/REPORT.md`, `postings/REPORT.md`) gave
a measured scroll speed and the time a recruiter spends on a resume. They feed the two "skim" scores, which are kept apart from the overall scores
(the overall asks how good the content is; the skim asks how much a hurried reader gets).

**Checking the longer-look model** (`research/reviewer/long_validate.py` and `.mjs`; mean absolute error, in points of share of looking, over the depths 540, 1,080, 1,620, 2,160 and 3,240 px,
against AdSERP's own gaze in the first T seconds, over the 2,327 to 641 trials watched at least that long). Position only. The scroll speeds come from the same trials, so this checks the shape over depth and time,
not that portfolios are read like results pages:

| Model | 5 s | 10 s | 20 s | 30 s | 45 s | All |
| --- | --- | --- | --- | --- | --- | --- |
| Milisavljevic's scroll speed (the first model), to 30 s | 1.9 | 3.8 | 16.9 | 25.5 | | 12.0 |
| The median scroller only | 1.9 | 2.6 | 5.0 | 6.7 | 12.1 | 5.7 |
| Average over the 10th, 30th, 50th, 70th and 90th percentile scrollers | 1.9 | 1.3 | 1.5 | 4.8 | 10.7 | 4.0 |
| **The same, with 30% of the time after 7 s back on the top screen (used)** | 1.9 | 1.9 | 2.3 | 0.7 | 3.1 | 2.0 |
| Looking pulled toward the middle of the window once scrolling (AdSERP and students' gaze relative to the window), to 30 s | worse at every time | | | | | |

Trials per column: 2,327, 1,961, 1,228, 641, 149. The 30% (`HOME` in `attention.js`) is the one fitted number: of 0 to 0.55 tried, 0.25 to 0.35 gave the smallest error. It is also
close to an independent check: on a long page at 60 s it puts 56% of the looking in the first screen, and Nielsen Norman Group measured 57% above the fold over whole visits (Contentsquare's
average visit is 62 s). It is fitted on results pages, where people go back over the results.

The middle-of-the-window row was tried and not used: the page-level looking stays high on the page. The 5 s error is the glance map's (results pages are top-heavy). Past 45 s there are 11 viewers at 60 s, so 1 and 2 minutes extend the last rate, which is a guess, and the slider draws them as estimates. Resume times: Pina et al. have 189 views of 45 s or more and 68 of 60 s or more, so those two stops are supported but thin.

| Source | What it measured | Used for |
| --- | --- | --- |
| AdSERP, Latifzadeh, Gwizdka and Leiva, SIGIR 2025, [zenodo 15236546](https://zenodo.org/records/15236546) (CC BY 4.0); the fixation table and scroll logs are in `work/datasets/gaze/`, numbers in `research/datasets/gaze/adserp_scroll.json` | 47 people shopping on 2,775 Google results pages (median 2,732 px, 20 s a page), gaze and scroll logged | The scroll speed (`attention.js`, `SCROLL`): how far the window had scrolled by 5, 10, 15, 20, 30 and 45 s for viewers still looking then, at the 10th to the 90th percentile (`research/reviewer/adserp_scroll_quantiles.json`; 149 viewers at 45 s, 11 at 60 s): the median had scrolled 200 / 500 / 700 / 1,100 / 1,300 px at 10 / 15 / 20 / 30 / 45 s; the 10th percentile 0 / 0 / 0 / 300 / 500, the 90th 950 / 1,312 / 1,574 / 1,796 / 1,900. A shopping task, on results pages: not a hiring manager reading a portfolio |
| Pina et al. 2023 (MAKE 5(3):38), analysed in `research/datasets/resumes/pina_decisions.md` | 196 recruiters, 2,043 views of 30 computer science resumes | The time a resume is read: median 19.8 s (p10 to p90 5.7 to 43.4 s). The resume Fit is scored on simulated recruiters at 20 s, whatever the buttons say, the time its percentiles were worked out at |
| Ladders, 2012 and 2018 (press reports of company studies, not checked against the originals) | 30 recruiters | 6 then 7.4 s for the first look at a resume: the resume skim score is read at 7.4 s |
| Salem et al., figshare 35051584; ETTAC 2026, zenodo 20764568 | 89 students and 121 participants browsing the open web | Looked at, not used for scrolling: gaze in screen coordinates, no scroll position. Students' page visits: median 45.5 s, 58% under 60 s |

- **Portfolio skim score** (`portfolio.js`, `skim`): of seven things (name, a way to reach you, a resume link, a link to code or something live, the first three projects) on the home
  page, the share on screen within 55 s (Presentum's average) for the median scroller, with the 10th (slow) and 90th (fast) percentile as the range. A thing on another page is noted as a click away and counted as missed. In view is not read.
- **Resume skim score** (`page.js`): of the skills that count, the share the simulated recruiters notice in 7.4 s; the same at 20 and 60 s is shown beside it. `research/resumes/time_check.mjs` runs the resume model at each time on the slider (5 to 60 s) over real resumes:
  visibility, the share of lines read and fixations all rise smoothly with time (on 29 resumes, Software: visibility 2.9, 4.7, 6.8, 11.0, 14.1, 18.6, 23.3, 27.1% at 5, 7.4, 10, 15, 20, 30, 45, 60 s). It is not a check against recruiters.
- Limits: neither speed is a recruiter reading a portfolio, the resume model was fitted to one study of recruiters reading computer science resumes, and no dataset links either skim score to interviews.

## 2. What employers say they look at on a GitHub profile

| Source | Method | Findings used |
| --- | --- | --- |
| [Marlow & Dabbish, CSCW 2013, "Activity Traces and Signals in Software Developer Recruitment and Hiring"](https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf) | Interviews with 13 GitHub users: 7 employers who had used GitHub to hire, 6 job seekers | Employers trusted: active open-source involvement (5 of 7 named other people's projects, with recent frequent commits, as the most reliable); project ownership (initiative); side projects (passion); contributions accepted by well-known projects. Not trusted: stars, watchers, followers. Forking alone showed no investment: "a lot of people will just fork a lot of projects kind of to collect them but not actually do anything with them". They read the code of the project with the most commits. Repo descriptions that state status ("a super early proof of concept") were read and helped. Employers favoured cues cheap to check: presence, recent activity, forked versus owned |
| [Marlow, Dabbish & Herbsleb, CSCW 2013, "Impression formation in online peer production"](https://herbsleb.org/web-pubs/pdfs/marlow-impression-2013.pdf) | Interviews with 18 GitHub users who own projects, 30-60 minutes each | Cues used to judge coding ability: amount and frequency of activity, projects owned versus forked, time on the site, languages used. An empty profile marked someone as a newcomer. A reason given for not looking at profiles: it took too long to scroll a long list of projects and icons; the authors suggest summarising languages and projects at the top |
| [Capiluppi, Serebrenik & Singer, IEEE Software 2013, "Assessing Technical Candidates on the Social Web"](https://bura.brunel.ac.uk/bitstream/2438/7042/2/Fulltext.pdf) | Discussion drawing on earlier studies; advice, no new data | Recruiters who are not developers should have a developer help read code-hosting signals; popularity counts are weak signals |

Limits: small interview samples (13 and 18), 2013, open-source maintainers and employers of software developers,
not students applying for internships. They say what people said they look at, not what predicts a good hire, and the
reviewer words its checks that way.

## 3. What GitHub documents and returns

| Fact | Source | Checked |
| --- | --- | --- |
| Public events for a user cover at most 300 events from the past 30 days | [REST: activity events](https://docs.github.com/en/rest/activity/events) ("up to 300 events. Only events created within the past 30 days will be included") | |
| A profile README shows only if the repository is named like the username, is public, has a README.md in its root, and the file has content | [Managing your profile README](https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme) | |
| Community profile: `GET /repos/{owner}/{repo}/community/profile` returns `health_percentage` (the share of the recommended community files that are present), description, and which of README, license, code of conduct, CONTRIBUTING, issue and pull-request templates exist. Not available for forks | [REST: community metrics](https://docs.github.com/en/rest/metrics/community) and [About community profiles](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/about-community-profiles-for-public-repositories) | Returned 28% for a repository with a README and a description and nothing else |
| Without signing in, 60 requests an hour per IP address; search has its own, lower limit | [Rate limits for the REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | `x-ratelimit-limit: 60`; search `x-ratelimit-limit: 10` |
| A browser page on another site may call `api.github.com` and `raw.githubusercontent.com` | | Both answered with `access-control-allow-origin: *` |
| `github.com/<user>` cannot be shown inside another page | | `x-frame-options: deny` |
| Pinned repositories are in the profile page's HTML, not in the unauthenticated REST API | | Page contained the pinned-items markup; the REST user and repos endpoints carry no pin field. The reviewer does not scrape the page |

## 4. Standards for a portfolio page

Each is computed from the page's HTML, so it is a fact about the page and not a prediction.

| Check | Standard |
| --- | --- |
| Page has a `<meta name="description">` with content | [Lighthouse: meta description](https://developer.chrome.com/docs/lighthouse/seo/meta-description). Lighthouse does not judge its quality, and neither does the reviewer |
| Links say where they go, not "click here", "here", "more", "learn more", "this", "go", "start" | [Lighthouse: link text](https://developer.chrome.com/docs/lighthouse/seo/link-text) |
| Page has a `<title>` that says what the page is | [WCAG 2.2 SC 2.4.2 Page Titled](https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html) |
| Every image has a text alternative | [WCAG 2.2 SC 1.1.1 Non-text Content](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) and [axe image-alt](https://dequeuniversity.com/rules/axe/4.10/image-alt) |
| `<html>` states the page's language | [WCAG 2.2 SC 3.1.1 Language of Page](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html) |
| `<meta name="viewport">` with `content` containing `width=` | [Lighthouse: viewport](https://developer.chrome.com/docs/lighthouse/best-practices/viewport) (moved into the "Optimize viewport for mobile" insight in Lighthouse 13) |
| Page is not blocked from search by `<meta name="robots" content="noindex">` or `X-Robots-Tag: noindex` | [Lighthouse: is-crawlable](https://developer.chrome.com/docs/lighthouse/seo/is-crawlable). A portfolio set to noindex cannot be found by searching for your name |
| Text has contrast of at least 4.5:1 (3:1 for large text) | [WCAG 2.2 SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). Needs rendering, so not computed from HTML |
| Largest Contentful Paint 2.5 s, Interaction to Next Paint 200 ms, Cumulative Layout Shift 0.1, at the 75th percentile of visits | [web.dev, Web Vitals](https://web.dev/articles/vitals) |

## 5. What we measured ourselves

See `ueyes.py` and `RESULTS.md` in this folder.

## 6. What hiring managers and developers say about portfolios

The four portfolio scores (`portfolio.js`) ask what these sources say people look at. They are surveys and one company's count, not studies of who got interviews, and the page says so. Where a source is about design portfolios it is marked, and used only for how reviewers treat any portfolio (broken links, phones, three or four pieces), not for what developers should show.

| Source | Method | Used for |
| --- | --- | --- |
| [MyIntro, "We opened 100 developer portfolios", Dec 2026](https://myintro.io/blog/we-opened-100-developer-portfolios-here-s-what-we-found) | First 100 entries of a public GitHub list of developer portfolios, homepages read by a script that does not run JavaScript, facts recorded by an AI model. A company that sells a portfolio tool; homepage only; judgement calls it states | The percentages shown beside checks: 86% say what they do near the top, 39% show a project and 29% three or more, 18 of 28 with projects link code or a live site, 12% state a result with a number, 50% give an email or a form, 29% link a CV, 12% say they are open to work, 22% last showed 2023 or earlier, 13 of 100 showed nothing without scripts |
| [Profy.dev, "Don't waste time on a (React) portfolio website", 2021](https://profy.dev/article/portfolio-websites-survey) | Two 0-5 questions put to 300+ recruiters and React team leads, 60+ answered, with quotes | 65% would definitely look at an inexperienced developer's site, 93% likely; most said it would not change the odds, and that a broken, outdated or poor site hurts; the resume and GitHub projects count more. Why Reliability holds the score back and why a resume link is checked |
| [UXfolio, "How hiring managers review UX portfolios", Nov 2026](https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios) | Survey of 100+ hiring decision-makers and 8 interviews, for design portfolios; a company that sells a portfolio tool | 75% stop at a broken link, 61% at a missing password; 71% say three or four projects is right and 73% open the one nearest the role; 64% rank an explanation of decisions highest; reviewers often use a phone |
| [Marlow & Dabbish, CSCW 2013](https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf) | Section 2 above | Employers read code and project descriptions, so a link to code and tools named in a description are checked |

What these do not say: none of them measures interview or offer rates, the MyIntro list is a convenience sample of one public list, and the UXfolio figures are for designers. Which checks count how much (`WEIGHTS` in `portfolio.js`) is a judgement, so the page shows a range under seven sets of weights.

## Load speed

[Google PageSpeed Insights API v5](https://developers.google.com/speed/docs/insights/v5/get-started): real-visitor metrics (`loadingExperience.metrics`, Chrome UX Report) and one Lighthouse lab run (`lighthouseResult.audits`). Thresholds from [web.dev, Core Web Vitals](https://web.dev/articles/vitals): LCP 2.5 s, INP 200 ms, CLS 0.1 at the 75th percentile. Needs a free API key (`PSI_KEY`); shown beside the scores and not used in them. `tests/test_reviewer.mjs` checks the parsing against the response shape in Google's documentation; it has not been run against Google's live service here, because that needs a key.


## 7. How common each page check is on the real web

Shown beside the page checks as "X% of popular home pages pass". Source: HTTP Archive's July 2025 crawl for the [Web Almanac 2025](https://almanac.httparchive.org/en/2025/) (12.1 million desktop and 15.4 million mobile home pages, Lighthouse audits; the figures shown are mobile and the desktop ones are within 2 points). Popular sites (those with enough Chrome traffic to be in the Chrome UX Report), not student portfolios. `research/datasets/portfolio/benchmarks.json` has each figure with the results sheet it came from.

| Check | Pass rate (mobile) | Also |
| --- | --- | --- |
| Page has a title | 98.6% | |
| Meta description | 66.3% | |
| `<html lang>` | 88.5% | [WebAIM Million 2026](https://webaim.org/projects/million/): 86.5% |
| Image alt text (pages with images) | 69.1% | WebAIM Million 2026: 46.9% of home pages (stricter: empty alt and decorative cases counted) |
| Link text not "click here" | 86.6% | WebAIM 2026: 84.8% |
| Not blocked from search (noindex) | 98.1% | |
| Viewport meta | 94.9% | |
| Good Core Web Vitals, all three, phone | 54% of origins (62% on a computer) | Chrome UX Report via HTTP Archive Technology Report, November 2026. By stack on a phone: Wix 82%, Squarespace 73%, Webflow 75%, Astro 75%, GitHub Pages 70%, Netlify 47%, Vercel 48%, Next.js 41%, WordPress 51% |

## 8. What surveys of people who hire say about portfolios and GitHub

Listed in the review as claims with who was asked and who paid. None measures interview or offer rates. `research/datasets/portfolio/hiring_claims.csv` has 24 rows, including the figures widely repeated online that could not be traced to any source (for example "73% of hiring managers say a strong portfolio matters more than a perfect resume" attributed to the Stack Overflow survey: no such question exists in the 2016 to 2025 survey schemas), which are not used.

| Source | Method | Figure shown |
| --- | --- | --- |
| [CodePath 2025](https://www.codepath.org/news/what-do-tech-companies-want-from-new-hires) | 222 engineering leaders; sponsor is a nonprofit that trains CS students | Signs an early-career engineer is ready, outside interviews: side projects or portfolios 38%, internship 35%, public code such as GitHub 34% |
| [CoderPad 2026](https://coderpad.io/survey-reports/coderpad-state-of-tech-hiring-2026/) | 650+ developers and recruiters; a vendor of coding interviews | 11% of recruiters say portfolio review best reflects on-the-job ability (developers 23%); "portfolio review" not defined |
| [Novoresume 2025](https://novoresume.com/career-blog/hr-survey) | 200+ HR professionals, all industries; a resume builder | 86.1% check a candidate's online presence at least sometimes; personal sites viewed positively by 28.8%, neutrally by 67.3% |
| [Labsoft UFMG, IJSEKE 2024](https://labsoft-ufmg.github.io/publications/2024/ijseke-johnatan-2024.pdf) | 15 recruiters, mostly at large companies, interviews | 15 of 15 said GitHub shows ability more reliably than resumes; 13 valued languages shown, 12 commit frequency |
| [Marlow & Dabbish 2013](https://www.cs.cmu.edu/~xia/resources/Documents/Marlow-cscw13.pdf) | 13 interviews (section 2) | All 13 believed a GitHub account shows ability more reliably than a resume |
| [Kuttal et al. 2021](https://par.nsf.gov/servlets/purl/10357418) | 10 participants comparing 5 candidates | All 10 started at the profile page; 1 opened the code |

## 9. How eyes move between fixations (the "Watch a scan" path)

`site/reviewer/scan.js` draws one simulated viewer. The first version chose each fixation from the heat map with a weak pull toward the last one, and the steps came out far too long: a median of 19% of the page's width, against 5.6% measured. Now each step is measured against real eyes. `research/reviewer/scan_targets.py` computes, from the fixation tables of `research/datasets/gaze`, for every pair of consecutive fixations of one viewer on one page (widths of the picture, the picture being the page in page coordinates, the screen in ETTAC):

| | AdSERP (47 people, 2,434 long result pages, a shopping task) | ETTAC 2026 (121 people, 672 web recordings, a task of up to 3 min) | FiWI (11 people, 149 pages, free viewing 5 s) | UEyes web (62 people, free viewing 7 s) | scan.js, 7 s / 30 s |
| --- | --- | --- | --- | --- | --- |
| step, median | 0.059 | 0.056 | 0.090 | 0.100 | 0.057 / 0.058 |
| step, 75th percentile | 0.122 | 0.121 | 0.184 | 0.172 | 0.127 / 0.130 |
| step, 90th percentile | 0.249 | 0.234 | 0.300 | 0.274 | 0.261 / 0.256 |
| steps along a line of text (level, rightward, 0.1 or less) | 0.20 | 0.30 | 0.19 | 0.13 | 0.32 / 0.33 |
| fixations a second | 3.8 | 3.4 | 3.9 | 2.3 (60 Hz tracker) | 3.8 / 3.8 |
| median fixation, ms | 187 | 208 | 191 | 295 | 190 / 190 |

`research/reviewer/scan_validate.mjs` prints the whole comparison. The steps do not get longer or shorter with time in AdSERP (median 0.068 in the first 3 s, 0.057 at 30 to 60 s), so one set of numbers serves every window. Free viewing has longer steps than a task (FiWI, UEyes); a hiring review is a task, so the task sets are the target. Steps along a line (32%) sit just above the task sets' 20% and 30%, the one measure where the model is outside the range of the two.

What it is not: nobody has recorded a person hiring. The choice of where to go next is the heat map (a correlation of 0.92 between where the simulated fixations fall and the map they are drawn from), and a stay is longer where the map is hotter; the way the eyes stay and read comes from the data above. Where a photograph is present the fixations are kept off blank space: the model prefers spots with detail, as the heat's mask does.

## 10. A reader with a task: where the colours lie on the page

The heat grid is a model of free viewing (UEyes). A hiring manager reads a portfolio for information, and a reader with a task keeps more to what is printed. `research/reviewer/task_lift.py` measures it on the 32 x 20 cells of a screenshot, with how printed a cell is taken as the share of its pixels whose edge is above the page's 70th percentile (the picture scaled to 640 px wide, as the browser reads it): the share of looking in cells of that presence against the share of cells of that presence.

| Share of the cell printed | 0 | 1-3% | 3-6% | 6-10% | 10-16% | 16-25% | over 25% |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Free viewing, UEyes (495 pages, 62 people) | 0.42 | 0.92 | 0.89 | 0.96 | 1.10 | 1.30 | 1.71 |
| Browsing for information, Zheng et al. 2018 ("Inf", 200 pages, 10 people per map) | 0.32 | 1.12 | 1.00 | 1.30 | 1.19 | 1.53 | 2.27 |
| The task's lift over the free one (pooled to rise with presence; `taskRatio`) | 0.76 | 1.17 | 1.17 | 1.20 | 1.20 | 1.20 | 1.33 |

The other four tasks in Zheng et al. (community, form, shopping, sign-up) are in `task-lift.json` and lie between or beside these (blank cells 0.31 to 0.41, densely printed 1.8 to 2.4). The correction is mild because the position prior and the contrast features the grid already has take part of it. Inside a 60 px cell the data cannot say where the eye was: UEyes' 60 Hz tracker and the blur of the saliency maps are wider than a line of text, and within a cell, blank blocks drew 0.8 to 1.0 times the looking of printed ones in both UEyes and FiWI. So where in a cell the colours lie is not measured; it is drawn on the printed parts because a reader's eye follows lines of text and goes to pictures and words, not to the space between them (`fineHeat`, `portfolio-page.js`). A cell with print in it keeps its share; one with almost none is left dim. The scores do not read any of this: they use the free-viewing grid, as fitted and checked in sections 1 to 3.
