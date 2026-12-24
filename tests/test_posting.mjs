// Reading a pasted job posting: what is kept from the model's answer, and that the field comes from what the text supports.
import assert from "node:assert/strict";
import { fieldOf, readPosting, verify } from "../posting.js";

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

// only what the text supports is kept
{
  const p = verify(answer, POSTING);
  assert.deepEqual(p.required, ["C", "RTOS", "Debugging"], "Rust is not in the text");
  assert.deepEqual(p.preferred, ["Python"], "C is already required, Kubernetes is not in the text");
  assert.deepEqual(p.majors, ["Electrical engineering", "Computer engineering"], "Computer science is not named");
  assert.equal(p.citizen, true);
  assert.equal(p.clearance, false);
  assert.equal(p.level, "internship");
  assert.ok(p.titleTerms.includes("embedded") && p.titleTerms.includes("firmware") && !p.titleTerms.includes("intern"));
  const none = verify({ required: "C", preferred: null, majors: ["Nonsense"], level: "sideways" }, "no skills here");
  assert.deepEqual([none.required, none.preferred, none.majors, none.level], [[], [], [], "full-time"]);
  assert.equal(verify({ required: ["C++ (11)"] }, "knowledge of C++ (11)").required.length, 1, "a name with punctuation is matched as written");
  assert.equal(verify({ required: ["x".repeat(500)] }, POSTING).required.length, 0);
}

// the field: the model's guess stands when the text supports it, and is replaced when the text points somewhere else
{
  const web = "Software Engineer Intern. You will build web services in Python and Go, deploy them with Docker and Kubernetes, and write SQL against PostgreSQL.";
  assert.equal(fieldOf("Software", "Software Engineer Intern", web), "Software");
  assert.equal(fieldOf("Business", "Software Engineer Intern", web), "Software", "a field with nothing in the text is replaced by the one with the evidence");
  assert.equal(fieldOf("", "Software Engineer Intern", web), "Software");
  const help = "IT Support Intern. You will answer help desk tickets, reset passwords in Active Directory and set up Windows laptops and Microsoft 365 accounts for staff.";
  assert.equal(fieldOf("Software", "IT Support Intern", help), "IT and support", "help desk work is not software");
  assert.equal(fieldOf("Made up", "Intern", "Nothing that points anywhere."), "", "no evidence and no valid guess is no field");
  assert.equal(fieldOf("Hardware", "Intern", "Nothing that points anywhere."), "Hardware", "no evidence leaves a valid guess alone");
}

// pasted text
{
  const model = ai({ response: answer });
  const p = await readPosting({ text: POSTING }, model);
  assert.deepEqual(p.required, ["C", "RTOS", "Debugging"]);
  assert.equal(p.chars, POSTING.length);
  assert.equal(model.calls.length, 1);
  assert.equal(model.calls[0][1].messages[1].content, POSTING, "the posting text goes to the model as it is");
  assert.match(model.calls[0][1].messages[0].content, /Python.*Kubernetes/s, "the model is given the skill names to write");
  assert.match(model.calls[0][1].messages[0].content, /IT and support/, "and the fields to choose from");
  // the model may hand back a JSON string instead of an object
  assert.equal((await readPosting({ text: POSTING }, ai({ response: JSON.stringify(answer) }))).title, "Embedded Software Intern");
  assert.match((await readPosting({ text: "Intern wanted." }, ai({ response: answer }))).error, /too short/);
  assert.match((await readPosting({}, ai({ response: answer }))).error, /too short/);
  assert.match((await readPosting({ text: "  https://boards.greenhouse.io/acme/jobs/4001 " }, model)).error, /paste the text/);
  assert.equal(model.calls.length, 1, "a link is not sent to the model");
  assert.match((await readPosting({ text: POSTING }, ai(new Error("JSON Mode couldn't be met")))).error, /could not be read/);
  assert.match((await readPosting({ text: POSTING }, ai({ response: "not json" }))).error, /could not be read/);
  assert.match((await readPosting({ text: POSTING }, ai({ response: { ...answer, required: ["Rust"], preferred: [] } }))).error, /No skills/);
  const long = await readPosting({ text: `${POSTING}\n${"filler ".repeat(30_000)}` }, model);
  assert.ok(model.calls.at(-1)[1].messages[1].content.length <= 14_000, "the model sees a bounded amount");
  assert.equal(long.required.length, 3);
}
console.log("posting ok");
