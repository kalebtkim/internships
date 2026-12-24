// Reading a job posting: text out of HTML, the employers' boards, and what is kept from the model's answer.
import assert from "node:assert/strict";
import { htmlToText, jobPostingIn, readLink, readPosting, verify } from "../posting.js";

const POSTING = `Embedded Software Intern at Acme Robotics
About the role: you will write firmware for our motor controllers and debug it on real hardware.
Requirements
- Pursuing a degree in Electrical Engineering or Computer Engineering
- Experience with C and an RTOS such as FreeRTOS
- Comfortable debugging with an oscilloscope
Nice to have
- Python for test scripts
This role requires U.S. citizenship because of export control rules.`;

const answer = { title: "Embedded Software Intern", company: "Acme Robotics", level: "internship", field: "embedded software", group: "Hardware", titleTerms: ["embedded", "Firmware"],
  required: ["C", "RTOS", "Debugging", "Rust"], preferred: ["Python", "C", "Kubernetes"], majors: ["Electrical engineering", "Computer engineering", "Computer science"] };
const ai = (out) => ({ calls: [], async run(model, input) { this.calls.push([model, input]); if (out instanceof Error) throw out; return out; } });

// the text a reader sees
assert.equal(htmlToText("<h2>Role</h2><p>Write&nbsp;C &amp; Python</p><ul><li>One</li><li>Two</li></ul><script>var x = 1</script><style>p{}</style>"), "Role\nWrite C & Python\n\n- One\n- Two");
assert.equal(htmlToText("&lt;p&gt;not a tag&lt;/p&gt; &#8226; &#x41;"), "<p>not a tag</p> • A");

// structured data on a page, nested in a graph or a list
{
  const page = (data) => `<html><script type="application/ld+json">${JSON.stringify(data)}</script></html>`;
  const job = { "@type": "JobPosting", title: "Data Intern", hiringOrganization: { name: "Initech" }, description: "&lt;p&gt;Use SQL daily&lt;/p&gt;" };
  assert.deepEqual(jobPostingIn(page(job)), { title: "Data Intern", company: "Initech", text: "Use SQL daily" });
  assert.equal(jobPostingIn(page({ "@graph": [{ "@type": "WebSite" }, job] })).company, "Initech");
  assert.equal(jobPostingIn(page([{ "@type": ["Thing", "JobPosting"], title: "X", description: "<b>y</b>" }])).text, "y");
  assert.equal(jobPostingIn(page({ "@type": "WebSite" })), null);
  assert.equal(jobPostingIn(`<script type="application/ld+json">{broken</script>`), null);
}

// only what the text supports is kept
{
  const p = verify(answer, POSTING, "paste");
  assert.deepEqual(p.required, ["C", "RTOS", "Debugging"], "Rust is not in the text");
  assert.deepEqual(p.preferred, ["Python"], "C is already required, Kubernetes is not in the text");
  assert.deepEqual(p.majors, ["Electrical engineering", "Computer engineering"], "Computer science is not named");
  assert.equal(p.citizen, true);
  assert.equal(p.clearance, false);
  assert.equal(p.level, "internship");
  assert.equal(p.group, "Hardware");
  assert.equal(verify({ ...answer, group: "Made up" }, POSTING, "paste").group, "", "a field this site does not know is dropped");
  assert.ok(p.titleTerms.includes("embedded") && p.titleTerms.includes("firmware") && !p.titleTerms.includes("intern"));
  const none = verify({ required: "C", preferred: null, majors: ["Nonsense"], level: "sideways" }, "no skills here", "paste");
  assert.deepEqual([none.required, none.preferred, none.majors, none.level], [[], [], [], "full-time"]);
  assert.equal(verify({ required: ["C++ (11)"] }, "knowledge of C++ (11)", "paste").required.length, 1, "a name with punctuation is matched as written");
  assert.equal(verify({ required: ["x".repeat(500)] }, POSTING, "paste").required.length, 0);
}

// pasted text
{
  const model = ai({ response: answer });
  const p = await readPosting({ text: POSTING }, model);
  assert.equal(p.source, "paste");
  assert.deepEqual(p.required, ["C", "RTOS", "Debugging"]);
  assert.equal(model.calls.length, 1);
  assert.equal(model.calls[0][1].messages[1].content, POSTING, "the posting text goes to the model as it is");
  assert.match(model.calls[0][1].messages[0].content, /Python.*Kubernetes/s, "the model is given the skill names to write");
  // the model may hand back a JSON string instead of an object
  assert.equal((await readPosting({ text: POSTING }, ai({ response: JSON.stringify(answer) }))).title, "Embedded Software Intern");
  assert.match((await readPosting({ text: "Intern wanted." }, ai({ response: answer }))).error, /too short/);
  assert.match((await readPosting({}, ai({ response: answer }))).error, /too short/);
  assert.match((await readPosting({ text: POSTING }, ai(new Error("JSON Mode couldn't be met")))).error, /could not be read/);
  assert.match((await readPosting({ text: POSTING }, ai({ response: "not json" }))).error, /could not be read/);
  assert.match((await readPosting({ text: POSTING }, ai({ response: { ...answer, required: ["Rust"], preferred: [] } }))).error, /No skills/);
  const long = await readPosting({ text: `${POSTING}\n${"filler ".repeat(30_000)}` }, model);
  assert.ok(model.calls.at(-1)[1].messages[1].content.length <= 14_000, "the model sees a bounded amount");
  assert.equal(long.required.length, 3);
}

// employers' boards: the answer is read from the board's own JSON, at a fixed address
{
  const seen = [];
  const reply = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  const get = async (url) => {
    seen.push(url);
    if (url === "https://boards-api.greenhouse.io/v1/boards/acme/jobs/4001") return reply({ title: "Firmware Intern", company_name: "Acme", content: "&lt;p&gt;Write C for an RTOS&lt;/p&gt;" });
    if (url === "https://boards-api.greenhouse.io/v1/boards/acme/jobs/4002") return reply({ title: "Firmware Intern", content: `&lt;p&gt;${POSTING.replace(/\n/g, "&lt;br&gt;")}&lt;/p&gt;` });
    if (url === "https://api.lever.co/v0/postings/acme/0b9a2f6e-1111-4222-8333-444455556666") return reply({ text: "Lever Intern", descriptionPlain: "Python", lists: [{ text: "You have", content: "<li>SQL</li>" }], additionalPlain: "Equal opportunity." });
    if (url === "https://api.ashbyhq.com/posting-api/job-board/acme") return reply({ jobs: [{ id: "x" }, { id: "0b9a2f6e-1111-4222-8333-444455556666", title: "Ashby Intern", descriptionPlain: "Docker and Kubernetes" }] });
    if (url === "https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/Careers/job/Austin-TX/Intern_R1") return reply({ jobPostingInfo: { title: "Workday Intern", jobDescription: "<p>Excel</p>" } });
    return new Response("nope", { status: 404 });
  };
  assert.deepEqual(await readLink("https://boards.greenhouse.io/acme/jobs/4001?gh_src=x", get), { title: "Firmware Intern", company: "Acme", text: "Write C for an RTOS", url: "https://boards.greenhouse.io/acme/jobs/4001?gh_src=x" });
  assert.equal((await readLink("https://job-boards.greenhouse.io/acme/jobs/4001", get)).title, "Firmware Intern");
  const lever = await readLink("https://jobs.lever.co/acme/0b9a2f6e-1111-4222-8333-444455556666/apply", get);
  assert.equal(lever.title, "Lever Intern");
  assert.match(lever.text, /Python[\s\S]*You have\n- SQL[\s\S]*Equal opportunity/);
  assert.equal((await readLink("jobs.ashbyhq.com/acme/0b9a2f6e-1111-4222-8333-444455556666", get)).text, "Docker and Kubernetes");
  assert.equal((await readLink("https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin-TX/Intern_R1", get)).text, "Excel");
  // a board's address cannot be bent into another host or path
  seen.length = 0;
  await readLink("https://boards.greenhouse.io.example.org/acme/jobs/1", get);
  await readLink("https://boards.greenhouse.io/acme/jobs/1/../../../x", get);
  await readLink("https://jobs.lever.co/..%2f..%2fadmin/0b9a2f6e-1111-4222-8333-444455556666", get);
  assert.ok(seen.every((u) => !/boards-api|api\.lever|api\.ashbyhq|wday/.test(u)), `those links are plain pages, not boards:\n${seen.join("\n")}`);
  // a link goes through the model like pasted text, and the board's title wins
  const p = await readPosting({ url: "https://boards.greenhouse.io/acme/jobs/4002" }, ai({ response: { ...answer, title: "Something else", required: ["C", "RTOS"], preferred: [] } }), get);
  assert.equal(p.source, "link");
  assert.equal(p.title, "Firmware Intern");
  assert.equal(p.company, "Acme Robotics", "the model's company stands when the board gives none");
  assert.equal(p.url, "https://boards.greenhouse.io/acme/jobs/4002");
  // a pasted text that is only a link is a link
  assert.equal((await readPosting({ text: "  https://boards.greenhouse.io/acme/jobs/4002 " }, ai({ response: { ...answer, required: ["C"], preferred: [] } }), get)).source, "link");
}

// any other link: a page with JobPosting data, a page with plenty of text, or one that needs scripts
{
  const html = (body) => async () => new Response(body, { headers: { "content-type": "text/html" } });
  const ld = `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Analyst Intern", hiringOrganization: { name: "Initech" }, description: `<p>${POSTING}</p>` })}</script>`;
  const viaLd = await readLink("https://careers.initech.example.org/jobs/1", html(`<html>${ld}</html>`));
  assert.deepEqual([viaLd.title, viaLd.company], ["Analyst Intern", "Initech"]);
  const plain = await readLink("https://careers.initech.example.org/jobs/2", html(`<html><body><p>${POSTING.repeat(3)}</p></body></html>`));
  assert.ok(plain.text.includes("oscilloscope") && !plain.error);
  assert.match((await readLink("https://careers.initech.example.org/jobs/3", html(`<html><body><div id=root></div><script src=app.js></script></body></html>`))).error, /Paste the posting/);
  assert.match((await readLink("http://localhost/jobs/1", html("x"))).error, /Paste the posting|does not look/);
  assert.match((await readLink("ftp://x.example.org/y", html("x"))).error, /does not look/);
  assert.match((await readLink("https://boards.greenhouse.io/acme/jobs/9", async () => new Response("", { status: 404 }))).error, /404|Paste the posting/);
}
console.log("posting ok");
