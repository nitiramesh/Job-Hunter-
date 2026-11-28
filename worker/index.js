const SOURCES = [
  { name: "Arbeitnow", url: "https://www.arbeitnow.com/api/job-board-api" },
  { name: "Remotive", url: "https://remotive.com/api/remote-jobs?limit=30" },
  { name: "Jobicy", url: "https://jobicy.com/api/v2/remote-jobs?count=30" }
];
const now = () => new Date().toISOString();
const id = s => [...new TextEncoder().encode(s)].reduce((a,b)=>((a*33)^b)>>>0,5381).toString(16);
const norm = s => String(s || "").toLowerCase();
const cors = { "Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"Content-Type, X-App-Key", "Access-Control-Allow-Methods":"GET,POST,OPTIONS" };
function json(data, status=200) { return new Response(JSON.stringify(data), {status, headers:{...cors,"Content-Type":"application/json"}}); }
function cleanUrl(u) { try { const x=new URL(u); ["utm_source","utm_medium","utm_campaign","ref","source"].forEach(k=>x.searchParams.delete(k)); x.hash=""; return x.toString(); } catch { return u || ""; } }
function freshness(date) { if(date===null || date===undefined || date==="") return null; let v=date; if(typeof v==="string" && /^\\d{10,13}$/.test(v)) v=Number(v); if(typeof v==="number") v=v<100000000000? v*1000 : v; if(typeof v==="string"){const rel=v.match(/(\\d+)\\s+(hour|day|week)s?\\s+ago/i);if(rel){const n=Number(rel[1]),unit=rel[2].toLowerCase();return new Date(Date.now()-n*(unit==="hour"?3600000:unit==="day"?86400000:604800000)).toISOString();}if(/^today$/i.test(v))return new Date().toISOString();if(/^yesterday$/i.test(v))return new Date(Date.now()-86400000).toISOString();} const d=new Date(v); return Number.isNaN(+d)?null:d.toISOString(); }
function parseSalary(s) {
  const t=String(s||""); const m=t.match(/(\d[\d,.]*)\s*(?:-|to)\s*(\d[\d,.]*)\s*(k|lpa|lakhs?|usd|eur)?/i);
  if(!m) return {min:null,max:null,currency:null};
  const unit=norm(m[3]); let a=Number(m[1].replace(/,/g,"")),b=Number(m[2].replace(/,/g,""));
  if(unit==="k"){a*=1000;b*=1000;}
  return {min:a,max:b,currency:unit.includes("usd")?"USD":unit.includes("eur")?"EUR":"INR"};
}
function normalize(item, source) {
  const title=item.title || item.position || item.job_title || "";
  const company=item.company_name || item.company || item.companyName || "Unknown company";
  const location=item.location || item.candidate_required_location || item.jobGeo || "";
  const url=cleanUrl(item.url || item.job_url || item.jobUrl || "");
  if(!title || !url) return null;
  const posted=freshness(item.created_at || item.publication_date || item.pubDate || item.date);
  const salary=item.salary || item.salary_range || "";
  const p=parseSalary(salary);
  const description=String(item.description || item.jobDescription || item.description_text || "").replace(/<[^>]*>/g," ").slice(0,3500);
  const remote= /remote/i.test(String(item.remote || item.job_type || item.location || item.jobGeo || "")) ? "remote" : "unknown";
  return {id:id(url),title,company,location,description,url,source,posted_at:posted,discovered_at:now(),employment_type:item.job_type || item.jobType || "",remote_type:remote,salary_text:String(salary),salary_min:p.min,salary_max:p.max,currency:p.currency,country_eligibility:"unknown",raw_json:JSON.stringify(item).slice(0,500)};
}
const DEFAULT_GREENHOUSE = ["stripe","cloudflare","datadog","figma","notion","gitlab","mongodb","plaid","coinbase","twilio","hubspot","brex","ramp","duolingo","asana","webflow","linear","postman"];
const DEFAULT_LEVER = ["netflix","canva","retool","samsara","vanta","intercom","deel","gusto","affirm","reddit","flexport","checkr","rippling"];
const DEFAULT_ASHBY = ["postman","ramp","deel","incident.io","linear","retool","webflow","notion","vercel","supabase","perplexity"];
const splitBoards = (value, fallback) => String(value || fallback.join(",")).split(",").map(x=>x.trim()).filter(Boolean).slice(0,100);
function greenhouseJob(x, board) {
  return normalize({title:x.title,company:board,location:x.location?.name,description:x.content,url:x.absolute_url,remote:x.location?.name}, "Greenhouse");
}
function leverJob(x, board) {
  return normalize({title:x.text,company:board,location:x.categories?.location,description:x.descriptionPlain || x.description,url:x.hostedUrl,created_at:x.createdAt,remote:x.workplaceType}, "Lever");
}
function ashbyJob(x, board) {
  return normalize({title:x.title,company:board,location:x.location,description:x.descriptionPlain || x.descriptionHtml,url:x.jobUrl,created_at:x.publishedAt,remote:x.isRemote ? "remote" : x.location}, "Ashby");
}
async function fetchJson(url) {
  const r=await fetch(url,{headers:{"User-Agent":"AIJobHunter/1.0 (+public-career-feed-discovery)","Accept":"application/json"}});
  if(!r.ok) throw new Error("HTTP "+r.status);
  return r.json();
}

const SEARCH_BOARD_GROUPS = [
  ["LinkedIn","linkedin.com"],["Naukri","naukri.com"],["Indeed","in.indeed.com"],["Wellfound","wellfound.com"],
  ["Hirist","hirist.com"],["Instahyre","instahyre.com"],["Cutshort","cutshort.io"],["Foundit","foundit.in"],
  ["Shine","shine.com"],["Glassdoor","glassdoor.co.in"],["AmbitionBox","ambitionbox.com"],["Michael Page","michaelpage.co.in"],
  ["FlexJobs","flexjobs.com"],["Collaborator","collaborator.pro"],["RemoteJobs.io","remotejobs.io"]
];
async function discoverSearchEngine(env) {
  if (!env.SERPAPI_KEY) return {jobs:[],stats:[{source:"Job-board search (SerpAPI)",ok:false,configured:false,error:"Add SERPAPI_KEY to enable internal searches across the listed boards and Google Jobs."}]};
  const groups=[SEARCH_BOARD_GROUPS.slice(0,4),SEARCH_BOARD_GROUPS.slice(4,8),SEARCH_BOARD_GROUPS.slice(8,12),SEARCH_BOARD_GROUPS.slice(12,15)];
  const jobs=[],stats=[];
  const query=env.JOB_SEARCH_QUERY || '(".NET" OR Angular OR "full stack" OR "software engineer" OR "application developer") ("3+ years" OR "3 years" OR "4+ years" OR "4 years" OR "5+ years" OR "5 years") Bengaluru India remote -"6+ years" -"7+ years" -"8+ years" -"6 years" -"7 years" -"8 years"';
  const requests=groups.map(async(group,i)=>{
    const sites=group.map(x=>"site:"+x[1]).join(" OR ");
    const endpoint=new URL("https://serpapi.com/search.json");
    endpoint.searchParams.set("engine","google");
    endpoint.searchParams.set("q",query+" {"+sites+"}");
    endpoint.searchParams.set("api_key",env.SERPAPI_KEY);
    endpoint.searchParams.set("num","6");
    try {
      const body=await fetchJson(endpoint.toString());
      const rows=(body.organic_results||[]).map(x=>{
        const host=(()=>{try{return new URL(x.link).hostname.replace(/^www\\./,"")}catch{return ""}})();
        const board=group.find(b=>host===b[1]||host.endsWith("."+b[1]))?.[0] || "Job-board search";
        const title=String(x.title||"");
        const snippet=String(x.snippet||"");
        const m=title.match(/^(.+?)\\s+(?:at|@|–|-)\\s+(.+)$/);
        const inferredLocation=/bengaluru|bangalore/i.test(snippet)?"Bengaluru, India (search snippet; verify)":/\\bindia\\b/i.test(snippet)?"India (search snippet; verify)":/remote/i.test(snippet)?"Remote (India eligibility unconfirmed)":"";
        return normalize({title:m?m[1]:title,company:m?m[2]:board,location:inferredLocation,description:snippet,url:x.link,created_at:x.date}, "Search / "+board);
      }).filter(Boolean);
      jobs.push(...rows);stats.push({source:"Search / "+group.map(x=>x[0]).join(", "),ok:true,count:rows.length});
    } catch(e) { stats.push({source:"Search / "+group.map(x=>x[0]).join(", "),ok:false,error:String(e).slice(0,160)}); }
  });
  requests.push((async()=>{
    const endpoint=new URL("https://serpapi.com/search.json");
    endpoint.searchParams.set("engine","google_jobs");
    endpoint.searchParams.set("q",query+" India remote");
    endpoint.searchParams.set("api_key",env.SERPAPI_KEY);
    try {
      const body=await fetchJson(endpoint.toString());
      const rows=(body.jobs_results||[]).map(x=>normalize({
        title:x.title,company:x.company_name,location:x.location,description:x.description,
        url:x.apply_options?.[0]?.link || x.related_links?.[0]?.link || "",
        created_at:x.detected_extensions?.posted_at,
        remote:x.detected_extensions?.work_from_home?"remote":""
      },"Google Jobs"));
      jobs.push(...rows.filter(Boolean));stats.push({source:"Google Jobs",ok:true,count:rows.length});
    } catch(e) { stats.push({source:"Google Jobs",ok:false,error:String(e).slice(0,160)}); }
  })());
  await Promise.all(requests);
  return {jobs,stats};
}

async function discover(env) {
  // Persist each source as soon as it finishes. Never retain the full multi-board
  // result set in Worker memory while other providers are still being fetched.
  const stats = [], seen = new Set();
  let discovered = 0, saved = 0;
  const persist = async (rows) => {
    const fresh = [];
    for (const job of rows || []) {
      if (job?.url && !seen.has(job.url)) {
        seen.add(job.url);
        fresh.push(job);
      }
    }
    discovered += fresh.length;
    if (fresh.length) saved += await saveJobs(env, fresh);
  };
  const collect = async (name, fn) => {
    try {
      const rows = await fn();
      await persist(rows);
      stats.push({source:name,ok:true,count:(rows||[]).length});
    } catch(e) {
      stats.push({source:name,ok:false,error:String(e).slice(0,160)});
    }
  };

  // Search-engine discovery returns a deliberately small, bounded result set.
  const searchResults = await discoverSearchEngine(env);
  await persist(searchResults.jobs);
  stats.push(...searchResults.stats);

  // Fetch public feeds one at a time; their responses can be comparatively large.
  for (const source of SOURCES) {
    await collect(source.name, async () => {
      const body = await fetchJson(source.url);
      const arr = Array.isArray(body) ? body : (body.jobs || body.data || body.jobListings || []);
      return arr.slice(0,30).map(item => normalize(item, source.name));
    });
  }

  // Keep only two ATS responses in flight and persist each board before continuing.
  const tasks = [
    ...splitBoards(env.GREENHOUSE_BOARDS,DEFAULT_GREENHOUSE).map(board=>["Greenhouse/"+board,async()=>{
      const body=await fetchJson("https://boards-api.greenhouse.io/v1/boards/"+encodeURIComponent(board)+"/jobs");
      return (body.jobs||[]).slice(0,8).map(x=>greenhouseJob(x,board));
    }]),
    ...splitBoards(env.LEVER_SITES,DEFAULT_LEVER).map(board=>["Lever/"+board,async()=>{
      const body=await fetchJson("https://api.lever.co/v0/postings/"+encodeURIComponent(board)+"?mode=json");
      return (Array.isArray(body)?body:[]).slice(0,8).map(x=>leverJob(x,board));
    }]),
    ...splitBoards(env.ASHBY_BOARDS,DEFAULT_ASHBY).map(board=>["Ashby/"+board,async()=>{
      const body=await fetchJson("https://api.ashbyhq.com/posting-api/job-board/"+encodeURIComponent(board));
      return (body.jobs||[]).slice(0,8).map(x=>ashbyJob(x,board));
    }])
  ];
  let nextTask = 0;
  const runners = Array.from({length:2}, async()=>{
    while(nextTask < tasks.length) {
      const task = tasks[nextTask++];
      await collect(task[0],task[1]);
    }
  });
  await Promise.all(runners);
  return {discovered,saved,sources:stats};
}
async function saveJobs(env, jobs) {
  let saved=0;
  for(const j of jobs) {
    await env.DB.prepare(`INSERT INTO jobs(id,title,company,location,description,url,source,posted_at,discovered_at,employment_type,remote_type,salary_text,salary_min,salary_max,currency,country_eligibility,raw_json)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(url) DO UPDATE SET title=excluded.title,company=excluded.company,location=excluded.location,description=excluded.description,posted_at=COALESCE(excluded.posted_at,jobs.posted_at),salary_text=excluded.salary_text,raw_json=excluded.raw_json`)
      .bind(j.id,j.title,j.company,j.location,j.description,j.url,j.source,j.posted_at,j.discovered_at,j.employment_type,j.remote_type,j.salary_text,j.salary_min,j.salary_max,j.currency,j.country_eligibility,j.raw_json).run();
    saved++;
  }
  return saved;
}
async function ai(env, prompt) {
  if(!env.GEMINI_API_KEY) return null;
  const r=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key="+env.GEMINI_API_KEY,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.2}})});
  if(!r.ok) throw new Error("AI provider error "+r.status);
  const x=await r.json(); return x.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("") || "";
}
async function handle(req, env) {
  if(req.method==="OPTIONS") return new Response(null,{headers:cors});
  const url=new URL(req.url), path=url.pathname;
  if(path==="/api/health") return json({ok:true,service:"AI Job Hunter API",time:now()});
  if(!env.APP_ACCESS_KEY || req.headers.get("X-App-Key")!==env.APP_ACCESS_KEY) return json({error:"Unauthorized. Set your Worker access key in app settings."},401);
  if(path==="/api/jobs" && req.method==="GET") {
    const q=norm(url.searchParams.get("q")), limit=Math.min(300,Math.max(1,Number(url.searchParams.get("limit")||150)));
    const rows=await env.DB.prepare("SELECT * FROM jobs WHERE status='active' ORDER BY COALESCE(posted_at,discovered_at) DESC LIMIT ?").bind(limit).all();
    return json({jobs:(rows.results||[]).filter(j=>!q || norm([j.title,j.company,j.location,j.description].join(" ")).includes(q))});
  }
  if(path==="/api/profile" && req.method==="GET") {
    const p=await env.DB.prepare("SELECT * FROM profile WHERE id=1").first(); return json({profile:p||null});
  }
  if(path==="/api/profile" && req.method==="POST") {
    const p=await req.json(); const stamp=now();
    await env.DB.prepare(`INSERT INTO profile(id,full_name,email,phone,location,years_experience,notice_period,expected_ctc,skills_json,resume_text,resume_filename,updated_at)
      VALUES(1,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET full_name=excluded.full_name,email=excluded.email,phone=excluded.phone,location=excluded.location,years_experience=excluded.years_experience,notice_period=excluded.notice_period,expected_ctc=excluded.expected_ctc,skills_json=excluded.skills_json,resume_text=excluded.resume_text,resume_filename=excluded.resume_filename,updated_at=excluded.updated_at`)
      .bind(p.full_name||"",p.email||"",p.phone||"",p.location||"Bengaluru, India",p.years_experience||"",p.notice_period||"",p.expected_ctc||"12-15 LPA",JSON.stringify(p.skills||[]),p.resume_text||"",p.resume_filename||"",stamp).run();
    return json({ok:true,updated_at:stamp});
  }
  if(path==="/api/sync" && req.method==="POST") {
    const result=await discover(env); return json({ok:true,discovered:result.discovered,saved:result.saved,sources:result.sources,at:now()});
  }
  if(path==="/api/applications" && req.method==="GET") {
    const rows=await env.DB.prepare("SELECT a.*,j.title,j.company,j.url FROM applications a JOIN jobs j ON j.id=a.job_id ORDER BY a.updated_at DESC").all();
    return json({applications:rows.results||[]});
  }
  if(path==="/api/applications" && req.method==="POST") {
    const a=await req.json(); const stamp=now(); const aid=a.id||crypto.randomUUID();
    const exists=await env.DB.prepare("SELECT id FROM jobs WHERE id=?").bind(a.job_id).first(); if(!exists) return json({error:"Job not found"},404);
    await env.DB.prepare("INSERT INTO applications(id,job_id,status,draft_text,missing_fields_json,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,draft_text=excluded.draft_text,missing_fields_json=excluded.missing_fields_json,notes=excluded.notes,updated_at=excluded.updated_at")
      .bind(aid,a.job_id,a.status||"draft",a.draft_text||"",JSON.stringify(a.missing_fields||[]),a.notes||"",stamp,stamp).run();
    return json({ok:true,id:aid});
  }
  if(path==="/api/draft" && req.method==="POST") {
    const {job_id}=await req.json(); const [p,j]=await Promise.all([env.DB.prepare("SELECT * FROM profile WHERE id=1").first(),env.DB.prepare("SELECT * FROM jobs WHERE id=?").bind(job_id).first()]);
    if(!p?.resume_text) return json({error:"Upload and save your resume first."},400);
    if(!j) return json({error:"Job not found"},404);
    const prompt=`Create an application cover-letter draft based ONLY on the resume and job description below. Never invent skills, employers, dates, metrics, achievements, salary, notice period, or eligibility. If information is absent, list it under Missing information. Return JSON with keys cover_letter (string), missing_information (array of strings), evidence_notes (array of strings).\nRESUME:\n${p.resume_text.slice(0,14000)}\nJOB:\n${j.title} at ${j.company}\n${j.description.slice(0,12000)}`;
    let draft=await ai(env,prompt);
    if(!draft) draft=JSON.stringify({cover_letter:`Dear Hiring Team,\n\nI am interested in the ${j.title} role at ${j.company}. My application should be evaluated against the experience and skills documented in my attached resume. I would welcome the opportunity to discuss how my verified background aligns with the role.\n\nRegards,\n${p.full_name||"Candidate"}`,missing_information:["AI drafting is not configured; review and personalize this draft.","Confirm work authorization and India location eligibility on the employer site."],evidence_notes:["No new qualifications or achievements have been added."]});
    return json({draft});
  }
  return json({error:"Not found"},404);
}
export default {
  fetch: handle,
  async scheduled(event, env, ctx) { ctx.waitUntil((async()=>{await discover(env);})()); }
};
