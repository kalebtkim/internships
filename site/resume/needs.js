// What one recruiter looks for in each kind of intern, copied from the panel shown in his videos
// (Headless Headhunter on YouTube). Each role uses his newest complete panel; `videos` is how many videos had one.
//
// all: every part should be there. any: one is enough. extra: his "extra credit", not scored.
// ask: something a word search cannot judge, so the page asks the reader instead.

const LANGS = {
  Python: /\bpython\b/i, Java: /\bjava\b/i, "C++": /(?<![\w+])C\+\+/i, C: /(?<![\w+#.&])C(?![\w+#'’&])/, "C#": /(?<![\w+])C#|\.NET\b/i,
  Go: /(?<![\w-])Go(?:lang)?(?![\w-])/, TypeScript: /\btypescript\b/i, JavaScript: /\bjava ?script\b/i,
};
const T = {
  ...LANGS,
  "HTML and CSS": /\bHTML5?\b|\bCSS3?\b/, R: /(?<![\w&.])R(?![\w&.'’])/, MATLAB: /\bmatlab\b/i,
  SQL: /SQL/i, Cloud: /\bcloud\b|\bAWS\b|\bazure\b|\bGCP\b|\bEC2\b/i, APIs: /\bAPIs?\b|\bREST(?:ful)?\b/, Git: /\bgit(?:hub|lab)?\b/i,
  AI: /\bAI\b|\bLLMs?\b|[Aa]rtificial [Ii]ntelligence/, "Machine learning": /\bML\b|machine learning|deep learning/i,
  RAG: /\bRAG\b|retrieval[- ]augmented/i, "Generative or agentic AI": /gen(?:erative)? ?AI|agentic|\bAI agents?\b/i,
  "AI tools": /chat ?gpt|\bclaude\b|copilot|\bcursor\b(?! )|\bAI tools?\b/i, "LangChain or LangGraph": /lang ?(?:chain|graph)/i,
  React: /\breact(?:\.?js)?\b/i, "A library or framework": /\b(?:react|angular|vue|next|node|express|svelte)(?:\.?js)?\b|spring|django|flask|fastapi|pandas|numpy|pytorch|tensorflow|scikit|opencv|\bROS ?2?\b|googletest|\bQt\b|\.NET\b/i,
  "SDLC or Agile": /\bSDLC\b|\bagile\b|\bscrum\b/i, "CI/CD": /\bCI ?\/ ?CD\b|continuous (?:integration|delivery|deployment)|jenkins|github actions/i,
  Linux: /\blinux\b|\bunix\b|ubuntu|debian|\bnixos\b/i, RTOS: /RTOS\b|real[- ]time operating|zephyr|vxworks|\bQNX\b/i, "Shell scripting": /\bshell\b|\bbash\b|powershell/i,
  FPGA: /\bFPGAs?\b|verilog|\bVHDL\b/i,
  "Microsoft Office": /microsoft office|\bMS office\b|office (?:suite|365)|microsoft 365|\bExcel\b|\bPowerPoint\b/i, Excel: /\bExcel\b/, PowerPoint: /power ?point/i,
  "Power BI": /power ?bi\b/i, Tableau: /\btableau\b/i, Snowflake: /snowflake/i, "Data modeling": /data model/i, "Data warehouse": /data warehous|snowflake|redshift|bigquery/i,
  "ETL or ELT": /\bETL\b|\bELT\b/, "Data structures": /data structures?/i, Pipelines: /pipelines?/i,
  Pandas: /\bpandas\b/i, NumPy: /\bnumpy\b/i, "scikit-learn": /scikit|sklearn/i, TensorFlow: /tensorflow/i, PyTorch: /pytorch/i,
  DevOps: /\bdev ?ops\b/i, "Infrastructure as code": /infrastructure[- ]as[- ]code|\bIaC\b|terraform/i, Kubernetes: /kubernetes|\bk8s\b/i, Terraform: /terraform/i, Helm: /\bhelm\b/i, Ansible: /ansible/i, Chef: /\bchef\b/i,
  Networking: /network(?:ing|s)?\b|TCP\/IP/i, "Security principles": /cyber ?security|information security|security principles|\bCIA triad\b/i, "Phishing or malware": /phishing|malware/i, Windows: /\bwindows\b/i, Presentations: /present(?:ed|ations?|ing)\b/i, Firewalls: /firewalls?/i,
  "AutoCAD or CAD": /\bCAD\b|auto ?cad|solidworks|inventor|\bfusion\b|onshape|\bcreo\b|\bcatia\b/i, SolidWorks: /solidworks/i, Revit: /\brevit\b/i,
  Finance: /financ/i, "Financial modeling": /financial model/i, Reporting: /\breport(?:s|ing|ed)?\b/i, Forecasting: /forecast/i,
  Quantitative: /quantitative|\bquant\b/i, "Systematic trading": /systematic trading|algorithmic trading|trading/i, "Financial markets": /financial markets?|trading/i,
  "Social media": /social media/i, "Digital marketing": /digital marketing/i, Canva: /\bcanva\b/i, Multitasking: /multi-?task/i, Deadlines: /deadlines?/i,
  Sourcing: /sourc(?:ing|ed)|passive candidates|headhunt/i, "LinkedIn Recruiter": /linkedin recruiter/i, "An applicant tracking system": /\bATS\b|applicant tracking|greenhouse|\blever\b|workday/i, Screening: /screen(?:ing|ed)/i, Interviewing: /interview(?:ing|ed)/i, "Hiring managers": /hiring managers?|stakeholders?/i, "Labor laws": /labou?r laws?|employment law/i,
  SPC: /\bSPC\b|statistical process control/i, FMEA: /\bFMEA\b/i, "Control charts": /control charts?/i, ISO: /\bISO\b/, Manufacturing: /manufactur/i, "ERP or SAP": /\bERP\b|\bSAP\b/,
  "Supply chain": /supply chain/i, Figma: /figma/i, "Adobe Creative Suite": /adobe|photoshop|illustrator/i, "Google Workspace": /google (?:workspace|docs|sheets|slides)/i, "A/B testing": /A\/B test/i, "Wireframing or research": /wirefram|user research|usability/i, "UI/UX": /\bUI\b|\bUX\b/,
  "Data that changed a decision": /\bdata\b.{0,80}(?:decid|decision|influenc|recommend|convinc)|(?:decid|decision|influenc|recommend|convinc).{0,80}\bdata\b/i, "Cross-functional work": /cross[- ]functional/i,
  Portfolio: /portfolio|behance|dribbble/i,
};

const parts = (names) => names.map((name) => ({ name, find: T[name] }));
const all = (say, ...names) => ({ say, parts: parts(names) });
const any = (say, ...names) => ({ say, any: true, parts: parts(names) });
const extra = (say, ...names) => ({ say, extra: true, parts: parts(names) });
const ask = (say, question) => ({ say, ask: question, parts: [] });

const DEGREE = { say: "Degree", where: "education", parts: [{ name: "Degree", find: /\bB\.?(?:S|A|Eng|Sc|Tech|BA|FA)\b|\bM\.?(?:S|Eng|Sc|BA)\b|\bPh\.?D\b|[Bb]achelor|[Mm]aster|[Aa]ssociate|[Dd]egree\b|[Dd]iploma/ }], tip: "Name the degree and the school." };
const TEAM = { say: "Ability to work with others", tip: "Say who you worked with inside a bullet, such as “with two other engineers”.",
  // "tasks across seven teams" is sorting work, not working with people, so "team" needs a word like "with" or "on a".
  parts: [{ name: "Working with others", find: /collaborat|cross[- ]functional|team-?mates?\b|teamwork|\b(?:in|on|with|within|part of) (?:an? |the |our |my )?(?:[\w-]+ ){0,3}teams?\b|\b(?:work|met|meet|partner|pair)(?:ed|ing)? (?:[\w-]+ ){0,2}(?:with|alongside)\b|stakeholders?|\bpair(?:ed)?[- ]program|\bwith (?:(?!the\b)[\w-]+ ){0,3}(?:engineers|students|designers|developers|researchers|scientists|classmates|peers|staff|clients|users)\b/i }] };
const LED = { say: "Takes direction and criticism", tip: "Say who guided you or what feedback you acted on. He likes “took direction from the lead professor” and “made changes from code reviews”. For interns he wants to see you being led, not leading.",
  parts: [{ name: "Taking direction or feedback", find: /\bfeedback\b|critici[sz]|(?:code|design|peer) reviews?\b|(?:took|taking|under|with) (?:the )?(?:direction|guidance|supervision)|supervised by|supervisors?\b|mentor(?:ed by|ship)|report(?:ed|ing) to\b|(?:from|by|to|with) (?:my |the |a |an |our )?(?:[\w-]+ )?(?:manager|professor|mentor|adviser|advisor|instructor)s?\b/i }] };
const PLAIN = { say: "Explains technical things to non-technical people", tip: "Mention explaining, presenting or demonstrating your work to people outside it.",
  parts: [{ name: "Explaining it simply", find: /non-?technical|stakeholders?|\bexplain|\bpresent(?:ed|ing)\b|\bdemo(?:s|ed|nstrat\w+)?\b|\btrain(?:ed|ing) (?:[\w-]+ ){0,3}(?:staff|users|students|engineers|members)|customers?\b|clients?\b/i }] };
const SOFT = [TEAM, LED];

const languages = any("One of these languages", "Java", "C++", "Go", "TypeScript", "JavaScript", "HTML and CSS", "Python", "C#");
const anyLanguage = any("A programming language", ...Object.keys(LANGS));
const stack = [anyLanguage, all("Library, SQL and cloud", "A library or framework", "SQL", "Cloud")];
const software = [DEGREE, languages, all("SQL, APIs, cloud and AI", "SQL", "APIs", "Cloud", "AI"), ...SOFT];
const basicAI = all("Basic AI", "AI", "Machine learning", "RAG", "Generative or agentic AI", "AI tools", "LangChain or LangGraph");
const basicSoftware = (first) => [first, all("Basic software", "TypeScript", "JavaScript", "React", "SQL", "Git", "Cloud", "APIs")];
const industry = (say) => ask(say, "Does each job say what the industry and the product were, in plain words?");

// search: the matching key in ../roles.js, so the page can link to those internships.
export const NEEDS = {
  software: { group: "Software", name: "Software engineer", search: "software", videos: 194, video: "4-WoP8M8K6A", at: 42, needs: software },
  fullstack: { group: "Software", name: "Full stack", search: "fullstack", videos: 14, video: "e3agq56TBLo", at: 1270, needs: software },
  backend: { group: "Software", name: "Back end", search: "backend", videos: 3, video: "tJ49hkp1NC8", at: 10, needs: [DEGREE, anyLanguage, all("The rest of the stack", "A library or framework", "SQL", "Cloud", "SDLC or Agile", "Git"), ...SOFT] },
  frontend: { group: "Software", name: "Front end", search: "frontend", videos: 2, video: "r865Sql7Y0g", at: 10, needs: [...stack, ...SOFT] },
  python: { group: "Software", name: "Python developer", search: "software", videos: 2, video: "hqFA029zGUM", at: 10, needs: [DEGREE, all("Python", "Python"), all("Library, SQL and cloud", "A library or framework", "SQL", "Cloud"), ...SOFT] },
  devops: { group: "Software", name: "DevOps and SRE", search: "cloud", videos: 5, video: "VrolkOLOOKM", at: 1792, needs: [DEGREE, all("DevOps and cloud", "DevOps", "Cloud"), all("CI/CD", "CI/CD"), any("A coding or scripting language", "Python", "Java", "Shell scripting"), all("Linux and infrastructure as code", "Linux", "Infrastructure as code"), any("One of his tools", "Kubernetes", "Terraform", "Helm", "Ansible", "Chef"), ...SOFT] },
  security: { group: "Software", name: "Cybersecurity", search: "security", videos: 8, video: "UmmEl-qfJNM", at: 457, needs: [DEGREE, all("Basic security and IT support", "Microsoft Office", "Networking", "Security principles", "Phishing or malware", "Windows", "Presentations", "Firewalls"), ...SOFT] },

  embedded: { group: "Hardware and engineering", name: "Embedded software", search: "embedded", videos: 17, video: "p-bXn08o3lA", at: 998, needs: [any("Python, C or C++", "Python", "C", "C++"), all("Linux, RTOS and shell scripting", "Linux", "RTOS", "Shell scripting"), all("AI and FPGA, new on his latest list", "AI", "FPGA"), industry("Industry and type of product"), DEGREE, ...SOFT] },
  electrical: { group: "Hardware and engineering", name: "Electrical engineer", search: "hardware", videos: 2, video: "gIOEGcFVKOs", at: 1123, needs: [{ ...DEGREE, say: "Degree from an ABET-accredited school" }, all("Microsoft Office", "Microsoft Office"), all("AutoCAD and Revit", "AutoCAD or CAD", "Revit"), PLAIN, ...SOFT] },
  mechanical: { group: "Hardware and engineering", name: "Mechanical engineer", search: "mechanical", videos: 10, video: "XGos0LdqvtA", at: 805, needs: [DEGREE, all("Office, CAD and SolidWorks", "Microsoft Office", "AutoCAD or CAD", "SolidWorks"), industry("Industry and what you worked on"), ...SOFT] },
  quality: { group: "Hardware and engineering", name: "Quality engineer", search: "test", videos: 1, video: "yOI4UFFVeAg", at: 10, needs: [DEGREE, all("Quality basics", "SPC", "FMEA", "Control charts", "ISO", "Manufacturing", "ERP or SAP", "Microsoft Office"), industry("What you worked on and its industry"), ...SOFT] },

  ai: { group: "Data and AI", name: "AI engineer", search: "ai", videos: 21, video: "ChVzhx5307o", at: 42, needs: [DEGREE, ...basicSoftware(any("Python or Java", "Python", "Java")), basicAI, PLAIN, ...SOFT] },
  ml: { group: "Data and AI", name: "Machine learning engineer", search: "ai", videos: 14, video: "knf7O7uquO0", at: 1746, needs: [DEGREE, ...basicSoftware(all("Python", "Python")), basicAI, PLAIN, ...SOFT] },
  scientist: { group: "Data and AI", name: "Data scientist", search: "data", videos: 6, video: "YMDuVH1TtPU", at: 677, needs: [DEGREE, all("SQL, Python and machine learning", "SQL", "Python", "Machine learning"), all("The usual libraries", "Pandas", "NumPy", "scikit-learn", "TensorFlow", "PyTorch"), all("Power BI dashboards", "Power BI"), ...SOFT] },
  analyst: { group: "Data and AI", name: "Data analyst", search: "data", videos: 5, video: "5elqTF2r5YA", at: 1355, needs: [DEGREE, all("Analysis tools", "SQL", "Python", "Power BI", "Tableau", "Excel", "PowerPoint", "AI tools", "R"), ...SOFT] },
  dataeng: { group: "Data and AI", name: "Data engineer", search: "dataeng", videos: 4, video: "BMvYdlN1TjU", at: 941, needs: [DEGREE, any("Python or Java", "Python", "Java"), all("SQL and cloud", "SQL", "Cloud"), all("Data engineering basics", "CI/CD", "Git", "Data modeling", "Data warehouse", "ETL or ELT", "Data structures"), ...SOFT, extra("Extra credit", "MATLAB", "AI", "Pipelines")] },
  quant: { group: "Data and AI", name: "Quant", search: "quant", videos: 4, video: "CCkrnY04XfM", at: 1647, needs: [DEGREE, any("Python, C++ or C#", "Python", "C++", "C#"), all("Linux, finance and trading", "Linux", "Finance", "Quantitative", "Systematic trading", "Financial markets"), PLAIN, ...SOFT] },

  product: { group: "Business and design", name: "Product manager", search: "product", videos: 3, video: "ROMypjOrr7w", at: 2069, needs: [DEGREE, all("Microsoft Office", "Microsoft Office"), PLAIN, all("Influenced people with data", "Data that changed a decision"), ...SOFT, extra("Nice to have", "Cross-functional work", "AI")] },
  business: { group: "Business and design", name: "Business analyst", search: "consulting", videos: 3, video: "WD2n9AggOHQ", at: 476, needs: [DEGREE, all("Analysis tools", "SQL", "Snowflake", "Python", "Tableau", "Power BI", "Excel", "PowerPoint", "Deadlines"), ...SOFT] },
  finance: { group: "Business and design", name: "Financial analyst", search: "finance", videos: 2, video: "Shy91HeB4WA", at: 714, needs: [DEGREE, all("Microsoft Office", "Microsoft Office"), PLAIN, all("Finance", "Finance", "Financial modeling", "Reporting", "Forecasting"), all("AI and LLMs", "AI"), ...SOFT] },
  supply: { group: "Business and design", name: "Supply chain", search: "supply", videos: 2, video: "z9Dw43AML6Y", at: 729, needs: [DEGREE, all("Industry basics", "Supply chain", "Microsoft Office", "Multitasking"), any("Tableau or Power BI", "Tableau", "Power BI"), ...SOFT] },
  marketing: { group: "Business and design", name: "Marketing", search: "marketing", videos: 1, video: "ABnrectf6go", at: 987, needs: [all("Marketing basics", "Social media", "Digital marketing", "Excel", "Canva", "Multitasking"), TEAM] },
  people: { group: "Business and design", name: "Human resources", search: "people", videos: 1, video: "UctnpmuN9VQ", at: 6, needs: [DEGREE, all("Recruiting basics", "Sourcing", "LinkedIn Recruiter", "An applicant tracking system", "Screening", "Interviewing", "Hiring managers", "Multitasking", "Labor laws"), industry("Industry, its roles, and the kind of company")] },
  design: { group: "Business and design", name: "UI and UX designer", search: "design", videos: 1, video: "SoAbpAGCcgo", at: 546, needs: [DEGREE, { ...all("Portfolio", "Portfolio"), where: "anywhere", tip: "Link it at the very top." }, all("Design tools", "Figma", "Adobe Creative Suite", "Google Workspace", "A/B testing", "Wireframing or research", "AI", "UI/UX"), ...SOFT] },
};
