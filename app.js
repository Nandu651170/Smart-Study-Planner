const taskForm = document.getElementById('task-form');
const titleInput = document.getElementById('title');
const descInput = document.getElementById('description');
const dateInput = document.getElementById('date');
const timeInput = document.getElementById('time');
const durationInput = document.getElementById('duration');
const priorityInput = document.getElementById('priority');
const reminderInput = document.getElementById('reminder');
const completedInput = document.getElementById('completed');
const taskListEl = document.getElementById('task-list');
const timelineEl = document.getElementById('timeline');
const progressFill = document.getElementById('progress-fill');
const completedCountEl = document.getElementById('completed-count');
const totalCountEl = document.getElementById('total-count');
const searchInput = document.getElementById('search');
const filterSelect = document.getElementById('filter');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFile = document.getElementById('import-file');
const notifySound = document.getElementById('notify-sound');
const taskIdInput = document.getElementById('task-id');
const clearBtn = document.getElementById('clear-btn');

let tasks = [];
let reminderTimers = {};
const STORAGE_KEY = 'smart_study_tasks_v1';

function uid() { return 't_' + Math.random().toString(36).slice(2,9); }
function parseDateTime(dateStr,timeStr){ return new Date(dateStr+'T'+(timeStr||'00:00')+':00'); }

function saveTasks(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
function loadTasks(){ tasks = JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'); }
function isToday(d){ const now=new Date(); return d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth() && d.getDate()===now.getDate(); }

function render(){
  tasks.sort((a,b)=> new Date(a.datetime)-new Date(b.datetime));
  taskListEl.innerHTML = ''; timelineEl.innerHTML = '';
  const filter = filterSelect.value; const q = searchInput.value.trim().toLowerCase();

  tasks.forEach(task=>{
    const dt = new Date(task.datetime);
    if(filter==='today' && !isToday(dt)) return;
    if(filter==='upcoming' && dt<new Date()) return;
    if(filter==='completed' && !task.completed) return;
    if(q && !(task.title.toLowerCase().includes(q)||(task.desc||'').toLowerCase().includes(q))) return;

    const li=document.createElement('li'); li.className='task';
    const left=document.createElement('div'); left.className='left';
    const h3=document.createElement('h3'); h3.textContent=task.title;
    const meta=document.createElement('div'); meta.className='meta';
    meta.innerHTML=`<span class="badge">${dt.toLocaleString()}</span>
                    <span class="badge">${task.duration?task.duration+'m':'—'}</span>
                    <span class="badge ${task.priority}">${task.priority.toUpperCase()}</span>`;
    if(task.desc){ const p=document.createElement('div'); p.style.marginTop='8px'; p.style.color='#bcd2e6'; p.textContent=task.desc; left.append(h3,meta,p); }
    else left.append(h3,meta);

    const actions=document.createElement('div'); actions.className='actions';
    const completeBtn=document.createElement('button'); completeBtn.className='icon-btn'; completeBtn.innerHTML=task.completed?'✔':'○'; completeBtn.addEventListener('click',()=>toggleComplete(task.id));
    const editBtn=document.createElement('button'); editBtn.className='icon-btn'; editBtn.innerHTML='✎'; editBtn.addEventListener('click',()=>loadForEdit(task.id));
    const delBtn=document.createElement('button'); delBtn.className='icon-btn'; delBtn.innerHTML='🗑'; delBtn.addEventListener('click',()=>deleteTask(task.id));
    actions.append(completeBtn,editBtn,delBtn); li.append(left,actions); taskListEl.appendChild(li);

    const t=document.createElement('div'); t.className='t-item';
    t.innerHTML=`<div class="t-time">${dt.toLocaleString()}</div>
                 <div class="t-title">${task.title}</div>
                 <div style="margin-top:8px;"><small>${task.priority.toUpperCase()} • ${task.duration?task.duration+'m':''}</small></div>`;
    if(task.completed) t.style.opacity=0.6; timelineEl.appendChild(t);
  });

  const total=tasks.length; const completed=tasks.filter(t=>t.completed).length;
  const pct=total?Math.round((completed/total)*100):0;
  progressFill.style.width=pct+'%'; completedCountEl.textContent=completed; totalCountEl.textContent=total;
}

function addOrUpdateTask(e){
  e.preventDefault();
  const id=taskIdInput.value||uid();
  const title=titleInput.value.trim(); const desc=descInput.value.trim();
  const date=dateInput.value; const time=timeInput.value;
  if(!title||!date){ alert('Provide title and date'); return; }
  const dt=parseDateTime(date,time).toISOString();
  const duration=durationInput.value?Number(durationInput.value):null;
  const priority=priorityInput.value;
  const reminderMinutes=reminderInput.value?Number(reminderInput.value):0;
  const completed=completedInput.checked;
  const taskObj={id,title,desc,datetime:dt,duration,priority,reminderMinutes,completed};
  const exists=tasks.findIndex(t=>t.id===id); if(exists>=0) tasks[exists]=taskObj; else tasks.push(taskObj);
  saveTasks(); render(); scheduleReminders(); taskForm.reset(); taskIdInput.value='';
}

function loadForEdit(id){
  const t=tasks.find(x=>x.id===id); if(!t) return;
  taskIdInput.value=t.id; titleInput.value=t.title; descInput.value=t.desc;
  const d=new Date(t.datetime); dateInput.value=d.toISOString().slice(0,10); timeInput.value=d.toTimeString().slice(0,5);
  durationInput.value=t.duration||''; priorityInput.value=t.priority||'medium'; reminderInput.value=t.reminderMinutes||10; completedInput.checked=!!t.completed;
  window.scrollTo({top:0,behavior:'smooth'});
}

function deleteTask(id){ if(!confirm('Delete this task?')) return; tasks=tasks.filter(t=>t.id!==id); if(reminderTimers[id]){ clearTimeout(reminderTimers[id]); delete reminderTimers[id]; } saveTasks(); render(); }
function toggleComplete(id){ const t=tasks.find(x=>x.id===id); if(!t) return; t.completed=!t.completed; saveTasks(); render(); }

function askNotificationPermission(){ if('Notification' in window && Notification.permission==='default') Notification.requestPermission(); }

function scheduleReminders(){
  Object.keys(reminderTimers).forEach(k=>{ clearTimeout(reminderTimers[k]); }); reminderTimers={};
  tasks.forEach(task=>{
    if(!task.reminderMinutes && task.reminderMinutes!==0) return;
    const dt=new Date(task.datetime); const reminderAt=new Date(dt.getTime()-(task.reminderMinutes*60000)); const delay=reminderAt-new Date();
    if(delay<=0 || task.completed) return;
    reminderTimers[task.id]=setTimeout(()=>{
      if(Notification.permission==='granted'){ const n=new Notification('Study Reminder',{body:`${task.title} • ${dt.toLocaleString()}`,silent:true}); n.onclick=()=>window.focus(); }
      else alert(`Reminder: ${task.title} at ${dt.toLocaleString()}`);
      try{ notifySound.currentTime=0; notifySound.play(); }catch(e){}
    },delay);
  });
}

exportBtn.addEventListener('click',()=>{ const blob=new Blob([JSON.stringify(tasks,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='study_tasks.json'; a.click(); });
importBtn.addEventListener('click',()=>importFile.click());
importFile.addEventListener('change',async e=>{ const f=e.target.files[0]; if(!f)return; const text=await f.text(); try{ const imported=JSON.parse(text); if(!Array.isArray(imported))throw new Error('Invalid file'); const existingIds=new Set(tasks.map(t=>t.id)); imported.forEach(t=>{ if(!t.id) t.id=uid(); if(!existingIds.has(t.id)) tasks.push(t); }); saveTasks(); render(); scheduleReminders(); alert('Import complete'); }catch(err){alert('Import failed:'+err.message);} importFile.value=''; });

searchInput.addEventListener('input',render);
filterSelect.addEventListener('change',render);
clearBtn.addEventListener('click',()=>{ taskForm.reset(); taskIdInput.value=''; });
taskForm.addEventListener('submit',addOrUpdateTask);

loadTasks(); render(); askNotificationPermission(); scheduleReminders();
window.addEventListener('storage',()=>{ loadTasks(); render(); scheduleReminders(); });
