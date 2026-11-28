const API_BASE = (localStorage.getItem("jh_api") || "").replace(/\/$/, "");
const API_KEY = localStorage.getItem("jh_key") || "";
let jobs = [], profile = {}, applications = [], resumeMeta = null, shortlistOnly = false;
const $ = id => document.getElementById(id);
const norm = s => String(s || "").toLowerCase();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function api(path, opts = {}) {
  if (!API_BASE) throw new Error("Set your Worker API URL in Settings first.");
  const r = await fetch(API_BASE + path, { ...opts, headers: { "Content-Type": "application/json", "X-App-Key": API_KEY, ...(opts.headers || {}) } });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Request failed (" + r.status + ")");
  return data;
}
const defaultSkills = [".net","c#","asp.net","sql","angular","typescript","javascript","azure","api","microservices","fullstack","react","html","css","entity framework"];
function match(job) {
  const text = norm([job.title, job.description].join(" "));
  const skills = profile.skills?.length ? profile.skills : defaultSkills;
  const hits = skills.filter(s => s && text.includes(norm(s)));
  let points = Math.min(45, hits.length * 7), evidence = [];
  if (hits.length) evidence.push("Skills: " + hits.slice(0, 6).join(", "));
  const title = norm(job.title);
  if (/senior|lead|principal|staff/.test(title)) { points += 12; evidence.push("Senior-level title"); }
  if (/\.net|full.?stack|angular|application developer|software engineer/.test(title)) { points += 15; evidence.push("Target role family"); }
  const loc = norm(job.location);
  if (/bengaluru|bangalore|india/.test(loc)) { points += 15; evidence.push("India/Bengaluru location stated"); }
  else if (job.remote_type === "remote" && /india|worldwide|anywhere|asia|apac/i.test(loc + " " + (job.country_eligibility || ""))) { points += 8; evidence.push("Remote location may include India; verify employer terms"); }
  const age = job.posted_at ? (Date.now() - new Date(job.posted_at).getTime()) / 86400000 : 99;
  if (age <= 15) points += 13; else if (age <= 17) points += 8;
  return { score: Math.min(100, points), evidence, age };
}
function eligible(job) {
  const t = norm([job.title, job.description].join(" "));
  const role = /software engineer|software developer|\.net|full.?stack|angular|application developer|backend developer|frontend developer/.test(t);
  const loc = norm(job.location + " " + (job.country_eligibility || ""));
  const india = /bengaluru|bangalore|india/.test(loc);
  const remoteIndiaPossible = job.remote_type === "remote" && /india|worldwide|anywhere|asia|apac/.test(loc);
  return role && (india || remoteIndiaPossible);
}
function renderJobs() {
  const q = norm($("search").value);
  const found = jobs.filter(eligible).map(j => ({ ...j, match: match(j) })).filter(j => !shortlistOnly || j.match.score >= 75)
    .filter(j => !q || norm([j.title,j.company,j.location].join(" ")).includes(q))
    .sort((a,b) => b.match.score - a.match.score);
  $("jobCount").textContent = found.length;
  $("shortCount").textContent = found.filter(j => j.match.score >= 75).length;
  $("jobList").innerHTML = found.length ? found.map(j =>
    '<article class="job"><div class="jobtop"><div><h3>' + esc(j.title) + '</h3><div>' + esc(j.company) + ' · ' + esc(j.location || "Location not specified") + '</div><div class="meta">' + esc(j.source) + ' · ' + (j.posted_at ? "Posted " + new Date(j.posted_at).toLocaleDateString() : "Posting date unconfirmed") + '</div></div><div class="score">' + j.match.score + '/100</div></div><div class="tags"><span class="tag">' + esc(j.remote_type || "Work mode unknown") + '</span><span class="tag">' + esc(j.salary_text || "Salary undisclosed") + '</span><span class="tag">' + (j.match.age <= 17 ? "Recent" : "Date unconfirmed/older") + '</span></div><p class="meta">' + esc(j.match.evidence.join(" • ") || "Limited match evidence") + '</p><div class="actions"><a href="' + esc(j.url) + '" target="_blank" rel="noopener">View original posting ↗</a><button data-savejob="' + esc(j.id) + '" class="ghost">Save job</button><button data-draft="' + esc(j.id) + '">Prepare to Apply</button></div><p class="meta warning">India eligibility: ' + esc(j.country_eligibility || "Unconfirmed") + ' · Verify on employer site.</p></article>'
  ).join("") : '<div class="empty">No matching jobs found in the currently connected public feeds.</div>';
  document.querySelectorAll("[data-draft]").forEach(b => b.addEventListener("click", () => createDraft(b.dataset.draft)));
  document.querySelectorAll("[data-savejob]").forEach(b => b.addEventListener("click", () => saveJob(b.dataset.savejob)));
}
async function loadJobs() { const x = await api("/api/jobs?limit=300"); jobs = x.jobs || []; renderJobs(); }
async function sync() {
  $("refreshBtn").disabled = true; $("refreshBtn").textContent = "Searching…";
  try { const x = await api("/api/sync", { method: "POST", body: "{}" }); await loadJobs(); const ok = (x.sources || []).filter(s => s.ok).length; const bad = (x.sources || []).filter(s => !s.ok).length; alert("Discovery finished: " + x.discovered + " listings received. " + ok + " source endpoints responded; " + bad + " were unavailable or unknown board slugs. See source errors in the API response."); }
  catch (e) { alert(e.message); }
  finally { $("refreshBtn").disabled = false; $("refreshBtn").textContent = "Refresh jobs"; }
}
async function loadProfile() {
  try {
    const x = await api("/api/profile"); profile = x.profile || {};
    for (const k of ["full_name","email","phone","location","years_experience","notice_period","expected_ctc"]) if ($(k)) $(k).value = profile[k] || "";
    $("resumeText").value = profile.resume_text || "";
    try { profile.skills = JSON.parse(profile.skills_json || "[]"); } catch { profile.skills = []; }
    if ($("skillsDetected")) $("skillsDetected").textContent = profile.skills.length ? "Skills detected in resume: " + profile.skills.join(", ") : "No resume-supported skills saved yet. Save your resume profile to detect skills.";
    await loadResumeMeta();
  } catch (e) { $("profileMsg").textContent = e.message; }
}
async function saveProfile() {
  const p = {};
  for (const k of ["full_name","email","phone","location","years_experience","notice_period","expected_ctc"]) p[k] = $(k).value;
  p.resume_text = $("resumeText").value;
  p.resume_filename = resumeMeta?.filename || profile.resume_filename || "";
  const knownSkills = [".net","c#","asp.net","asp.net core","sql","angular","typescript","javascript","azure","rest api","microservices","full stack","react","html","css","entity framework","ef core","git","docker","kubernetes","aws","azure devops"];
  if (!profile.skills?.length && p.resume_text) profile.skills = knownSkills.filter(s => norm(p.resume_text).includes(norm(s)));
  p.skills = profile.skills || [];
  if ($("skillsDetected")) $("skillsDetected").textContent = p.skills.length ? "Skills detected in resume: " + p.skills.join(", ") : "No skills detected automatically. Add them to your resume text or review manually.";
  try {
    await api("/api/profile", { method: "POST", body: JSON.stringify(p) });
    profile = { ...profile, ...p }; $("profileMsg").textContent = "Profile and extracted resume text saved.";
  } catch (e) { $("profileMsg").textContent = e.message; }
}
async function loadResumeMeta() {
  try {
    const x = await api("/api/resume");
    resumeMeta = x.resume || null;
    $("resumeStored").textContent = resumeMeta ? "Stored securely: " + resumeMeta.filename + " (" + Math.round((resumeMeta.size || 0) / 1024) + " KB)" : "No original resume file stored yet.";
    $("downloadResume").hidden = !resumeMeta;
    $("deleteResume").hidden = !resumeMeta;
  } catch (e) { $("resumeStored").textContent = e.message; }
}
async function downloadResume() {
  const r = await fetch(API_BASE + "/api/resume/file", { headers: { "X-App-Key": API_KEY } });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || "Resume download failed"); }
  const blob = await r.blob(), a = document.createElement("a"), u = URL.createObjectURL(blob);
  a.href = u; a.download = resumeMeta?.filename || "resume"; a.click(); URL.revokeObjectURL(u);
}
async function uploadResume(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) throw new Error("Please choose a resume smaller than 8 MB.");
  const allowed = [".pdf",".txt",".docx"];
  if (!allowed.some(ext => file.name.toLowerCase().endsWith(ext))) throw new Error("Supported formats: PDF, DOCX and TXT.");
  let text = "";
  if (file.name.toLowerCase().endsWith(".pdf")) {
    if (!window.pdfjsLib) throw new Error("PDF reader did not load. You can still upload the file, but text extraction is unavailable.");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    for (let i=1;i<=pdf.numPages;i++) { const page=await pdf.getPage(i), c=await page.getTextContent(); text += c.items.map(x=>x.str).join(" ") + "\n"; }
  } else if (file.name.toLowerCase().endsWith(".docx")) {
    if (!window.mammoth) throw new Error("DOCX reader did not load. Try PDF or TXT.");
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else text = await file.text();
  $("resumeText").value = text;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i, i+0x8000));
  const base64 = btoa(binary);
  $("profileMsg").textContent = "Uploading original resume securely…";
  const result = await api("/api/resume", { method: "POST", body: JSON.stringify({ filename: file.name, content_type: file.type || "application/octet-stream", data_base64: base64 }) });
  resumeMeta = result.resume;
  await saveProfile();
  await loadResumeMeta();
  $("profileMsg").textContent = "Resume uploaded and stored. Text extracted into your profile.";
}
async function loadApps() {
  try {
    const x = await api("/api/applications"); applications = x.applications || [];
    $("appCount").textContent = applications.length;
    $("appList").innerHTML = applications.length ? applications.map(a =>
      '<article class="job"><h3>' + esc(a.title) + '</h3><p>' + esc(a.company) + ' · Status: <b>' + esc(a.status) + '</b></p><label>Update status<select data-status="' + esc(a.id) + '"><option value="saved" ' + (a.status==="saved"?"selected":"") + '>Saved</option><option value="applied" ' + (a.status==="applied"?"selected":"") + '>Applied</option><option value="interview" ' + (a.status==="interview"?"selected":"") + '>Interview</option><option value="rejected" ' + (a.status==="rejected"?"selected":"") + '>Rejected</option><option value="offer" ' + (a.status==="offer"?"selected":"") + '>Offer</option></select></label><div class="actions"><a href="' + esc(a.url) + '" target="_blank" rel="noopener">Open employer application ↗</a><button type="button" data-prepare="' + esc(a.id) + '">View prepared details</button></div></article>'
    ).join("") : '<div class="empty">No tracked applications yet. Use Prepare to Apply on a job to start.</div>';
    document.querySelectorAll("[data-status]").forEach(s=>s.onchange=()=>updateApplicationStatus(s.dataset.status,s.value).catch(e=>alert(e.message)));
    document.querySelectorAll("[data-prepare]").forEach(b=>b.onclick=()=>reviewDraft(b.dataset.prepare));
  } catch (e) { $("appList").textContent = e.message; }
}
async function saveJob(jobId) {
  try {
    const job=jobs.find(j=>j.id===jobId); if(!job)return;
    const existing=applications.find(a=>a.job_id===jobId);
    await api("/api/applications",{method:"POST",body:JSON.stringify({id:existing?.id,job_id:jobId,status:"saved",draft_text:existing?.draft_text||"",missing_fields:existing?JSON.parse(existing.missing_fields_json||"[]"):[],notes:existing?.notes||""})});
    await loadApps(); alert("Job saved to your application tracker.");
  } catch(e) { alert(e.message); }
}
async function createDraft(jobId) {
  try {
    const result = await api("/api/draft", { method: "POST", body: JSON.stringify({ job_id: jobId }) });
    let obj; try { obj = JSON.parse(result.draft); } catch { obj = { cover_letter: result.draft, missing_information: ["Review all statements before using."] }; }
    const job = jobs.find(j => j.id === jobId);
    const saved = await api("/api/applications", { method: "POST", body: JSON.stringify({ job_id: jobId, status: "draft", draft_text: obj.cover_letter, missing_fields: obj.missing_information || [], notes: JSON.stringify(obj.evidence_notes || []) }) });
    await loadApps(); showDraft(job, obj, saved.id);
  } catch (e) { alert(e.message); }
}
function showDraft(job, obj, id) {
  const p = profile || {};
  const profileText = ["Name: "+(p.full_name||""),"Email: "+(p.email||""),"Phone: "+(p.phone||""),"Location: "+(p.location||""),"Experience: "+(p.years_experience||""),"Notice period: "+(p.notice_period||""),"Expected CTC: "+(p.expected_ctc||""),"Skills: "+((p.skills||[]).join(", "))].join("\n");
  $("draftContent").innerHTML = "<p><b>"+esc(job?.title||"Application")+"</b> · "+esc(job?.company||"")+"</p><p class='hint'>The application opens on the employer's website. Copy or download your prepared information, then complete and submit the employer's form yourself.</p><h3>Tailored cover letter</h3><div class='drafttext' id='coverLetterText'>"+esc(obj.cover_letter||"")+"</div><div class='actions'><button type='button' id='copyCover'>Copy cover letter</button></div><h3>Your saved candidate details</h3><pre class='drafttext'>"+esc(profileText)+"</pre><div class='actions'><button type='button' id='copyProfile'>Copy candidate details</button><button type='button' id='getResume'>Download resume</button></div><h3>Check before submitting</h3><ul>"+(obj.missing_information||[]).map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul><p class='hint'>Verify every answer and India eligibility. Nothing is submitted by this app.</p><div class='actions'><button type='button' id='openEmployer'>Open job application ↗</button><button type='button' id='markApplied'>I submitted this application</button></div>";
  $("copyCover").onclick=()=>copyText(obj.cover_letter||"");
  $("copyProfile").onclick=()=>copyText(profileText);
  $("getResume").onclick=()=>downloadResume().catch(e=>alert(e.message));
  $("openEmployer").onclick=()=>{if(job?.url)window.open(job.url,"_blank","noopener");else alert("Original job URL unavailable.");};
  $("markApplied").onclick=async()=>{if(!id)return alert("Save the application first.");await updateApplicationStatus(id,"applied");$("draftDialog").close();alert("Marked as applied. This is your manual status record, not employer confirmation.");};
  $("draftContent").innerHTML += "<h3>Application checklist</h3><label><input type='checkbox'> Resume attached and current</label><label><input type='checkbox'> Cover letter reviewed and tailored</label><label><input type='checkbox'> Location and India work eligibility confirmed</label><label><input type='checkbox'> Salary and notice-period answers checked</label><label><input type='checkbox'> Employer questions and required attachments completed</label><label><input type='checkbox'> Application submitted on employer website</label>";
  $("draftDialog").showModal();
}
async function copyText(value) { try { await navigator.clipboard.writeText(value); alert("Copied to clipboard."); } catch { alert("Clipboard blocked. Select and copy the text manually."); } }
async function updateApplicationStatus(id,status) {
  const a=applications.find(x=>x.id===id); if(!a)return;
  await api("/api/applications",{method:"POST",body:JSON.stringify({id,job_id:a.job_id,status,draft_text:a.draft_text||"",missing_fields:JSON.parse(a.missing_fields_json||"[]"),notes:a.notes||""})});
  await loadApps();
}

async function reviewDraft(id) {
  const a = applications.find(x => x.id === id); if (!a) return;
  const job = jobs.find(x => x.id === a.job_id) || { title: a.title, company: a.company, url: a.url };
  let missing = []; try { missing = JSON.parse(a.missing_fields_json || "[]"); } catch {}
  showDraft(job, { cover_letter: a.draft_text, missing_information: missing }, id);
}

const JOB_BOARDS = [
  ["LinkedIn","linkedin.com/jobs"],
  ["Naukri","naukri.com"],
  ["Indeed","in.indeed.com/jobs"],
  ["Wellfound","wellfound.com/jobs"],
  ["Hirist","hirist.com"],
  ["Instahyre","instahyre.com"],
  ["Cutshort","cutshort.io/jobs"],
  ["Foundit","foundit.in"],
  ["Shine","shine.com"],
  ["Google Jobs","google.com/search?ibp=htl;jobs"],
  ["Glassdoor","glassdoor.co.in/Job"],
  ["AmbitionBox","ambitionbox.com"],
  ["Michael Page","michaelpage.co.in"],
  ["FlexJobs","flexjobs.com"],
  ["Collaborator","collaborator.pro"],
  ["RemoteJobs.io","remotejobs.io"],
  ["Greenhouse boards","boards.greenhouse.io"],
  ["Lever boards","jobs.lever.co"],
  ["Ashby boards","jobs.ashbyhq.com"]
];
function renderBoardLinks() {
  const q = $("boardQuery").value.trim();
  $("boardLinks").innerHTML = JOB_BOARDS.map(([name,base]) => {
    const url = "https://www.google.com/search?q=" + encodeURIComponent("site:" + base + " " + q);
    return '<a class="board-link" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(name) + ' ↗</a>';
  }).join("");
}
$("boardQuery").addEventListener("input",renderBoardLinks);
$("openBoardSearches").onclick=()=>{
  renderBoardLinks();
  const urls=JOB_BOARDS.map(([name,base])=>"https://www.google.com/search?q="+encodeURIComponent("site:"+base+" "+$("boardQuery").value.trim()));
  let opened=0;
  for(const url of urls){const win=window.open(url,"_blank","noopener");if(win)opened++;}
  if(opened<urls.length) alert("Your browser blocked some tabs. Allow pop-ups for this app, or open the individual board links below.");
};
renderBoardLinks();

$("search").addEventListener("input", renderJobs);
$("shortlistBtn").onclick=()=>{shortlistOnly=!shortlistOnly;$("shortlistBtn").textContent=shortlistOnly?"Show all matching jobs":"Show shortlist ≥75";renderJobs();};
$("refreshBtn").onclick = sync;
$("saveProfile").onclick = saveProfile;
$("resumeFile").onchange = async e => { try { await uploadResume(e.target.files[0]); } catch (err) { $("profileMsg").textContent = err.message; alert(err.message); } };
$("downloadResume").onclick = () => downloadResume().catch(e => alert(e.message));
$("deleteResume").onclick = async () => {
  if (!confirm("Delete the stored original resume? Your extracted profile text will remain until you clear it.")) return;
  try { await api("/api/resume", { method: "DELETE" }); resumeMeta = null; await loadResumeMeta(); $("profileMsg").textContent = "Stored resume deleted."; }
  catch (e) { alert(e.message); }
};
document.querySelectorAll(".tab").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab,.panel").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); $(b.dataset.tab).classList.add("active");
});
$("settingsBtn").onclick = () => { $("apiBase").value = localStorage.getItem("jh_api") || ""; $("apiKey").value = localStorage.getItem("jh_key") || ""; $("settings").showModal(); };
$("saveSettings").onclick = () => { localStorage.setItem("jh_api", $("apiBase").value.trim()); localStorage.setItem("jh_key", $("apiKey").value); location.reload(); };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (API_BASE) Promise.all([loadProfile(), loadJobs(), loadApps()]).catch(e => console.log(e));
