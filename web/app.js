const API_BASE = (localStorage.getItem("jh_api") || "").replace(/\/$/, "");
const API_KEY = localStorage.getItem("jh_key") || "";
let jobs = [], profile = {}, applications = [], resumeMeta = null, shortlistOnly = false, currentPage = 1;
const JOBS_PER_PAGE = 20;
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
function experienceBand(job) {
  const t = norm([job.title, job.description].join(" "));
  const values = [];
  let m;
  const rangeRe = /(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*(?:years?|yrs?)/gi;
  while ((m = rangeRe.exec(t))) values.push({min:Number(m[1]),max:Number(m[2]),range:true});
  const plusRe = /(\d{1,2})\s*(?:\+|plus)\s*(?:years?|yrs?)/gi;
  while ((m = plusRe.exec(t))) values.push({min:Number(m[1]),max:99,range:false});
  const minRe = /(?:minimum|min\.?|at least)\s*(\d{1,2})\s*(?:years?|yrs?)/gi;
  while ((m = minRe.exec(t))) values.push({min:Number(m[1]),max:99,range:false});
  const reqRe = /(?:requires?|requiring|experience)\s*(?:of\s*)?(\d{1,2})\s*(?:years?|yrs?)/gi;
  while ((m = reqRe.exec(t))) values.push({min:Number(m[1]),max:Number(m[1]),range:true});
  if (!values.length) return "unknown";
  values.sort((a,b)=>b.min-a.min);
  const v=values[0];
  if (v.min >= 8) return "8plus";
  if (v.min >= 6) return "6to8";
  if (v.max <= 2) return "0to2";
  if (v.min >= 3 && v.min <= 5 && (v.range ? v.max <= 5 : true)) return "3to5";
  if (v.min <= 5 && v.max <= 5) return "3to5";
  return "unknown";
}
function renderJobs() {
  const q = norm($("search").value);
  const expFilter = $("experienceFilter")?.value || "3to5";
  const found = jobs.filter(eligible).map(j => ({ ...j, match: match(j), experience_band: experienceBand(j) }))
    .filter(j => expFilter === "all" || j.experience_band === expFilter)
    .filter(j => !shortlistOnly || (j.match.score >= 75 && j.match.age <= 17))
    .filter(j => !q || norm([j.title,j.company,j.location].join(" ")).includes(q))
    .sort((a,b) => b.match.score - a.match.score);
  const totalPages = Math.max(1, Math.ceil(found.length / JOBS_PER_PAGE));
  currentPage = Math.min(currentPage, totalPages);
  const pageJobs = found.slice((currentPage - 1) * JOBS_PER_PAGE, currentPage * JOBS_PER_PAGE);
  renderScanJobLinks();
  $("jobCount").textContent = found.length;
  $("shortCount").textContent = found.filter(j => j.match.score >= 75 && j.match.age <= 17).length;
  $("jobList").innerHTML = found.length ? pageJobs.map(j =>
    '<article class="job"><div class="jobtop"><div><h3>' + esc(j.title) + '</h3><div>' + esc(j.company) + ' · ' + esc(j.location || "Location not specified") + '</div><div class="meta">' + esc(j.source) + ' · ' + (j.posted_at ? "Posted " + new Date(j.posted_at).toLocaleDateString() : "Posting date unconfirmed") + '</div></div><div class="score">' + j.match.score + '/100</div></div><div class="tags"><span class="tag">' + esc(j.remote_type || "Work mode unknown") + '</span><span class="tag">' + esc(j.salary_text || "Salary undisclosed") + '</span><span class="tag">' + (j.match.age <= 17 ? "Recent" : "Date unconfirmed/older") + '</span></div><p class="meta">' + esc(j.match.evidence.join(" • ") || "Limited match evidence") + '</p><div class="actions"><a href="' + esc(j.url) + '" target="_blank" rel="noopener">View original posting ↗</a><button data-savejob="' + esc(j.id) + '" class="ghost">Save job</button><button data-draft="' + esc(j.id) + '">Prepare to Apply</button></div><p class="meta warning">India eligibility: ' + esc(j.country_eligibility || "Unconfirmed") + ' · Verify on employer site.</p></article>'
  ).join("") : '<div class="empty">No qualifying jobs found in the scanned sources. Switch to all matching jobs to inspect undated or lower-scoring results.</div>';
  const pager = $("pagination");
  if (pager) pager.innerHTML = found.length > JOBS_PER_PAGE
    ? '<button type="button" class="ghost" id="prevPage" '+(currentPage===1?'disabled':'')+'>Previous</button><span>Page '+currentPage+' of '+totalPages+' · '+found.length+' jobs</span><button type="button" class="ghost" id="nextPage" '+(currentPage===totalPages?'disabled':'')+'>Next</button>'
    : (found.length ? '<span>'+found.length+' jobs</span>' : '');
  if ($("prevPage")) $("prevPage").onclick = () => { currentPage--; renderJobs(); };
  if ($("nextPage")) $("nextPage").onclick = () => { currentPage++; renderJobs(); };
  document.querySelectorAll("[data-draft]").forEach(b => b.addEventListener("click", () => createDraft(b.dataset.draft)));
  document.querySelectorAll("[data-savejob]").forEach(b => b.addEventListener("click", () => saveJob(b.dataset.savejob)));
}
function renderScanJobLinks() {
  const host = $("sourceJobs");
  if (!host) return;
  const expFilter = $("experienceFilter")?.value || "3to5";
  const rows = jobs.map(j => ({...j, match:match(j), experience_band:experienceBand(j)}))
    .filter(eligible)
    .filter(j => expFilter === "all" || j.experience_band === expFilter)
    .sort((a,b)=>b.match.score-a.match.score || a.match.age-b.match.age)
    .slice(0,40);
  host.innerHTML = rows.length ? '<p class="hint">Individual matching postings — select a title to open the original listing. Scores are calculated against your saved profile/resume skills.</p>' +
    rows.map(j=>'<div class="scan-job"><a href="'+esc(j.url)+'" target="_blank" rel="noopener">'+esc(j.title)+' · '+esc(j.company)+'</a><span class="score">'+j.match.score+'/100</span><small>'+esc(j.source)+' · '+esc(j.location||"Location unconfirmed")+' · '+(j.posted_at?'Posted '+new Date(j.posted_at).toLocaleDateString():'Date unconfirmed')+'</small></div>').join('') :
    '<p class="hint">No individual listings currently meet the role and India/Bengaluru location rules. The source counts above show listings received, not necessarily qualifying matches.</p>';
}
async function loadJobs() { const x = await api("/api/jobs?limit=300"); jobs = x.jobs || []; renderJobs(); }
async function sync() {
  $("refreshBtn").disabled = true; $("refreshBtn").textContent = "Searching…";
  try { const x = await api("/api/sync", { method: "POST", body: "{}" }); await loadJobs(); const ok = (x.sources || []).filter(s => s.ok).length; const bad = (x.sources || []).filter(s => !s.ok).length; const report=(x.sources||[]).map(s=>(s.ok?"✓ ":"✕ ")+s.source+(s.ok?" ("+(s.count||0)+")":": "+(s.error||"unavailable"))).join("\n");
    if($("sourceStatus")) $("sourceStatus").textContent=report;
    alert("Discovery finished: "+x.discovered+" listings received. "+ok+" source endpoints responded; "+bad+" unavailable. See the source report on the Discover screen."); }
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
  resumeMeta = profile.resume_filename ? { filename: profile.resume_filename } : null;
  $("resumeStored").textContent = resumeMeta
    ? "Resume text saved in your profile. Original file stays on your device; select it again when applying."
    : "No resume selected yet. Choose a file from your device to extract its text.";
}
async function downloadResume() {
  $("resumeFile").click();
}
async function uploadResume(file) {
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) throw new Error("Please choose a resume smaller than 8 MB.");
  const allowed = [".pdf",".txt",".docx"];
  if (!allowed.some(ext => file.name.toLowerCase().endsWith(ext))) throw new Error("Supported formats: PDF, DOCX and TXT.");
  let text = "";
  if (file.name.toLowerCase().endsWith(".pdf")) {
    if (!window.pdfjsLib) throw new Error("PDF reader did not load. Try a TXT or DOCX resume.");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    for (let i=1;i<=pdf.numPages;i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(x=>x.str).join(" ") + "\\n";
    }
  } else if (file.name.toLowerCase().endsWith(".docx")) {
    if (!window.mammoth) throw new Error("DOCX reader did not load. Try PDF or TXT.");
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else text = await file.text();
  $("resumeText").value = text;
  resumeMeta = { filename: file.name };
  await saveProfile();
  $("profileMsg").textContent = "Resume text extracted and saved to your profile. The original file remains on your device and was not uploaded.";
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
  $("draftContent").innerHTML = "<p><b>"+esc(job?.title||"Application")+"</b> · "+esc(job?.company||"")+"</p><p class='hint'>The application opens on the employer's website. Copy or download your prepared information, then complete and submit the employer's form yourself.</p><h3>Tailored cover letter</h3><div class='drafttext' id='coverLetterText'>"+esc(obj.cover_letter||"")+"</div><div class='actions'><button type='button' id='copyCover'>Copy cover letter</button></div><h3>Your saved candidate details</h3><pre class='drafttext'>"+esc(profileText)+"</pre><div class='actions'><button type='button' id='copyProfile'>Copy candidate details</button><button type='button' id='getResume'>Select resume on device</button></div><h3>Check before submitting</h3><ul>"+(obj.missing_information||[]).map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul><p class='hint'>Verify every answer and India eligibility. Nothing is submitted by this app.</p><div class='actions'><button type='button' id='openEmployer'>Open job application ↗</button><button type='button' id='markApplied'>I submitted this application</button></div>";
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

$("search").addEventListener("input", () => { currentPage = 1; renderJobs(); });
if ($("experienceFilter")) $("experienceFilter").addEventListener("change", () => { currentPage = 1; renderJobs(); });
$("shortlistBtn").textContent="Show shortlist ≥75"; $("shortlistBtn").onclick=()=>{currentPage=1;shortlistOnly=!shortlistOnly;$("shortlistBtn").textContent=shortlistOnly?"Show all matching jobs":"Show shortlist ≥75";renderJobs();};
$("refreshBtn").onclick = sync;
$("saveProfile").onclick = saveProfile;
$("resumeFile").onchange = async e => { try { await uploadResume(e.target.files[0]); } catch (err) { $("profileMsg").textContent = err.message; alert(err.message); } };
if ($("downloadResume")) $("downloadResume").onclick = () => downloadResume();
document.querySelectorAll(".tab").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab,.panel").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); $(b.dataset.tab).classList.add("active");
});
// Connection settings stay visible on the main screen.
$("apiBase").value = localStorage.getItem("jh_api") || "";
$("apiKey").value = localStorage.getItem("jh_key") || "";
$("saveSettings").onclick = () => {
  const url = $("apiBase").value.trim().replace(/\/$/, "");
  if (url && !/^https:\/\//i.test(url)) { $("settingsMsg").textContent = "Enter a valid HTTPS Worker URL."; return; }
  localStorage.setItem("jh_api", url);
  localStorage.setItem("jh_key", $("apiKey").value);
  $("settingsMsg").textContent = "Settings saved. Reloading…";
  setTimeout(() => location.reload(), 300);
};
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
if (API_BASE) Promise.all([loadProfile(), loadJobs(), loadApps()]).catch(e => console.log(e));
