// Role types, told from a posting's title. The Role filter (app.js) and the email alerts (accounts.js) share this list.
// key: [name, pattern, color key in app.js]

export const ROLES = {
  software: ["Software engineering, any kind", /software|\bswe\b|\bsde\b|full[- ]?stack|front[- ]?end|back[- ]?end|\bweb dev|\bdeveloper\b|application engineer/i, "low"],
  fullstack: ["Full stack", /full[- ]?stack/i, "low"],
  frontend: ["Front end", /front[- ]?end|\bui (?:engineer|developer)|\bweb dev|\breact\b/i, "low"],
  backend: ["Back end", /back[- ]?end|\bapi (?:engineer|developer)|distributed systems|server[- ]side/i, "low"],
  mobile: ["Mobile", /\bios\b|\bandroid\b|\bmobile (?:app|dev|eng|soft)|react native/i, "low"],
  cloud: ["Cloud and DevOps", /dev ?ops|\bsre\b|site reliability|\bcloud\b|infrastructure (?:eng|soft)|platform eng/i, "low"],
  embedded: ["Embedded and firmware", /embedded|firmware|\brtos\b|device driver|\bbsp\b/i, "hw"],
  hardware: ["Hardware and electrical", /hardware|electrical|electronic|\bpcb\b|circuit|power systems|\brf\b|analog|mixed[- ]signal|signal integrity|\bfpga\b|\basic\b|\bvlsi\b|silicon|semiconductor/i, "hw"],
  chip: ["Chip design, FPGA and verification", /\bfpga\b|\basic\b|\bvlsi\b|\brtl\b|\bsoc\b|design verification|physical design|silicon|\bcpu\b|\bgpu\b|chip design|digital design/i, "hw"],
  robotics: ["Robotics and controls", /robot|mechatronic|autonom|controls? (?:eng|sys|soft)|perception/i, "hw"],
  ai: ["AI and machine learning", /machine learning|\bml\b|\bai\b|artificial intelligence|deep learning|computer vision|\bnlp\b|\bllms?\b/i, "algo"],
  data: ["Data science and analytics", /data (?:scien|analy)|analytics|business intelligence|statistic/i, "algo"],
  dataeng: ["Data engineering", /data (?:eng|platform|infra|pipeline)|\betl\b/i, "algo"],
  quant: ["Quant and trading", /\bquant|\btrad(?:er|ing)\b/i, "algo"],
  research: ["Research", /\bresearch/i, "algo"],
  security: ["Security", /cyber|(?:information|network|product|application|cloud|offensive) security|security (?:eng|anal|res|oper)|penetration test/i, "bad"],
  test: ["QA and test", /\bqa\b|quality assurance|\btest (?:eng|auto|dev)|\bsdet\b/i, "sec"],
  it: ["IT and support", /\bit (?:intern|support|anal|spec|oper)|information technology|help ?desk|systems? admin|technical support/i, "sec"],
  product: ["Product management", /product (?:manag|owner|strateg)|program manag/i, "mid"],
  design: ["Design and UX", /\bux\b|\bui\/ux\b|product design|graphic design|user experience|interaction design|visual design/i, "pink"],
  games: ["Games", /\bgame(?:s|play)?\b|\bunity\b|unreal/i, "pink"],
  mechanical: ["Mechanical and manufacturing", /mechanical|manufactur|industrial eng|process eng|thermal/i, "hw"],
  aero: ["Aerospace", /aerospace|avionics|propulsion|flight|spacecraft|satellite/i, "hw"],
  civil: ["Civil and construction", /\bcivil\b|structural|construction|transportation eng|architect(?:ure|ural)\b/i, "mid"],
  bio: ["Chemical, biotech and lab", /chemical|chemist|biolog|biotech|biomed|laborator|pharma/i, "sec"],
  finance: ["Finance and accounting", /financ|account(?:ing|ant)|\baudit|\btax\b|investment|bank(?:ing|er)|private equity|treasury/i, "good"],
  consulting: ["Consulting and business", /consult|business (?:anal|dev|oper)|strategy/i, "good"],
  marketing: ["Marketing and content", /marketing|social media|content|communications|public relations|\bbrand/i, "pink"],
  sales: ["Sales", /\bsales\b|account (?:exec|manag)|customer success/i, "pink"],
  people: ["People and recruiting", /human resources|\bhr\b|talent|recruit|people (?:oper|team)/i, "pink"],
  supply: ["Supply chain and operations", /supply chain|logistics|procurement|operations|purchasing/i, "mid"],
};

const LIST = Object.entries(ROLES);
const NONE = [];
export function rolesOf(title) {
  let out = NONE;
  for (const [key, [, pattern]] of LIST) if (pattern.test(title)) { if (out === NONE) out = []; out.push(key); }
  return out;
}
