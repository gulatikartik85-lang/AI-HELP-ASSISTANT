require('dotenv').config();
const express=require('express'),helmet=require('helmet'),rate=require('express-rate-limit'),
 const cors=require('cors');
bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),Database=require('better-sqlite3');
const {JWT_SECRET,ANTHROPIC_API_KEY,ADMIN_EMAIL,ADSENSE_ID,AI_MODEL='claude-sonnet-5-5'}=process.env;
if(!JWT_SECRET||!ANTHROPIC_API_KEY){console.error('Set JWT_SECRET and ANTHROPIC_API_KEY in .env');process.exit(1)}
const db=new Database(process.env.DB_FILE||'data.db');
db.exec(`create table if not exists users(id integer primary key,email text unique,name text,hash text,role text default 'user',banned int default 0,created text default current_timestamp);
create table if not exists history(id integer primary key,uid int,tool text,prompt text,answer text,fav int default 0,created text default current_timestamp);
create table if not exists settings(k text primary key,v text);`);
const setting=(k,d='')=>(db.prepare('select v from settings where k=?').get(k)||{v:d}).v;

// Server-side instructions per tool (clients can't override them)
const P={chat:'You are AI Help Assistant, a friendly expert helper.',homework:'Solve the homework question step by step and explain clearly.',math:'Solve the math problem step by step, show the final answer.',science:'Answer the science question simply with examples.',notes:'Create well-organised exam notes with headings and bullet points.',mcq:'Generate 10 MCQs with 4 options each and an answer key with brief explanations.',exam:'Make a focused exam preparation plan, key topics, and likely questions.',summary:'Summarise the chapter/text into key points.',quiz:'Create a 10-question quiz with answers.',email:'Write a professional email with subject line.',letter:'Write a well-formatted letter.',application:'Write a formal application.',resume:'Create a clean ATS-friendly resume from the details given.',cover:'Write a tailored cover letter.',paragraph:'Write a clear paragraph on the topic.',essay:'Write a structured essay with intro, body, conclusion.',grammar:'Correct grammar and spelling; show the corrected text then list changes.',rewrite:'Rewrite the text to be clearer and more polished, keeping the meaning.',business:'Suggest practical business ideas with startup cost, steps and risks.',career:'Give practical career guidance with concrete next steps.',interview:'Prepare the user for the interview: likely questions with strong sample answers.',cooking:'Suggest recipes with ingredients and steps.',travel:'Plan a trip day by day with budget tips.',planner:'Create a realistic daily task plan with time blocks.',budget:'Create a simple monthly budget plan with percentages. This is general guidance, not financial advice.',info:'Give accurate, concise general information.',shayari:'Write original shayari (Hindi/Urdu in Devanagari or Roman as requested).',story:'Write an original engaging short story.',jokes:'Write clean, funny jokes.',caption:'Write 8 catchy Instagram captions with hashtags.',bio:'Write 5 short bio options.',ytideas:'Give 10 YouTube video ideas with titles and hooks.',social:'Write a social media post with hashtags.',script:'Write a video script with hook, body and call to action.',translate:'Translate the text accurately. Output only the translation, then a corrected version of the source if it had mistakes.',imgsolve:'Solve the question shown in the image step by step.',imgdesc:'Describe the image in detail.',ocr:'Extract all text from the image exactly as written.'};

const app=express();app.set('trust proxy',1);
app.use(cors());
app.use(helmet({contentSecurityPolicy:false}));app.use(express.json({limit:'8mb'}));
app.use('/api/',rate({windowMs:60000,limit:60}));
const auth=(req,res,next)=>{try{const p=jwt.verify((req.headers.authorization||'').slice(7),JWT_SECRET);
 const u=db.prepare('select id,email,name,role,banned from users where id=?').get(p.id);
 if(!u||u.banned)return res.status(401).json({error:'Please log in again'});req.user=u;next()}catch{res.status(401).json({error:'Please log in'})}};
const admin=(req,res,next)=>req.user.role==='admin'?next():res.status(403).json({error:'Admins only'});
const tok=u=>jwt.sign({id:u.id},JWT_SECRET,{expiresIn:'30d'});

app.get('/api/config',(q,r)=>r.json({adsense:setting('ads','1')==='1'?ADSENSE_ID||'':'',notice:setting('notice')}));
app.post('/api/register',(q,r)=>{const {email='',password='',name=''}=q.body;
 if(!/^\S+@\S+\.\S+$/.test(email)||password.length<8)return r.status(400).json({error:'Valid email and 8+ character password required'});
 try{const role=email.toLowerCase()===(ADMIN_EMAIL||'').toLowerCase()?'admin':'user';
  const id=db.prepare('insert into users(email,name,hash,role) values(?,?,?,?)').run(email.toLowerCase(),name.slice(0,60),bcrypt.hashSync(password,10),role).lastInsertRowid;
  r.json({token:tok({id}),user:{email,name,role}})}catch{r.status(409).json({error:'Email already registered'})}});
app.post('/api/login',(q,r)=>{const u=db.prepare('select * from users where email=?').get((q.body.email||'').toLowerCase());
 if(!u||u.banned||!bcrypt.compareSync(q.body.password||'',u.hash))return r.status(401).json({error:'Wrong email or password'});
 r.json({token:tok(u),user:{email:u.email,name:u.name,role:u.role}})});
app.get('/api/me',auth,(q,r)=>r.json(q.user));
app.delete('/api/me',auth,(q,r)=>{db.prepare('delete from history where uid=?').run(q.user.id);db.prepare('delete from users where id=?').run(q.user.id);r.json({ok:1})});

app.post('/api/ai',auth,async(q,r)=>{
 const {tool='chat',input='',messages,lang='auto',long=false,target,image}=q.body;
 if(!P[tool])return r.status(400).json({error:'Unknown tool'});
 let sys=P[tool]+(lang==='hi'?' Reply in Hindi.':lang==='en'?' Reply in English.':' Reply in the language the user writes in (Hindi/Hinglish/English).')+(long?' Give a detailed answer.':' Keep it concise.')+(target?` Target language: ${target}.`:'');
 let msgs=Array.isArray(messages)?messages.slice(-12).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content).slice(0,6000)})):[{role:'user',content:String(input).slice(0,8000)}];
 if(image){const m=/^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(image);if(!m)return r.status(400).json({error:'Bad image'});
  msgs=[{role:'user',content:[{type:'image',source:{type:'base64',media_type:m[1],data:m[3]}},{type:'text',text:input||'Go ahead.'}]}]}
 if(!msgs.length||msgs[msgs.length-1].role!=='user')return r.status(400).json({error:'Empty request'});
 try{const x=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},
  body:JSON.stringify({model:AI_MODEL,max_tokens:long?2000:900,system:sys,messages:msgs})});
  const j=await x.json();if(!x.ok)throw new Error(j.error&&j.error.message||'AI error');
  const text=j.content.filter(c=>c.type==='text').map(c=>c.text).join('\n');
  const id=db.prepare('insert into history(uid,tool,prompt,answer) values(?,?,?,?)').run(q.user.id,tool,String(input||msgs[msgs.length-1].content).slice(0,500),text).lastInsertRowid;
  r.json({text,id})}catch(e){console.error(e.message);r.status(502).json({error:'AI is busy, please try again'})}});

app.get('/api/history',auth,(q,r)=>r.json(db.prepare('select id,tool,prompt,answer,fav,created from history where uid=? order by id desc limit 100').all(q.user.id)));
app.post('/api/history/:id/fav',auth,(q,r)=>{db.prepare('update history set fav=1-fav where id=? and uid=?').run(q.params.id,q.user.id);r.json({ok:1})});
app.delete('/api/history/:id',auth,(q,r)=>{db.prepare('delete from history where id=? and uid=?').run(q.params.id,q.user.id);r.json({ok:1})});

app.get('/api/admin/stats',auth,admin,(q,r)=>r.json({users:db.prepare('select count(*) n from users').get().n,requests:db.prepare('select count(*) n from history').get().n,top:db.prepare('select tool,count(*) n from history group by tool order by n desc limit 8').all(),ads:setting('ads','1'),notice:setting('notice')}));
app.get('/api/admin/users',auth,admin,(q,r)=>r.json(db.prepare('select id,email,name,role,banned,created from users order by id desc limit 200').all()));
app.post('/api/admin/users/:id/ban',auth,admin,(q,r)=>{db.prepare('update users set banned=1-banned where id=? and role!=?').run(q.params.id,'admin');r.json({ok:1})});
app.post('/api/admin/settings',auth,admin,(q,r)=>{for(const k of['ads','notice'])if(k in q.body)db.prepare('insert or replace into settings values(?,?)').run(k,String(q.body[k]).slice(0,300));r.json({ok:1})});

app.use(express.static('public'));
app.listen(process.env.PORT||3000,()=>console.log('AI Help Assistant running'));
