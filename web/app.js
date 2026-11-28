const API_BASE = (localStorage.getItem("jh_api") || "").replace(/\/$/,"");
const API_KEY = localStorage.getItem("jh_key") || "";
let jobs=[], profile={}, applications=[];
const $=id=>document.getElementById(id);
async function api(path, opts={}) {
  if(!API_BASE) throw new Error("Set your Worker API URL in Settings first.");
  const r=await fetch(API_BASE+path,{...opts,headers:{"Content-Type":"application/json","X-App-Key":API_KEY,...opts.headers}});
  const data=await r.json(); if(!r.ok) throw new Error(data.error||"Request failed"); return data;
}
function norm(s){return String(s||"").toLowerCase()}
const skillsDefault=[".net","c#","asp.net","sql","angular","typescript","javascript","azure","api","microservices","fullstack","react","html","css","entity framework"];
function match(job){
 const text=norm([job.title,job.description].join(" ")), skills=profile.skills?.length?profile.skills:skillsDefault;
 let points=0, evidence=[];
 const hits=skills.filter(s=>s && text.includes(norm(s)));
 points+=Math.min(45,hits.length*7); if(hits.length)evidence.push("Skills: "+hits.slice(0,6).join(", "));
 const title=norm(job.title);
 if(/senior|lead|principal|staff/.test(title)){points+=12;evidence.push("Senior-level title");}
 if(/\.net|full.?stack|angular|application developer|software engineer/.test(title)){points+=15;evidence.push("Target role family");}
 const loc=norm(job.location);
 if(/bengaluru|bangalore|india/.test(loc)){points+=15;evidence.push("India/Bengaluru location stated");}
 else if(job.remote_type==="remote"){points+=5;evidence.push("Remote listed; India eligibility unconfirmed");}
 const age=job.posted_at?(Date.now()-new Date(job.posted_at).getTime())/86400000:99;
 if(age<=15)points+=13; else if(age<=17)points+=8;
 return {score:Math.min(100,points),evidence,age};
}
function eligible(job){
 const t=norm([job.title,job.location,job.description].join(" "));
 const role=/software engineer|software developer|\.net|full.?stack|angular|application developer|backend developer|frontend developer/.test(t);
 const place=/bengaluru|bangalore|india/.test(norm(job.location)) || job.remote_type==="remote";
 return role&&place;
}
function renderJobs(){
 const q=norm($("search").value);
 const found=jobs.filter(eligible).map(j=>({...j,match:match(j)})).filter(j=>!q||norm([j.title,j.company,j.location].join(" ")).includes(q)).sort((a,b)=>b.match.score-a.match.score);
 $("jobCount").textContent=found.length;$("shortCount").textContent=found.filter(j=>j.match.score>=75).length;
 $("jobList").innerHTML=found.length?found.map(j=>`<article class="job"><div class="jobtop"><div><h3>${esc(j.title)}</h3><div>${esc(j.company)} · ${esc(j.location||"Location not specified")}</div><div class="meta">${esc(j.source)} · ${j.posted_at?"Posted "+new Date(j.posted_at).toLocaleDateString():"Posting date unconfirmed"}</div></div><div class="score">${j.match.score}/100</div></div><div class="tags"><span class="tag">${esc(j.remote_type||"Work mode unknown")}</span><span class="tag">${esc(j.salary_text||"Salary undisclosed")}</span><span class="tag">${j.match.age<=17?"Recent":"Date unconfirmed/older"}</span></div><p class="meta">${esc(j.match.evidence.join(" • ")||"Limited match evidence")}</p><div class="actions"><a href="${esc(j.url)}" target="_blank" rel="noopener">View original posting ↗</a><button onclick="createDraft('${j.id}')">Prepare application</button></div><p class="meta warning">India eligibility: ${esc(j.country_eligibility||"Unconfirmed")} · Verify on employer site.</p></article>`).join(""):'<div class="empty">No matching jobs yet. Refresh sources or adjust search.</div>';
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function loadJobs(){const x=await api("/api/jobs?limit=300");jobs=x.jobs||[];renderJobs();}
async function sync(){ $("refreshBtn").disabled=true;$("refreshBtn").textContent="Searching…";try{const x=await api("/api/sync",{method:"POST",body:"{}"});await loadJobs();alert("Discovery finished: "+x.discovered+" jobs received from public sources.");}catch(e){alert(e.message)}finally{$("refreshBtn").disabled=false;$("refreshBtn").textContent="Refresh jobs";}}
async function loadProfile(){try{const x=await api("/api/profile");profile=x.profile||{};for(const k of ["full_name","email","phone","location","years_experience","notice_period","expected_ctc","resume_text"])if($(k))$(k).value=profile[k]||"";profile.skills=JSON.parse(profile.skills_json||"[]");}catch(e){$("profileMsg").textContent=e.message;}}
async function saveProfile(){const p={};for(const k of ["full_name","email","phone","location","years_experience","notice_period","expected_ctc","resume_text"])p[k]=$(k).value;p.resume_filename=$("resumeFile").files[0]?.name||profile.resume_filename||"";p.skills=profile.skills||[];try{await api("/api/profile",{method:"POST",body:JSON.stringify(p)});profile={...profile,...p};$("profileMsg").textContent="Profile saved."; }catch(e){$("profileMsg").textContent=e.message;}}
async function loadApps(){try{const x=await api("/api/applications");applications=x.applications||[];$("appCount").textContent=applications.length;$("appList").innerHTML=applications.length?applications.map(a=>`<article class="job"><h3>${esc(a.title)}</h3><p>${esc(a.company)} · Status: <b>${esc(a.status)}</b></p><p class="meta">${esc(a.missing_fields_json||"")}</p><div class="actions"><button onclick="reviewDraft('${a.id}')">Review draft</button><a href="${esc(a.url)}" target="_blank" rel="noopener">Open employer application ↗</a></div></article>`).join(""):'<div class="empty">No drafts yet.</div>';}catch(e){$("appList").textContent=e.message;}}
async function createDraft(jobId){try{const result=await api("/api/draft",{method:"POST",body:JSON.stringify({job_id:jobId})});let obj;try{obj=JSON.parse(result.draft)}catch{obj={cover_letter:result.draft,missing_information:["Review all statements before using."]}};const job=jobs.find(j=>j.id===jobId);const app={job_id:jobId,status:"draft",draft_text:obj.cover_letter,missing_fields:obj.missing_information||[],notes:JSON.stringify(obj.evidence_notes||[])};const saved=await api("/api/applications",{method:"POST",body:JSON.stringify(app)});await loadApps();showDraft(job,obj,saved.id);}catch(e){alert(e.message)}}
function showDraft(job,obj,id){\n const box=$("draftContent");\n box.innerHTML="<p><b>"+esc(job?.title||"Application")+"</b> · "+esc(job?.company||"")+"</p><p class=\"warning\">Review every sentence. Confirm missing details and India eligibility yourself.</p><div class=\"drafttext\">"+esc(obj.cover_letter||"")+"</div><h3>Missing / verify</h3><ul>"+(obj.missing_information||[]).map(x=>"<li>"+esc(x)+"</li>").join("")+"</ul><p class=\"hint\">Approval records your decision to proceed to the employer site. It does not submit an application. You must complete and submit the employer form yourself.</p><button id=\"approveOpen\">I approve this draft & open employer page</button>";\n $("approveOpen").onclick=()=>approveAndOpen(id,job?.url||"");\n $("draftDialog").showModal();\n}
window.openJob=url=>window.open(url,"_blank","noopener");\nwindow.approveAndOpen=async(id,url)=>{if(!id){alert("Save this draft first.");return;}if(!confirm("You are approving this draft for your own review and application on the employer website. Nothing will be submitted automatically. Continue?"))return;try{await api("/api/applications/"+encodeURIComponent(id)+"/approve",{method:"POST",body:JSON.stringify({confirmation:"I_APPROVE_THIS_APPLICATION"})});await loadApps();$("draftDialog").close();window.open(url,"_blank","noopener");}catch(e){alert(e.message)}};
window.reviewDraft=async id=>{const a=applications.find(x=>x.id===id);if(!a)return;const job=jobs.find(x=>x.id===a.job_id)||{title:a.title,company:a.company,url:a.url};showDraft(job,{cover_letter:a.draft_text,missing_information:JSON.parse(a.missing_fields_json||"[]")},id);};
$("search").addEventListener("input",renderJobs);$("refreshBtn").onclick=sync;$("saveProfile").onclick=saveProfile;
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));b.classList.add("active");$(b.dataset.tab).classList.add("active");});
$("settingsBtn").onclick=()=>{$("apiBase").value=localStorage.getItem("jh_api")||"";$("apiKey").value=localStorage.getItem("jh_key")||"";$("settings").showModal();};
$("saveSettings").onclick=()=>{localStorage.setItem("jh_api",$("apiBase").value.trim());localStorage.setItem("jh_key",$("apiKey").value);location.reload();};
$("resumeFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.type==="application/pdf"){if(!window.pdfjsLib)throw new Error("PDF reader could not load. Try a .txt resume.");pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";const pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer()}).promise;let out="";for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent();out+=content.items.map(x=>x.str).join(" ")+"\n";}$("resumeText").value=out;}else $("resumeText").value=await f.text();$("profileMsg").textContent="Resume text extracted locally. Save profile to store it in your Worker database."; }catch(err){alert(err.message)}};
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
if(API_BASE){Promise.all([loadProfile(),loadJobs(),loadApps()]).catch(e=>console.log(e));}
