import sys; sys.path.insert(0,"/home/caeroseoul/internships/pipeline")
import extract as e
T=lambda t,d="",f=False:e.is_internship(t,d,f)
yes=["Construction Project Manager Intern or Co-Op (Summer 2027)","HR Manager - Internship","Software Engineer Co-Op","DVM Student Externship","Student - LSB Fulfillment & Operations Coordinator Intern","Hardware Engineer Co-op","Internal Audit Intern","International Tax Intern"]
no=["Undergraduate Internship Manager, College of Business","Manager, Division Executive & Internal Communications","International Tax Manager","Coop Steward - Part time","Internship Program Coordinator","Director of Internships","Food Co-op Cashier","Internal Medicine Physician","Praktikum Mechatronik","Werkstudent Marketing","Student Assistant, Library","Student Worker"]
for x in yes: assert T(x),x
for x in no: assert not T(x),x
L=e.LEVELS; lv=lambda d,t="Intern":[L[i] for i in range(10) if e.eligibility(t,d)["lv"]>>i&1]
A=e.AY_END
C=[("Must be a rising junior or above pursuing a bachelor's",["Sophomore","Junior","Senior"]),("Open to sophomores and above",["Sophomore","Junior","Senior"]),(f"Expected graduation between December {A} and June {A+2}",["Sophomore","Junior"]),
(f"graduating in {A+3} or later",["Freshman"]),("At least sophomore standing",["Sophomore","Junior","Senior"]),("current freshman or sophomore students",["Freshman","Sophomore"]),("someone entering their senior year of college",["Junior"]),
("Work with senior and junior engineers",[]),("present to senior leadership",[]),("Must be a current high school senior",["High school"]),("Completed at least two years of college coursework",["Sophomore","Junior","Senior"]),("sponsor the MBA CRE conference",[]),("juniors through seniors only, college students",["Junior","Senior"])]
for d,w in C: assert lv(d)==w,(d,lv(d),w)
assert e.eligibility("Intern","pursuing a Bachelor's degree in EE")["any_ug"]
P=[("The pay range is $25.50 - $38 per hour.",(25.5,38,"hour")),("salary: $8,000 per month",(8000,8000,"month")),("base salary range $53,992-$85,343 annually",(53992,85343,"year")),("$2 billion in revenue",None),("$5,000 relocation bonus",None),("a $50M fund",None),("Hourly rate: $20-$25",(20,25,"hour")),("wage of $35k - $45k per year",(35000,45000,"year"))]
for d,w in P: assert e.pay_from_text(d)==w,(d,e.pay_from_text(d))
import datetime as dt; r=dt.date(2026,12,1)
D=[("Application deadline: January 15, 2027",dt.date(2027,1,15)),("Apply by 1/9/2027",dt.date(2027,1,9)),("Applications close on March 3",dt.date(2027,3,3)),("The program starts June 1, 2027",None),("application window is expected to close on: 02/21/2027",dt.date(2027,2,21))]
for d,w in D: assert e.deadline(None,r,d)==w,(d,e.deadline(None,r,d))
F=lambda d:e.flags("Intern",d,False,False)
assert "visa_no" in F("We are unable to provide visa sponsorship for this role") and "visa_yes" in F("Visa sponsorship is available") and "citizen" in F("Must be a U.S. citizen") and "us_person" in F("must be a U.S. citizen or permanent resident") and "citizen" not in F("must be a U.S. citizen or permanent resident")
assert "unpaid" in F("This is an unpaid internship") and "unpaid" not in F("unpaid time off")
assert e.terms("Software Intern - Summer 2027","")==["Summer 2027"] and e.gpa("minimum 3.2 GPA")==3.2 and e.gpa("GPA of 3.0 or higher on a 4.0 scale")==3.0
assert e.states("Austin, TX, USA")==["TX"] and e.states("US-CA-Santa Clara")==["CA"] and e.states("Washington, DC")==["DC"]
# only US internships a student below a master's can take
J=lambda t,loc,d="",**k:e.extract({"key":"k","source":"x","title":t,"location":loc,"description":d,**k})
assert J("Software Intern","Austin, TX") and J("Software Intern","San Francisco") and J("Software Intern","Remote","Open to candidates in the United States.") and J("Software Intern","","",country_iso="US")
assert not J("Software Intern","Berlin, Germany") and not J("Software Intern","Toronto, ON",country_iso="CA") and not J("Software Intern","Paris") and not J("Software Intern","Remote","Based in Canada.")
assert not J("Software Intern","Remote") and not J("Software Intern","London, UK") and not J("Intern","Austin, TX",country_iso="IN")
assert not J("PhD Software Intern","Austin, TX") and not J("Pharmacy Intern","Dallas, TX","Enrolled in an accredited school of pharmacy") and not J("Finance Intern (MBA)","Boston, MA")
assert not J("Research Intern","Seattle, WA","Currently enrolled in a Master's or PhD program.")
assert J("Research Intern","Seattle, WA","Pursuing a Bachelor's, Master's or PhD in computer science.") and J("Software Intern","Austin, TX","Rising junior or senior; MS students welcome.")
assert not J("High School Summer Intern","Austin, TX","Must be a current high school senior.") and J("Intern","Austin, TX","Open to all students.")
print("all pass")
