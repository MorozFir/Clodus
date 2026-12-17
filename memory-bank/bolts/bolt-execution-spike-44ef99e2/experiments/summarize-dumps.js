const fs=require("fs"),p=require("path");const dir=process.argv[2];let base=null;
for(const f of fs.readdirSync(dir).sort()){const d=JSON.parse(fs.readFileSync(p.join(dir,f),"utf8"));const s=d.stdin||{};
const ti=s.tool_input||{};const short={};for(const k of ["command","subagent_type","model","effort","description","run_in_background","isolation"]) if(ti[k]!==undefined) short[k]=String(ti[k]).slice(0,60);
console.log(f.split("-").slice(0,2).join("-"), JSON.stringify({tool:s.tool_name,agent_id:s.agent_id,agent_type:s.agent_type,session:s.session_id&&s.session_id.slice(0,8),cwd:s.cwd,tp:s.transcript_path&&s.transcript_path.replace(/.*projects\//,""),atp:s.agent_transcript_path&&s.agent_transcript_path.replace(/.*projects\//,""),pm:s.permission_mode,keys:Object.keys(s).join(","),ti:short,ppid:d.ppid}));
if(!base){base=d.env}else{const diff=[];for(const k of new Set([...Object.keys(base),...Object.keys(d.env)])) if(base[k]!==d.env[k]) diff.push(k+"="+d.env[k]);if(diff.length)console.log("   envdiff:",diff.join(" "))}}
console.log("ENV of first dump:",JSON.stringify(base));
