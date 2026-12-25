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
| [Nielsen Norman Group, Fessenden 2017, "Horizontal Attention Leans Left"](https://www.nngroup.com/articles/horizontal-attention-leans-left/) | The same fixations, 120+ participants, 1920x1080, search results pages analysed apart | 80% of fixations on the left half of a general web page, 20% on the right. The leftmost 192 px drew only 6%, because left navigation is rarely looked at and wide screens centre content. Peak about 600 px from the left edge. Nobody scrolled sideways |
| [UEyes, Jiang et al., CHI 2023](https://doi.org/10.1145/3544548.3581096), data on [Zenodo](https://zenodo.org/records/8010312) (CC BY 4.0) | 62 viewers, 1,980 screenshots in four kinds; 495 are web pages. Each image looked at for 7 s on a 24-inch 1920x1200 screen with a 60 Hz Gazepoint GP3, free viewing, no task | Raw fixations with position, start and duration. Upper-left quadrant draws the most fixations for all four kinds. Used here to measure the attention curve for 1, 3 and 7 seconds; see section 5 |

Reach of a region (`content.py`): fitted on random regions of the held-out pages, with regions holding content (standardised edge density above 0.3) fitted separately from blank ones. Chance of looking within 1/3/7 s: 11/21/41% against 8/17/30% for blank regions; effective fixations k 2.0/5.2/13.7 against 1.5/3.7/9.5; held-out error 0.077/0.125/0.178 (0.063/0.112/0.155 for blank). The reviewer uses the content setting for headings, links and pictures, and judges each item against the best spot for a region of its size.

Limits, stated by the sources or evident from them: NN/g published percentages, not the data. UEyes is free viewing with
no job-seeking task, on one screen size, of screenshots that are one screenful rather than a whole scrolling page.
Neither studied portfolios or GitHub profiles, and no eye-tracking study of those that we could find is published.

### Looking for longer than 7 seconds

UEyes stops at 7 seconds. For 15 seconds to 2 minutes the page scrolls, so `attention.js` (`scrolled`, `pageDensity`) moves the one-screen map down the page
at the speed people scrolled and adds a map for each screenful reached, until the bottom. This is a model built from the sources below, not eye tracking of
portfolios, and the page says so. The score (First seconds) is never computed past 7 seconds.

| Source | What it measured | Used for |
| --- | --- | --- |
| [Milisavljevic et al., Frontiers in Psychology 2021, "Similarities and Differences Between Eye and Mouse Dynamics During Web Pages Exploration"](https://doi.org/10.3389/fpsyg.2021.554595) (Table 4, free viewing) | 139 people freely viewing 18 web pages 5,000 to 19,230 px tall for 60 s, 1920 px wide, on a 24.5 inch screen at 57 cm (35.2 px per degree); eyes, mouse and scrolling recorded | Scrolls per 5 s bin (1.50, 2.22, 2.26, 2.33) times page movement per scroll (5.88, 6.48, 6.46, 6.78 degrees) = about 310, 506, 514 and 556 px per bin, then 111 px a second. The raw data are not public (request via the company that ran it, Sublime Skinz); only the paper's tables are used. Mostly psychology students on French blogs and articles, not recruiters |
| [Presentum](https://www.presentum.com) and Vasilev, "Scientific hiring" (rockbee.com/scientific-hiring) | 16 hiring managers, 243 designer applications, 1,700 timed reviews | 55 s on average for a portfolio and cover letter; decisions under about 50 s; average manager 75% accurate against the majority. Designers, some read on phones |
| [UXfolio, Nov 2026](https://blog.uxfol.io/how-hiring-managers-review-ux-portfolios) | 100+ hiring decision-makers | 65% spend under 4 minutes on the first pass, typically 1 to 2 minutes |
| Storyline Design survey, 2026 | Hiring managers for design portfolios | 71% spend 3 minutes or less deciding whether to continue |
| Contentsquare, Digital Experience Benchmark 2020 | Billions of sessions | Average 62 s on a page, all kinds of site |
| Chartbeat scroll research (Haile, Time, 2014) | Reader sessions on news pages | Most attention at about 550 px; half of readers reach 1,500 px; a check, not an input |
| MCFW-Gaze (Zenodo) | 15 people, 600 s of free web browsing | Looked at, not used: it records gaze on the display with no scroll position, so it cannot say how far down the page anyone got |

So the windows are 1, 3, 7, 15 s, 30 s (default), 1 min, 2 min and the whole page. The depth table ("how far down a viewer gets") and the dashed line on the picture
use the same scroll speed; a reviewer who scrolls faster or slower will see more or less of the page.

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
