const DB_KEY = "healthsync_db_v1";

function loadDB(){
  const raw = localStorage.getItem(DB_KEY);
  if(!raw) return { users:{}, currentUserId:null };
  return JSON.parse(raw);
}
function saveDB(db){ localStorage.setItem(DB_KEY, JSON.stringify(db)); }
function getTodayKey(){ return new Date().toISOString().slice(0,10); }
function ensureUser(db, userId, email){
  db.users[userId] ||= { email, profile:null, logs:{} };
  return db;
}
function ensureTodayLog(db){
  const uid = db.currentUserId;
  const key = getTodayKey();
  const user = db.users[uid];
  user.logs[key] ||= { meals:[], steps:0, burnedKcal:0, workoutsDone:[] };
  return user.logs[key];
}
function last7DaysKeys(){
  const out = [];
  const now = new Date();
  for(let i=6;i>=0;i--){
    const d = new Date(now);
    d.setDate(now.getDate()-i);
    out.push(d.toISOString().slice(0,10));
  }
  return out;
}
